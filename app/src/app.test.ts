import http from 'http';
import { AppRunPriority, IAppPkg } from '@spalx/app-life-cycle-pkg';
import { AuditLogAction } from '@spalx/audit-log-pkg';
import { HTTPTransportAdapter } from '@spalx/http-transport-adapter';
import { serviceDiscoveryService } from '@spalx/service-discovery-pkg';
import { CorrelatedMessage, TransportAdapterName, transportService } from '@spalx/transport-pkg';

import appDataSource from '@/common/db/app-data-source';
import { columnKeys } from '@/common/crypto/column-keys';
import CreateLogCommand from '@/commands/log/create-log.command';
import GetLogsCommand from '@/commands/log/get-logs.command';
import auditLogQueue from '@/queues/queues/audit-log.queue';
import auditLogWorker from '@/queues/workers/audit-log.worker';
import appConfig from '@/config/app.config';

jest.mock('@/commands/log/create-log.command', () => {
  const execute = jest.fn();
  return { __esModule: true, default: jest.fn().mockImplementation(() => ({ execute })) };
});

jest.mock('@/commands/log/get-logs.command', () => {
  const execute = jest.fn();
  return { __esModule: true, default: jest.fn().mockImplementation(() => ({ execute })) };
});

jest.mock('@/queues/queues/audit-log.queue', () => ({ __esModule: true, default: { initialize: jest.fn() } }));

jest.mock('@/queues/workers/audit-log.worker', () => ({
  __esModule: true,
  default: { initialize: jest.fn(), close: jest.fn() },
}));

jest.mock('@/common/crypto/column-keys', () => ({ columnKeys: jest.fn() }));

jest.mock('@/common/db/app-data-source', () => ({
  __esModule: true,
  default: { initialize: jest.fn(), runMigrations: jest.fn(), destroy: jest.fn() },
}));

type ActionHandler = (req: CorrelatedMessage) => Promise<object>;

function buildRequest(action: string, data: object): CorrelatedMessage {
  return CorrelatedMessage.create('c0ffee00-0000-4000-8000-000000000001', action, TransportAdapterName.HTTP, data);
}

function actionHandler(action: string): ActionHandler {
  const handler = transportService.getActionHandlers()[action];
  if (!handler) {
    throw new Error(`No handler registered for ${action}`);
  }
  return handler as ActionHandler;
}

function executeOf(Command: unknown): jest.Mock {
  return new (Command as new () => { execute: jest.Mock })().execute;
}

// The position of the mock's only call; fails if it wasn't called exactly once.
function firstCall(mock: unknown): number {
  const calls = jest.mocked(mock as jest.Mock).mock.invocationCallOrder;
  expect(calls).toHaveLength(1);
  return calls[0];
}

