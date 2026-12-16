import { logger } from '@spalx/common-loggers-pkg';

import { errorMessage } from '@/common/error-message';
import { INTERRUPTED_REASON, SandboxStatus } from '@/constants/sandbox.constants';
import SandboxEntity from '@/entities/sandbox.entity';
import maintenanceQueue from '@/queues/queues/maintenance.queue';
import sandboxRepository from '@/repositories/sandbox.repository';
import eventBroadcaster from '@/services/events/event-broadcaster.service';
import reverseProxyService from '@/services/proxy/reverse-proxy.service';
import sandboxResourceService from '@/services/sandbox/sandbox-resource.service';

class RecoveryService {
  // Nothing runs the deployments a previous process left unfinished. The recipe itself may still be running in the
  // sandbox, with the repository credential beside it, until the container stops.
  async failInterrupted(): Promise<void> {
    const interrupted = await sandboxRepository.findByStatus([SandboxStatus.Queued, SandboxStatus.Deploying]);
    await Promise.all(interrupted.map((sandbox) => this.fail(sandbox)));
  }

  async reconcile(): Promise<void> {
    const [running, destroying] = await Promise.all([
      sandboxRepository.findByStatus([SandboxStatus.Running]),
      sandboxRepository.findByStatus([SandboxStatus.Destroying]),
    ]);
    for (const sandbox of destroying) {
      await maintenanceQueue.remove(sandbox.id);
    }
    await reverseProxyService.connect(running);
  }

  private async fail(sandbox: SandboxEntity): Promise<void> {
    try {
      await sandboxResourceService.stop(sandbox);
    } catch (error) {
      logger.error('The container of an interrupted deployment could not be stopped', {
        sandbox_id: sandbox.id,
        error: errorMessage(error),
      });
    }
    const failed = await sandboxRepository.failDeployment(sandbox.id, INTERRUPTED_REASON);
    if (failed) {
      void eventBroadcaster.didChangeSandbox(failed.output());
    }
  }
}

export default new RecoveryService();
