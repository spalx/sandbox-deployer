import { logger } from '@spalx/common-loggers-pkg';

import { INTERRUPTED_REASON, SandboxStatus } from '@/constants/sandbox.constants';
import maintenanceQueue from '@/queues/queues/maintenance.queue';
import sandboxRepository from '@/repositories/sandbox.repository';
import eventBroadcaster from '@/services/events/event-broadcaster.service';
import reverseProxyService from '@/services/proxy/reverse-proxy.service';
import sandboxResourceService from '@/services/sandbox/sandbox-resource.service';
import { buildSandbox } from '../../../test/factories/sandbox.factory';
import recoveryService from './recovery.service';

jest.mock('@/queues/queues/maintenance.queue');
jest.mock('@/repositories/sandbox.repository');
jest.mock('@/services/events/event-broadcaster.service');
jest.mock('@/services/proxy/reverse-proxy.service');
jest.mock('@/services/sandbox/sandbox-resource.service');

const repository = jest.mocked(sandboxRepository);

describe('RecoveryService', () => {
  describe('failInterrupted', () => {
    beforeEach(() => {
      repository.findByStatus.mockResolvedValue([
        buildSandbox({ id: 'a', status: SandboxStatus.Queued }),
        buildSandbox({ id: 'b', status: SandboxStatus.Deploying }),
      ]);
      repository.failDeployment.mockResolvedValue(buildSandbox({ status: SandboxStatus.Failed }));
    });

    it('should stop and fail what was queued or deploying, with a clear reason', async () => {
      await recoveryService.failInterrupted();

      expect(repository.findByStatus).toHaveBeenCalledWith(['queued', 'deploying']);
      expect(sandboxResourceService.stop).toHaveBeenCalledTimes(2);
      expect(repository.failDeployment.mock.calls).toEqual([
        ['a', INTERRUPTED_REASON],
        ['b', INTERRUPTED_REASON],
      ]);
      expect(eventBroadcaster.didChangeSandbox).toHaveBeenCalledTimes(2);
    });

    it('should fail them although a container cannot be stopped', async () => {
      jest.mocked(sandboxResourceService.stop).mockRejectedValueOnce(new Error('timeout'));
      repository.failDeployment.mockResolvedValueOnce(null);

      await recoveryService.failInterrupted();

      expect(repository.failDeployment).toHaveBeenCalledTimes(2);
      expect(eventBroadcaster.didChangeSandbox).toHaveBeenCalledTimes(1);
      expect(logger.error).toHaveBeenCalledTimes(1);
    });
  });

  it('should reconnect the proxy to running sandboxes and resume removals', async () => {
    const running = [buildSandbox({ id: 'a' })];
    repository.findByStatus.mockImplementation(async ([status]) =>
      status === SandboxStatus.Running ? running : [buildSandbox({ id: 'b', status: SandboxStatus.Destroying })]
    );

    await recoveryService.reconcile();

    expect(maintenanceQueue.remove).toHaveBeenCalledWith('b');
    expect(reverseProxyService.connect).toHaveBeenCalledWith(running);
  });
});
