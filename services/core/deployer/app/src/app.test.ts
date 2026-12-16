import http from 'http';
import { AppRunPriority } from '@spalx/app-life-cycle-pkg';
import { HTTPTransportAdapter } from '@spalx/http-transport-adapter';
import { KafkaTransportAdapter } from '@spalx/kafka-transport-adapter';
import { serviceDiscoveryService } from '@spalx/service-discovery-pkg';
import { CorrelatedMessage, TransportAdapterName, transportService } from '@spalx/transport-pkg';
import { logger } from '@spalx/common-loggers-pkg';

import appDataSource from '@/common/db/app-data-source';
import sandboxController from '@/controllers/sandbox.controller';
import deploymentQueue from '@/queues/queues/deployment.queue';
import maintenanceQueue from '@/queues/queues/maintenance.queue';
import deploymentWorker from '@/queues/workers/deployment.worker';
import maintenanceWorker from '@/queues/workers/maintenance.worker';
import deploymentRegistry from '@/services/deployment/deployment-registry.service';
import sandboxImageService from '@/services/docker/sandbox-image.service';
import recoveryService from '@/services/recovery/recovery.service';
import startupCheckService from '@/services/recovery/startup-check.service';
import app from './app';

jest.mock('@/common/db/app-data-source');
jest.mock('@/queues/queues/deployment.queue');
jest.mock('@/queues/queues/maintenance.queue');
jest.mock('@/queues/workers/deployment.worker');
jest.mock('@/queues/workers/maintenance.worker');
jest.mock('@/services/deployment/deployment-registry.service');
jest.mock('@/services/docker/sandbox-image.service');
jest.mock('@/services/recovery/recovery.service');
jest.mock('@/services/recovery/startup-check.service');

const ACTIONS = [
  ...['getCapacity', 'getBranches', 'getSandboxes', 'getSandbox', 'createSandbox', 'deploySandbox', 'updateSandbox'],
  ...['getDataSets', 'destroySandbox', 'destroyUserSandboxes', 'getDeploymentLog', 'checkAccess'],
].map((name) => `deployer.${name}`);

function expectInOrder(...mocks: unknown[]): void {
  const order = mocks.map((mock) => {
    const calls = (mock as jest.Mock).mock.invocationCallOrder;
    expect(calls).toHaveLength(1);
    return calls[0];
  });
  expect(order).toEqual([...order].sort((a, b) => a - b));
}

describe('App', () => {
  beforeEach(() => {
    jest.spyOn(serviceDiscoveryService, 'registerService').mockResolvedValue(undefined);
    jest.spyOn(serviceDiscoveryService, 'deregisterService').mockResolvedValue(undefined);
    jest.mocked(sandboxImageService.ensure).mockResolvedValue(undefined);
  });

  it('should handle the actions of the contract, from the gateway only', () => {
    expect(Object.keys(transportService.getActionHandlers()).sort()).toEqual([...ACTIONS].sort());
    ACTIONS.forEach((action) => expect(transportService.getActionCallers(action)).toEqual(['api-gateway']));
  });

  it('should broadcast the events of the contract', () => {
    expect(transportService.getBroadcastableActions()).toEqual([
      'deployer.didChangeSandbox',
      'deployer.didRemoveSandbox',
      'deployer.didChangeCapacity',
      'deployer.didAppendLog',
    ]);
  });

  it('should pass a request to its command and return the answer', async () => {
    const answer = { results: [] };
    jest.spyOn(sandboxController, 'getSandboxes').mockResolvedValue(answer);
    const req = CorrelatedMessage.create('id', 'deployer.getSandboxes', TransportAdapterName.HTTP, {});

    await expect(transportService.getActionHandlers()['deployer.getSandboxes'](req)).resolves.toBe(answer);
  });

  it('should depend on both transports and service discovery', () => {
    const [transport, httpAdapter, kafkaAdapter, discovery] = app.getDependencies();

    expect(transport).toBe(transportService);
    expect(httpAdapter).toBeInstanceOf(HTTPTransportAdapter);
    expect(kafkaAdapter).toBeInstanceOf(KafkaTransportAdapter);
    expect(discovery).toBe(serviceDiscoveryService);
    expect([app.getName(), app.getPriority()]).toEqual(['deployer', AppRunPriority.High]);
  });

  it('should open no port while it is only loaded', async () => {
    const listen = jest.spyOn(http.Server.prototype, 'listen');

    await jest.isolateModulesAsync(async () => void (await import('./app')));

    expect(listen).not.toHaveBeenCalled();
  });

  it('should check the settings before it migrates and opens its queues', async () => {
    await app.init();

    expectInOrder(
      startupCheckService.run,
      appDataSource.initialize,
      appDataSource.runMigrations,
      deploymentQueue.initialize,
      maintenanceQueue.initialize
    );
  });

  it('should not touch the database when a setting cannot work', async () => {
    const error = new Error('SANDBOX_RECIPE_DIR has no executable deploy.sh');
    jest.mocked(startupCheckService.run).mockRejectedValueOnce(error);

    await expect(app.init()).rejects.toBe(error);
    expect(appDataSource.initialize).not.toHaveBeenCalled();
  });

  it('should fail interrupted deployments before it takes new work, and register last', async () => {
    await app.start();

    expectInOrder(
      recoveryService.failInterrupted,
      deploymentWorker.initialize,
      maintenanceWorker.initialize,
      maintenanceQueue.scheduleReconcile,
      sandboxImageService.ensure,
      serviceDiscoveryService.registerService
    );
    expect(serviceDiscoveryService.registerService).toHaveBeenCalledWith({
      service_name: 'deployer',
      host: 'deployer',
      port: 3080,
    });
  });

  it('should start although the sandbox image cannot be built yet', async () => {
    jest.mocked(sandboxImageService.ensure).mockRejectedValueOnce(new Error('no network'));

    await app.start();
    await new Promise(setImmediate);

    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('could not be built'), { error: 'no network' });
  });

  it('should stop taking work, end the running deployments, then disconnect', async () => {
    await app.shutdown();

    expectInOrder(
      serviceDiscoveryService.deregisterService,
      deploymentWorker.close,
      maintenanceWorker.close,
      deploymentRegistry.abortAll,
      appDataSource.destroy
    );
  });
});
