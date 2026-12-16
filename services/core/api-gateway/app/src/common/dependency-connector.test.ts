import { IAppPkg } from '@spalx/app-life-cycle-pkg';
import { logger } from '@spalx/common-loggers-pkg';

import { DEPENDENCY_RETRY_MS } from '@/common/constants/dependency.constants';
import { DependencyConnector } from './dependency-connector';

type FakeClient = IAppPkg & { init: jest.Mock };

function client(name: string, failures = 0): FakeClient {
  const init = jest.fn().mockResolvedValue(undefined);
  for (let failure = 0; failure < failures; failure += 1) {
    init.mockRejectedValueOnce(new Error('not registered'));
  }
  return { getName: () => name, init };
}

describe('DependencyConnector', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('should start without a service that is missing, and say which', async () => {
    const connector = new DependencyConnector([client('iam'), client('deployer', 1)]);

    await connector.init();

    expect(logger.warn).toHaveBeenCalledWith(expect.any(String), { service: 'deployer', error: 'not registered' });
    await connector.shutdown();
  });

  it('should keep trying until the service registers', async () => {
    const late = client('deployer', 3);
    const connector = new DependencyConnector([late]);
    const connected = jest.fn();
    void connector.whenConnected(late).then(connected);

    await connector.init();
    await jest.advanceTimersByTimeAsync(DEPENDENCY_RETRY_MS * 2 + 10);
    expect(connected).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(DEPENDENCY_RETRY_MS * 5);

    expect(connected).toHaveBeenCalledTimes(1);
    expect(late.init).toHaveBeenCalledTimes(4);
  });

  it('should stop trying once shut down', async () => {
    const missing = client('deployer', 10);
    const connector = new DependencyConnector([missing]);
    await connector.init();

    await connector.shutdown();
    await jest.advanceTimersByTimeAsync(DEPENDENCY_RETRY_MS * 3);

    expect(missing.init).toHaveBeenCalledTimes(1);
  });

  it('should not schedule another try when it is shut down during one', async () => {
    let fail: (error: string) => void = () => undefined;
    const slow = client('deployer');
    slow.init.mockReturnValue(new Promise((_resolve, reject) => (fail = reject)));
    const connector = new DependencyConnector([slow]);
    const init = connector.init();

    await connector.shutdown();
    fail('not an Error');
    await init;

    expect(jest.getTimerCount()).toBe(0);
  });

  it('should refuse a client it was not given', () => {
    expect(() => new DependencyConnector([]).whenConnected(client('stranger'))).toThrow('stranger is not a dependency');
  });

  it('should run after the transport and service discovery', () => {
    const connector = new DependencyConnector([]);

    expect(connector.getName()).toBe('service-dependencies');
    expect(connector.getDependencies()).toHaveLength(2);
    expect(connector.getPriority()).toBeGreaterThan(0);
  });
});
