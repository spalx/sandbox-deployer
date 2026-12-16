import { once } from 'events';
import { createServer } from 'http';
import { CorrelatedMessage, transportService } from '@spalx/transport-pkg';

import { DeployerEvent } from '@/common/constants/deployer.constants';
import { DependencyConnector } from '@/common/dependency-connector';
import redis from '@/common/redis';
import appConfig from '@/config/app.config';
import sandboxEventService from '@/services/sandbox/sandbox-event.service';
import seedService from '@/services/seed/seed.service';
import app from './app';

jest.mock('@/services/sandbox/sandbox-event.service');
jest.mock('@/services/seed/seed.service');

const appUrl = `http://127.0.0.1:${appConfig.port}`;

describe('App', () => {
  beforeEach(() => {
    jest.spyOn(redis, 'connect').mockResolvedValue(undefined);
    jest.spyOn(redis, 'disconnect').mockReturnValue(undefined);
  });

  it.each([
    [DeployerEvent.DidChangeSandbox, sandboxEventService.onSandboxChanged],
    [DeployerEvent.DidRemoveSandbox, sandboxEventService.onSandboxRemoved],
    [DeployerEvent.DidChangeCapacity, sandboxEventService.onCapacityChanged],
    [DeployerEvent.DidAppendLog, sandboxEventService.onLogAppended],
  ])('should handle %s', async (event, handler) => {
    const message = CorrelatedMessage.create('1', event, 'Kafka');

    await transportService.getSubscribedBroadcastableActions()[event](message);

    expect(handler).toHaveBeenCalledWith(message);
  });

  it('should serve, and seed once iam has connected', async () => {
    jest.spyOn(DependencyConnector.prototype, 'whenConnected').mockResolvedValue(undefined);

    await app.init();
    const response = await fetch(`${appUrl}/api/v1/me`);
    await app.shutdown();

    expect(response.status).toBe(401);
    expect(seedService.seed).toHaveBeenCalledTimes(1);
    expect(seedService.stop).toHaveBeenCalledTimes(1);
    expect(redis.disconnect).toHaveBeenCalledTimes(1);
    await expect(fetch(appUrl)).rejects.toThrow();
  });

  it('should fail to start when its port is taken', async () => {
    jest.spyOn(DependencyConnector.prototype, 'whenConnected').mockReturnValue(new Promise(() => undefined));
    const squatter = createServer().listen(appConfig.port);
    await once(squatter, 'listening');

    await expect(app.init()).rejects.toThrow('EADDRINUSE');

    squatter.close();
  });

  it('should start after what it depends on', () => {
    expect(app.getName()).toBe('api-gateway');
    expect(app.getDependencies()).toHaveLength(4);
    expect(app.getPriority()).toBeGreaterThan(0);
  });
});