describe('App', () => {
  // Copied out in beforeAll, because clearMocks empties the spies' calls before each test.
  let registeredTransports: unknown[][];
  let listenCallCount: number;
  let app: IAppPkg;

  beforeAll(async () => {
    const registerTransport = jest.spyOn(transportService, 'registerTransport');
    const listen = jest.spyOn(http.Server.prototype, 'listen');

    app = (await import('./app')).default;

    registeredTransports = [...registerTransport.mock.calls];
    listenCallCount = listen.mock.calls.length;
  });

  beforeEach(() => {
    jest.spyOn(serviceDiscoveryService, 'registerService').mockResolvedValue(undefined);
    jest.spyOn(serviceDiscoveryService, 'deregisterService').mockResolvedValue(undefined);
  });

  afterAll(() => {
    jest.restoreAllMocks();
  });

  describe('App - constructor', () => {
    it('should register an HTTP transport and list it as a dependency', () => {
      expect(registeredTransports.map(([name]) => name)).toEqual([TransportAdapterName.HTTP]);
      const [[, httpAdapter]] = registeredTransports;
      expect(httpAdapter).toBeInstanceOf(HTTPTransportAdapter);
      expect(app.getDependencies?.()).toEqual([transportService, httpAdapter, serviceDiscoveryService]);
    });

    it('should handle CreateLog and GetLogs', () => {
      expect(Object.keys(transportService.getActionHandlers()).sort()).toEqual(
        [AuditLogAction.CreateLog, AuditLogAction.GetLogs].sort()
      );
    });

    it('should not start the HTTP server', () => {
      expect(listenCallCount).toBe(0);
    });
  });

  describe('App - action handlers', () => {
    it('should queue a CreateLog request and answer with an empty object', async () => {
      // Arrange
      const req = buildRequest(AuditLogAction.CreateLog, { action: 'customer.update' });
      executeOf(CreateLogCommand).mockResolvedValueOnce({ queued: true });

      // Act
      const result = await actionHandler(AuditLogAction.CreateLog)(req);

      // Assert
      expect(result).toEqual({});
      expect(executeOf(CreateLogCommand).mock.calls).toEqual([[req]]);
    });

    it('should answer a GetLogs request with the page of logs', async () => {
      const req = buildRequest(AuditLogAction.GetLogs, { page: 1, limit: 10 });
      executeOf(GetLogsCommand).mockResolvedValueOnce({ results: [], count: 0 });

      const result = await actionHandler(AuditLogAction.GetLogs)(req);

      expect(result).toEqual({ results: [], count: 0 });
      expect(executeOf(GetLogsCommand).mock.calls).toEqual([[req]]);
    });

    it('should pass a command error through', async () => {
      const error = new Error('page must be greater than 0');
      executeOf(GetLogsCommand).mockRejectedValueOnce(error);

      await expect(actionHandler(AuditLogAction.GetLogs)(buildRequest(AuditLogAction.GetLogs, {}))).rejects.toBe(error);
    });
  });

  describe('App - init', () => {
    it('should connect, migrate, start the queue, then the worker, then register the service', async () => {
      // Act
      await app.init?.();

      // Assert
      expect(serviceDiscoveryService.registerService).toHaveBeenCalledWith({
        service_name: 'audit-log',
        host: 'audit-log',
        port: 3050,
      });
      const order = [
        firstCall(columnKeys),
        firstCall(appDataSource.initialize),
        firstCall(appDataSource.runMigrations),
        firstCall(auditLogQueue.initialize),
        firstCall(auditLogWorker.initialize),
        firstCall(serviceDiscoveryService.registerService),
      ];
      expect(order).toEqual([...order].sort((a, b) => a - b));
    });

    it('should refuse to start before connecting when the column keys are not valid', async () => {
      // Arrange
      const error = new Error('COLUMN_LOOKUP_KEY is not set');
      jest.mocked(columnKeys).mockImplementationOnce(() => {
        throw error;
      });

      // Act
      const act = app.init?.();

      // Assert
      await expect(act).rejects.toBe(error);
      expect(appDataSource.initialize).not.toHaveBeenCalled();
    });

    it('should not register when a migration fails', async () => {
      const error = new Error('extension "pg_trgm" is not available');
      jest.mocked(appDataSource.runMigrations).mockRejectedValueOnce(error);

      await expect(app.init?.()).rejects.toBe(error);
      expect(serviceDiscoveryService.registerService).not.toHaveBeenCalled();
    });
  });

  describe('App - shutdown', () => {
    it('should deregister its own service name, whatever its host, close the worker, then disconnect', async () => {
      // Arrange
      const host = appConfig.app.host;
      appConfig.app.host = 'audit-log-1.internal';

      // Act
      try {
        await app.shutdown?.();
      } finally {
        appConfig.app.host = host;
      }

      // Assert
      expect(serviceDiscoveryService.deregisterService).toHaveBeenCalledWith('audit-log');
      const order = [
        firstCall(serviceDiscoveryService.deregisterService),
        firstCall(auditLogWorker.close),
        firstCall(appDataSource.destroy),
      ];
      expect(order).toEqual([...order].sort((a, b) => a - b));
    });
  });

  describe('App - identity', () => {
    it('should be named audit-log', () => {
      expect(app.getName()).toBe('audit-log');
    });

    it('should run with high priority', () => {
      expect(app.getPriority?.()).toBe(AppRunPriority.High);
    });
  });
});
