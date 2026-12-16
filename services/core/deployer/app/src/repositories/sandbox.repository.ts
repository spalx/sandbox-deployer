import { EntityManager, In, Not } from 'typeorm';
import { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';

import appDataSource from '@/common/db/app-data-source';
import { createSlug } from '@/common/slug';
import { DeploymentStatus, UNFINISHED_DEPLOYMENT_STATUSES } from '@/constants/deployment.constants';
import { DEPLOYABLE_STATUSES, SandboxStatus, SPOT_LOCK_KEY } from '@/constants/sandbox.constants';
import DeploymentEntity from '@/entities/deployment.entity';
import SandboxEntity from '@/entities/sandbox.entity';
import { DeploymentResult, QueuedDeployment } from '@/interfaces/deployment.interface';
import { NewSandbox } from '@/interfaces/sandbox-request.interface';

// Every change of state names the states it may start from, so of two that race only one takes effect.
class SandboxRepository {
  async count(): Promise<number> {
    return await appDataSource.getRepository(SandboxEntity).count();
  }

  async findById(id: string): Promise<SandboxEntity | null> {
    return await appDataSource.getRepository(SandboxEntity).findOneBy({ id });
  }

  async findBySlug(slug: string): Promise<SandboxEntity | null> {
    return await appDataSource.getRepository(SandboxEntity).findOneBy({ slug });
  }

  async findVisibleTo(userId: string): Promise<SandboxEntity[]> {
    return await appDataSource.getRepository(SandboxEntity).find({
      where: [{ owner_id: userId }, { is_public: true }],
      order: { created_at: 'DESC', id: 'ASC' },
    });
  }

  async findByStatus(statuses: SandboxStatus[]): Promise<SandboxEntity[]> {
    return await appDataSource.getRepository(SandboxEntity).findBy({ status: In(statuses) });
  }

  // Creates a queued sandbox when fewer than the given number exist, and null otherwise.
  async createWithin(spots: number, input: NewSandbox): Promise<QueuedDeployment | null> {
    return await appDataSource.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock($1)', [SPOT_LOCK_KEY]);
      if ((await manager.count(SandboxEntity)) >= spots) {
        return null;
      }

      const sandbox = await manager.save(
        manager.create(SandboxEntity, {
          slug: createSlug(),
          owner_id: input.owner.id,
          owner_name: input.owner.name,
          branch: input.branch,
          commit: input.commit,
          is_public: input.is_public,
          data_sets: input.data_sets,
          status: SandboxStatus.Queued,
          status_reason: null,
          notes: null,
        })
      );
      return { sandbox, deployment: await this.insertDeployment(manager, sandbox) };
    });
  }

  async queueDeployment(
    id: string,
    branch: string,
    commit: string,
    dataSets: string[]
  ): Promise<QueuedDeployment | null> {
    return await appDataSource.transaction(async (manager) => {
      const sandbox = await this.transition(manager, id, DEPLOYABLE_STATUSES, {
        branch,
        commit,
        data_sets: dataSets,
        status: SandboxStatus.Queued,
        status_reason: null,
        notes: null,
      });
      return sandbox && { sandbox, deployment: await this.insertDeployment(manager, sandbox) };
    });
  }

  // null when the deployment is no longer waiting: it was interrupted, or its sandbox is being destroyed.
  async startDeployment(deploymentId: string): Promise<QueuedDeployment | null> {
    return await appDataSource.transaction(async (manager) => {
      const deployment = await manager.findOneBy(DeploymentEntity, {
        id: deploymentId,
        status: DeploymentStatus.Queued,
      });
      const sandbox =
        deployment &&
        (await this.transition(manager, deployment.sandbox_id, [SandboxStatus.Queued], {
          status: SandboxStatus.Deploying,
        }));
      if (!deployment || !sandbox) {
        return null;
      }

      deployment.status = DeploymentStatus.Running;
      deployment.started_at = new Date();
      return { sandbox, deployment: await manager.save(deployment) };
    });
  }

  async setCommit(id: string, deploymentId: string, commit: string): Promise<SandboxEntity | null> {
    return await appDataSource.transaction(async (manager) => {
      await manager.update(DeploymentEntity, { id: deploymentId }, { commit });
      return await this.transition(manager, id, [SandboxStatus.Deploying], { commit });
    });
  }

  async completeDeployment(id: string, deploymentId: string, result: DeploymentResult): Promise<SandboxEntity | null> {
    return await appDataSource.transaction(async (manager) => {
      await manager.update(
        DeploymentEntity,
        { id: deploymentId },
        { status: DeploymentStatus.Succeeded, finished_at: new Date() }
      );
      return await this.transition(manager, id, [SandboxStatus.Deploying], {
        status: SandboxStatus.Running,
        commit: result.commit,
        notes: result.notes,
      });
    });
  }

  // Ends the sandbox's unfinished deployment as failed. null when the sandbox is not being deployed.
  async failDeployment(id: string, reason: string): Promise<SandboxEntity | null> {
    return await appDataSource.transaction(async (manager) => {
      await this.failUnfinishedDeployments(manager, id, reason);
      return await this.transition(manager, id, [SandboxStatus.Queued, SandboxStatus.Deploying], {
        status: SandboxStatus.Failed,
        status_reason: reason,
      });
    });
  }

  async setVisibility(id: string, isPublic: boolean): Promise<SandboxEntity | null> {
    const changeable = Object.values(SandboxStatus).filter((status) => status !== SandboxStatus.Destroying);
    return await this.transition(appDataSource.manager, id, changeable, { is_public: isPublic });
  }

  async startDestroying(id: string): Promise<SandboxEntity | null> {
    const destroyable = Object.values(SandboxStatus).filter((status) => status !== SandboxStatus.Destroying);
    return await this.transition(appDataSource.manager, id, destroyable, {
      status: SandboxStatus.Destroying,
      status_reason: null,
    });
  }

  async findDestroyableOf(ownerId: string): Promise<SandboxEntity[]> {
    return await appDataSource
      .getRepository(SandboxEntity)
      .findBy({ owner_id: ownerId, status: Not(SandboxStatus.Destroying) });
  }

  async delete(id: string): Promise<void> {
    await appDataSource.getRepository(SandboxEntity).delete({ id });
  }

  private async transition(
    manager: EntityManager,
    id: string,
    from: SandboxStatus[],
    changes: QueryDeepPartialEntity<SandboxEntity>
  ): Promise<SandboxEntity | null> {
    const { affected } = await manager.update(SandboxEntity, { id, status: In(from) }, changes);
    return affected ? await manager.findOneByOrFail(SandboxEntity, { id }) : null;
  }

  private async insertDeployment(manager: EntityManager, sandbox: SandboxEntity): Promise<DeploymentEntity> {
    return await manager.save(
      manager.create(DeploymentEntity, {
        sandbox_id: sandbox.id,
        branch: sandbox.branch,
        commit: sandbox.commit,
        status: DeploymentStatus.Queued,
        status_reason: null,
        started_at: null,
        finished_at: null,
      })
    );
  }

  private async failUnfinishedDeployments(manager: EntityManager, sandboxId: string, reason: string): Promise<void> {
    await manager.update(
      DeploymentEntity,
      { sandbox_id: sandboxId, status: In(UNFINISHED_DEPLOYMENT_STATUSES) },
      { status: DeploymentStatus.Failed, status_reason: reason, finished_at: new Date() }
    );
  }
}

export default new SandboxRepository();
