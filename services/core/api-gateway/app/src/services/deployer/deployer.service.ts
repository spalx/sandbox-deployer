import { randomUUID } from 'crypto';
import { AppRunPriority, IAppPkg } from '@spalx/app-life-cycle-pkg';
import { InternalServerError } from '@spalx/rest-pkg';
import { serviceDiscoveryService } from '@spalx/service-discovery-pkg';
import {
  CircuitBreaker,
  CorrelatedMessage,
  TransportAdapter,
  TransportAdapterName,
  TransportAwareService,
  transportService,
} from '@spalx/transport-pkg';

import {
  DEPLOYER_ACCESS_TIMEOUT_MS,
  DEPLOYER_SERVICE_NAME,
  DEPLOYER_TIMEOUT_MS,
  DeployerAction,
} from '@/common/constants/deployer.constants';
import { DeployerRefusalError } from '@/common/errors/deployer-refusal.error';
import { ServiceUnavailableError } from '@/common/errors/service-unavailable.error';
import httpTransport from '@/common/http-transport';
import {
  Branches,
  CreateSandboxInput,
  DataSets,
  DeploymentLog,
  DeploySandboxInput,
  SandboxAccess,
} from '@/interfaces/deployer.interface';
import { Capacity, Sandbox } from '@/interfaces/sandbox.interface';

type SendBreaker = CircuitBreaker<[CorrelatedMessage, Record<string, unknown>], CorrelatedMessage>;

// Sends through the adapter itself: transportService turns every status it has no class for, 409 among them, into 500.
export class DeployerService extends TransportAwareService implements IAppPkg {
  private readonly sendBreaker: SendBreaker;
  private readonly accessBreaker: SendBreaker;

  constructor(private readonly adapter: TransportAdapter = httpTransport) {
    super();
    this.sendBreaker = this.createBreaker(DEPLOYER_TIMEOUT_MS);
    this.accessBreaker = this.createBreaker(DEPLOYER_ACCESS_TIMEOUT_MS);
  }

  async init(): Promise<void> {
    const { host, port } = await serviceDiscoveryService.getService(DEPLOYER_SERVICE_NAME);
    this.useTransport(TransportAdapterName.HTTP, { host, port });
  }

  getName(): string {
    return DEPLOYER_SERVICE_NAME;
  }

  getPriority(): number {
    return AppRunPriority.Medium;
  }

  getDependencies(): IAppPkg[] {
    return [transportService, serviceDiscoveryService];
  }

  getCapacity(): Promise<Capacity> {
    return this.send(DeployerAction.GetCapacity, {});
  }

  getBranches(): Promise<Branches> {
    return this.send(DeployerAction.GetBranches, {});
  }

  getDataSets(): Promise<DataSets> {
    return this.send(DeployerAction.GetDataSets, {});
  }

  async getSandboxes(viewerId: string): Promise<Sandbox[]> {
    const { results } = await this.send<{ results: Sandbox[] }>(DeployerAction.GetSandboxes, { viewer_id: viewerId });
    return results;
  }

  getSandbox(id: string, viewerId: string): Promise<Sandbox> {
    return this.send(DeployerAction.GetSandbox, { id, viewer_id: viewerId });
  }

  createSandbox(data: CreateSandboxInput): Promise<Sandbox> {
    return this.send(DeployerAction.CreateSandbox, data);
  }

  deploySandbox(id: string, viewerId: string, data: DeploySandboxInput): Promise<Sandbox> {
    return this.send(DeployerAction.DeploySandbox, { ...data, id, viewer_id: viewerId });
  }

  updateSandbox(id: string, viewerId: string, isPublic: boolean): Promise<Sandbox> {
    return this.send(DeployerAction.UpdateSandbox, { id, viewer_id: viewerId, is_public: isPublic });
  }

  destroySandbox(id: string, viewerId: string): Promise<Sandbox> {
    return this.send(DeployerAction.DestroySandbox, { id, viewer_id: viewerId });
  }

  destroyUserSandboxes(ownerId: string): Promise<{ count: number }> {
    return this.send(DeployerAction.DestroyUserSandboxes, { owner_id: ownerId });
  }

  getDeploymentLog(id: string, viewerId: string, after?: number): Promise<DeploymentLog> {
    return this.send(DeployerAction.GetDeploymentLog, { id, viewer_id: viewerId, after });
  }

  checkAccess(slug: string, viewerId: string): Promise<SandboxAccess> {
    return this.send(DeployerAction.CheckAccess, { slug, viewer_id: viewerId }, this.accessBreaker);
  }

  private createBreaker(timeout: number): SendBreaker {
    return new CircuitBreaker((message, options) => this.adapter.send(message, options), {
      timeout,
      errorThresholdPercentage: 50,
      retryTimeout: 5_000,
    });
  }

  private async send<T>(action: DeployerAction, data: object, breaker = this.sendBreaker): Promise<T> {
    let answer: CorrelatedMessage;
    try {
      const message = CorrelatedMessage.create(randomUUID(), action, this.getActiveTransport(), data);
      answer = await breaker.exec(message, this.getActiveTransportOptions());
    } catch (error) {
      throw new ServiceUnavailableError(error);
    }

    if (answer.isError()) {
      if (answer.code < 500) {
        throw new DeployerRefusalError(answer.code, answer.message);
      }
      throw new InternalServerError(`The deployer failed ${action}: ${answer.message}`);
    }
    return answer.data as T;
  }
}

export default new DeployerService();
