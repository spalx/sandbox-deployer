import { ForbiddenError, NotFoundError } from '@spalx/rest-pkg';
import { logger } from '@spalx/common-loggers-pkg';

import { DEPLOYABLE_STATUSES, SandboxStatus } from '@/constants/sandbox.constants';
import { SandboxAccessDTO, SandboxDTO } from '@/dto/sandbox.dto';
import { DeploymentLogDTO } from '@/dto/deployment-log.dto';
import SandboxEntity from '@/entities/sandbox.entity';
import ConflictError from '@/errors/conflict.error';
import { QueuedDeployment } from '@/interfaces/deployment.interface';
import {
  CreateSandboxInput,
  DeploySandboxInput,
  GetDeploymentLogInput,
  SandboxRequest,
  UpdateSandboxInput,
} from '@/interfaces/sandbox-request.interface';
import deploymentQueue from '@/queues/queues/deployment.queue';
import maintenanceQueue from '@/queues/queues/maintenance.queue';
import deploymentLogRepository from '@/repositories/deployment-log.repository';
import sandboxRepository from '@/repositories/sandbox.repository';
import capacityService from '@/services/capacity/capacity.service';
import dataSetService from '@/services/data-set/data-set.service';
import eventBroadcaster from '@/services/events/event-broadcaster.service';
import gitService from '@/services/git/git.service';
import reverseProxyService from '@/services/proxy/reverse-proxy.service';

// What users may do with sandboxes.
class SandboxService {
  async list(viewerId: string): Promise<SandboxDTO[]> {
    return (await sandboxRepository.findVisibleTo(viewerId)).map((sandbox) => sandbox.output());
  }

  async get({ id, viewer_id: viewerId }: SandboxRequest): Promise<SandboxDTO> {
    return (await this.getVisible(id, viewerId)).output();
  }

  async create(input: CreateSandboxInput): Promise<SandboxDTO> {
    const [branch, spots] = await Promise.all([
      gitService.resolveBranch(input.branch),
      capacityService.getSpots(),
      dataSetService.resolveDirectory(input.data_set),
    ]);
    const queued = await sandboxRepository.createWithin(spots.total, {
      owner: input.owner,
      branch: branch.name,
      commit: branch.commit,
      is_public: input.is_public,
      data_set: input.data_set,
    });
    if (!queued) {
      throw new ConflictError('No spot is free');
    }

    const created = await this.enqueue(queued);
    await this.announceCapacity();
    return created;
  }

  async deploy({ id, viewer_id: viewerId, branch: name, data_set }: DeploySandboxInput): Promise<SandboxDTO> {
    const sandbox = await this.getOwned(id, viewerId);
    if (!DEPLOYABLE_STATUSES.includes(sandbox.status)) {
      throw new ConflictError(`The sandbox is ${sandbox.status}`);
    }

    const dataSet = data_set === undefined ? sandbox.data_set : data_set;
    const [branch] = await Promise.all([
      gitService.resolveBranch(name ?? sandbox.branch),
      dataSetService.resolveDirectory(dataSet),
    ]);
    const queued = await sandboxRepository.queueDeployment(id, branch.name, branch.commit, dataSet);
    if (!queued) {
      throw new ConflictError('The sandbox is already being deployed or destroyed');
    }
    return await this.enqueue(queued);
  }

  async update({ id, viewer_id: viewerId, is_public: isPublic }: UpdateSandboxInput): Promise<SandboxDTO> {
    const { is_public: wasPublic } = await this.getOwned(id, viewerId);
    const updated = await sandboxRepository.setVisibility(id, isPublic);
    if (!updated) {
      throw new ConflictError(`The sandbox is ${SandboxStatus.Destroying}`);
    }
    const output = this.announce(updated);
    if (wasPublic && !isPublic) {
      void this.closeConnections();
    }
    return output;
  }

  // Allowed during a deployment too, which is then stopped.
  async destroy({ id, viewer_id: viewerId }: SandboxRequest): Promise<SandboxDTO> {
    await this.getOwned(id, viewerId);
    const destroying = await this.startDestroying(id);
    if (!destroying) {
      throw new ConflictError(`The sandbox is already ${SandboxStatus.Destroying}`);
    }
    return destroying;
  }

  // Called when a user is removed, who may also have other people's sandboxes open.
  async destroyAllOf(ownerId: string): Promise<number> {
    const sandboxes = await sandboxRepository.findDestroyableOf(ownerId);
    const destroying = await Promise.all(sandboxes.map(({ id }) => this.startDestroying(id)));
    void this.closeConnections();
    return destroying.filter((sandbox) => sandbox !== null).length;
  }

  async getLog({ id, viewer_id: viewerId, after = 0 }: GetDeploymentLogInput): Promise<DeploymentLogDTO> {
    await this.getVisible(id, viewerId);
    const log = await deploymentLogRepository.findLatest(id, after);
    if (!log) {
      throw new NotFoundError('The sandbox has no deployment');
    }
    return log;
  }

  async checkAccess(slug: string, viewerId: string): Promise<SandboxAccessDTO> {
    const sandbox = await sandboxRepository.findBySlug(slug);
    if (!sandbox?.isVisibleTo(viewerId)) {
      return { allowed: false, sandbox_id: null };
    }
    return { allowed: sandbox.status === SandboxStatus.Running, sandbox_id: sandbox.id };
  }

  // A private sandbox of someone else is reported as missing, so nobody learns that it exists.
  private async getVisible(id: string, viewerId: string): Promise<SandboxEntity> {
    const sandbox = await sandboxRepository.findById(id);
    if (!sandbox?.isVisibleTo(viewerId)) {
      throw new NotFoundError('The sandbox does not exist');
    }
    return sandbox;
  }

  private async getOwned(id: string, viewerId: string): Promise<SandboxEntity> {
    const sandbox = await this.getVisible(id, viewerId);
    if (!sandbox.isOwnedBy(viewerId)) {
      throw new ForbiddenError('Only the owner can change the sandbox');
    }
    return sandbox;
  }

  private async enqueue({ sandbox, deployment }: QueuedDeployment): Promise<SandboxDTO> {
    try {
      await deploymentQueue.deploy(deployment.id);
    } catch (error) {
      const failed = await sandboxRepository.failDeployment(sandbox.id, 'The deployment could not be queued');
      this.announce(failed ?? sandbox);
      throw error;
    }
    return this.announce(sandbox);
  }

  private async startDestroying(id: string): Promise<SandboxDTO | null> {
    const sandbox = await sandboxRepository.startDestroying(id);
    if (!sandbox) {
      return null;
    }
    const destroying = this.announce(sandbox);
    try {
      await maintenanceQueue.remove(id);
    } catch (error) {
      logger.error('A removal could not be queued; it is queued again later', { sandbox_id: id, error: String(error) });
    }
    return destroying;
  }

  private announce(sandbox: SandboxEntity): SandboxDTO {
    const output = sandbox.output();
    void eventBroadcaster.didChangeSandbox(output);
    return output;
  }

  // Only after the events: they make the gateway forget the answers it would let a reconnecting visitor in with.
  private async closeConnections(): Promise<void> {
    await eventBroadcaster.sent();
    await reverseProxyService.closeConnections();
  }

  private async announceCapacity(): Promise<void> {
    void eventBroadcaster.didChangeCapacity(await capacityService.getCapacity());
  }
}

export default new SandboxService();
