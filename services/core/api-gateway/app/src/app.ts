import { createServer, Server } from 'http';
import { AppRunPriority, IAppPkg } from '@spalx/app-life-cycle-pkg';
import { auditLogService } from '@spalx/audit-log-pkg';
import { logger } from '@spalx/common-loggers-pkg';
import { emailDeliveryService } from '@spalx/email-delivery-pkg';
import { authService, roleService, userService } from '@spalx/iam-pkg';
import { KafkaTransportAdapter } from '@spalx/kafka-transport-adapter';
import { CorrelatedMessage, TransportAdapterName, transportService } from '@spalx/transport-pkg';

import { DeployerEvent } from '@/common/constants/deployer.constants';
import { GATEWAY_SERVICE_NAME } from '@/common/constants/service.constants';
import { DependencyConnector } from '@/common/dependency-connector';
import httpTransport from '@/common/http-transport';
import redis from '@/common/redis';
import appConfig from '@/config/app.config';
import { kafkaAdapterOptions } from '@/config/kafka.config';
import { createHttpApp } from '@/http-app';
import deployerService from '@/services/deployer/deployer.service';
import sandboxEventService from '@/services/sandbox/sandbox-event.service';
import seedService from '@/services/seed/seed.service';
import { socketService } from '@/services/socket/socket.service';

class App implements IAppPkg {
  private readonly kafkaTransport: KafkaTransportAdapter;
  private readonly dependencies = new DependencyConnector([
    authService,
    userService,
    roleService,
    emailDeliveryService,
    auditLogService,
    deployerService,
  ]);

  constructor() {
    this.kafkaTransport = new KafkaTransportAdapter(
      GATEWAY_SERVICE_NAME,
      kafkaAdapterOptions(GATEWAY_SERVICE_NAME, appConfig.kafkaPassword)
    );

    transportService.registerTransport(TransportAdapterName.HTTP, httpTransport);
    transportService.registerTransport(TransportAdapterName.Kafka, this.kafkaTransport);
    this.subscribeToDeployer();
  }

  async init(): Promise<void> {
    await redis.connect();
    void this.seedOnceIamConnects();

    const server = createServer(createHttpApp());
    socketService.initialize(server);
    await this.listen(server);
    logger.info(`Listening on port ${appConfig.port}`);
  }

  async shutdown(): Promise<void> {
    seedService.stop();
    await socketService.shutdown();
    redis.disconnect();
  }

  getName(): string {
    return GATEWAY_SERVICE_NAME;
  }

  getPriority(): number {
    return AppRunPriority.Low;
  }

  getDependencies(): IAppPkg[] {
    return [transportService, httpTransport, this.kafkaTransport, this.dependencies];
  }

  private subscribeToDeployer(): void {
    const handlers: Record<DeployerEvent, (event: CorrelatedMessage) => Promise<void>> = {
      [DeployerEvent.DidChangeSandbox]: (event) => sandboxEventService.onSandboxChanged(event),
      [DeployerEvent.DidRemoveSandbox]: (event) => sandboxEventService.onSandboxRemoved(event),
      [DeployerEvent.DidChangeCapacity]: (event) => sandboxEventService.onCapacityChanged(event),
      [DeployerEvent.DidAppendLog]: (event) => sandboxEventService.onLogAppended(event),
    };
    for (const [event, handler] of Object.entries(handlers)) {
      transportService.subscribeToBroadcastableAction(event, handler);
    }
  }

  private async seedOnceIamConnects(): Promise<void> {
    await Promise.all([userService, roleService].map((client) => this.dependencies.whenConnected(client)));
    await seedService.seed();
  }

  private listen(server: Server): Promise<void> {
    return new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(appConfig.port, resolve);
    });
  }
}

export default new App();
