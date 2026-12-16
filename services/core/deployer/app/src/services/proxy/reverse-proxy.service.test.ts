import { logger } from '@spalx/common-loggers-pkg';

import dockerEngine from '@/services/docker/docker-engine.service';
import { buildSandbox } from '../../../test/factories/sandbox.factory';
import reverseProxyService from './reverse-proxy.service';

jest.mock('timers/promises', () => ({ setTimeout: jest.fn() }));
jest.mock('@/services/docker/docker-engine.service');

const engine = jest.mocked(dockerEngine);
const NAME = 'sbx-abcd1234';

describe('ReverseProxyService', () => {
  describe('connect', () => {
    it('should connect each proxy to the networks it lacks', async () => {
      engine.findContainers.mockResolvedValue(['proxy-1', 'proxy-2']);
      engine.getContainerNetworks.mockResolvedValueOnce(['edge', NAME]).mockResolvedValueOnce(['edge']);

      await reverseProxyService.connect([buildSandbox(), buildSandbox({ slug: 'efgh5678' })]);

      expect(engine.findContainers).toHaveBeenCalledWith('role=proxy');
      expect(engine.connectNetwork.mock.calls).toEqual([
        ['sbx-efgh5678', 'proxy-1'],
        [NAME, 'proxy-2'],
        ['sbx-efgh5678', 'proxy-2'],
      ]);
    });

    it('should warn, not fail, when no proxy runs', async () => {
      engine.findContainers.mockResolvedValue([]);

      await reverseProxyService.connect([buildSandbox()]);

      expect(logger.warn).toHaveBeenCalledTimes(1);
    });

    it('should ask for nothing when there is no sandbox', async () => {
      await reverseProxyService.connect([]);

      expect(engine.findContainers).not.toHaveBeenCalled();
    });
  });

  describe('closeConnections', () => {
    beforeEach(() => {
      engine.findContainers.mockResolvedValue(['proxy-1', 'proxy-2']);
      engine.signalContainer.mockReset().mockResolvedValue(undefined);
    });

    it('should have every proxy replace its workers', async () => {
      await reverseProxyService.closeConnections();

      expect(engine.findContainers).toHaveBeenCalledWith('role=proxy');
      expect(engine.signalContainer.mock.calls).toEqual([
        ['proxy-1', 'HUP'],
        ['proxy-2', 'HUP'],
      ]);
      expect(logger.error).not.toHaveBeenCalled();
    });

    it('should log a failure and try once more', async () => {
      engine.findContainers.mockRejectedValueOnce(new Error('engine is busy'));

      await reverseProxyService.closeConnections();

      expect(logger.error).toHaveBeenCalledTimes(1);
      expect(engine.signalContainer).toHaveBeenCalledTimes(2);
    });

    it('should give up after the second failure without throwing', async () => {
      engine.signalContainer.mockRejectedValue(new Error('container is not running'));

      await expect(reverseProxyService.closeConnections()).resolves.toBeUndefined();

      expect(engine.findContainers).toHaveBeenCalledTimes(2);
      expect(logger.error).toHaveBeenLastCalledWith("The reverse proxy's open connections could not be closed", {
        attempt: '2 of 2',
        error: 'container is not running',
      });
    });
  });
});
