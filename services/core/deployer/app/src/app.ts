import { IAppPkg, AppRunPriority } from '@spalx/app-life-cycle-pkg';
import { transportService, TransportAdapterName } from '@spalx/transport-pkg';
import { HTTPTransportAdapter } from '@spalx/http-transport-adapter';
import { KafkaTransportAdapter } from '@spalx/kafka-transport-adapter';
import { serviceDiscoveryService } from '@spalx/service-discovery-pkg';
import { logger } from '@spalx/common-loggers-pkg';

import BaseCommand from '@/commands/base.command';
import GetBranchesCommand from '@/commands/branch/get-branches.command';
import GetCapacityCommand from '@/commands/capacity/get-capacity.command';
import GetDataSetsCommand from '@/commands/data-set/get-data-sets.command';
import CheckAccessCommand from '@/commands/sandbox/check-access.command';
import CreateSandboxCommand from '@/commands/sandbox/create-sandbox.command';
import DeploySandboxCommand from '@/commands/sandbox/deploy-sandbox.command';
import DestroySandboxCommand from '@/commands/sandbox/destroy-sandbox.command';
import DestroyUserSandboxesCommand from '@/commands/sandbox/destroy-user-sandboxes.command';
import GetDeploymentLogCommand from '@/commands/sandbox/get-deployment-log.command';
import GetSandboxCommand from '@/commands/sandbox/get-sandbox.command';
import GetSandboxesCommand from '@/commands/sandbox/get-sandboxes.command';
import UpdateSandboxCommand from '@/commands/sandbox/update-sandbox.command';
import appDataSource from '@/common/db/app-data-source';
import { errorMessage } from '@/common/error-message';
import appConfig from '@/config/app.config';
import { kafkaAdapterOptions } from '@/config/kafka.config';
import { ACTION_CALLERS, transportSigningOptions } from '@/config/transport.config';
import { BROADCAST_ACTIONS, DeployerAction } from '@/constants/deployer-action.constants';
import { INTERRUPTED_REASON } from '@/constants/sandbox.constants';
import { SERVICE_NAME } from '@/constants/service.constants';
import DeploymentFailedError from '@/errors/deployment-failed.error';
import deploymentQueue from '@/queues/queues/deployment.queue';
import maintenanceQueue from '@/queues/queues/maintenance.queue';
import deploymentWorker from '@/queues/workers/deployment.worker';
import maintenanceWorker from '@/queues/workers/maintenance.worker';
import deploymentRegistry from '@/services/deployment/deployment-registry.service';
import sandboxImageService from '@/services/docker/sandbox-image.service';
import recoveryService from '@/services/recovery/recovery.service';
import startupCheckService from '@/services/recovery/startup-check.service';

class App implements IAppPkg {
  private readonly httpTransportAdapter: HTTPTransportAdapter;
  private readonly kafkaTransportAdapter: KafkaTransportAdapter;

  private readonly queues = [deploymentQueue, maintenanceQueue];
  private readonly workers = [deploymentWorker, maintenanceWorker];

  constructor() {
    this.httpTransportAdapter = new HTTPTransportAdapter(appConfig.app.port, transportSigningOptions(SERVICE_NAME));
    this.kafkaTransportAdapter = new KafkaTransportAdapter(
      SERVICE_NAME,
      kafkaAdapterOptions(SERVICE_NAME, appConfig.kafka.password)
    );

    transportService.registerTransport(TransportAdapterName.HTTP, this.httpTransportAdapter);
    transportService.registerTransport(TransportAdapterName.Kafka, this.kafkaTransportAdapter);

    this.setActionHandlers();

    transportService.setActionsToBroadcast(BROADCAST_ACTIONS);
  }

  async init(): Promise<void> {
    await startupCheckService.run();

    await appDataSource.initialize();
    await appDataSource.runMigrations();

    this.queues.forEach((queue) => queue.initialize());
  }

  // Runs after every dependency's init. Kafka connects after this app's own init, and an event sent before that
  // would be lost.
  async start(): Promise<void> {
    await recoveryService.failInterrupted();

    this.workers.forEach((worker) => worker.initialize());
    await maintenanceQueue.scheduleReconcile();

    // Each deployment waits for the image too, so one that cannot be built yet only delays the first of them.
    sandboxImageService.ensure().catch((error: unknown) => {
      logger.error('The sandbox image could not be built; the next deployment tries again', {
        error: errorMessage(error),
      });
    });

    await serviceDiscoveryService.registerService({
      service_name: SERVICE_NAME,
      host: appConfig.app.host,
      port: appConfig.app.port,
    });
  }

  async shutdown(): Promise<void> {
    await serviceDiscoveryService.deregisterService(SERVICE_NAME);

    const workersClosed = this.workers.map((worker) => worker.close());
    await deploymentRegistry.abortAll(new DeploymentFailedError(INTERRUPTED_REASON));
    await Promise.all(workersClosed);

    await appDataSource.destroy();
  }

  getPriority(): number {
    return AppRunPriority.High;
  }

  getName(): string {
    return SERVICE_NAME;
  }

  getDependencies(): IAppPkg[] {
    return [transportService, this.httpTransportAdapter, this.kafkaTransportAdapter, serviceDiscoveryService];
  }

  private setActionHandlers(): void {
    this.setActionHandler(DeployerAction.GetCapacity, new GetCapacityCommand());
    this.setActionHandler(DeployerAction.GetBranches, new GetBranchesCommand());
    this.setActionHandler(DeployerAction.GetDataSets, new GetDataSetsCommand());
    this.setActionHandler(DeployerAction.GetSandboxes, new GetSandboxesCommand());
    this.setActionHandler(DeployerAction.GetSandbox, new GetSandboxCommand());
    this.setActionHandler(DeployerAction.CreateSandbox, new CreateSandboxCommand());
    this.setActionHandler(DeployerAction.DeploySandbox, new DeploySandboxCommand());
    this.setActionHandler(DeployerAction.UpdateSandbox, new UpdateSandboxCommand());
    this.setActionHandler(DeployerAction.DestroySandbox, new DestroySandboxCommand());
    this.setActionHandler(DeployerAction.DestroyUserSandboxes, new DestroyUserSandboxesCommand());
    this.setActionHandler(DeployerAction.GetDeploymentLog, new GetDeploymentLogCommand());
    this.setActionHandler(DeployerAction.CheckAccess, new CheckAccessCommand());
  }

  private setActionHandler(action: DeployerAction, command: BaseCommand): void {
    transportService.setActionHandler(action, async (req) => await command.execute(req), ACTION_CALLERS);
  }
}

export default new App();
