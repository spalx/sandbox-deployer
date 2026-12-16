import { randomUUID } from 'crypto';
import { CorrelatedMessage, TransportAdapterName, transportService } from '@spalx/transport-pkg';
import { logger } from '@spalx/common-loggers-pkg';

import { errorMessage } from '@/common/error-message';
import { DeployerAction } from '@/constants/deployer-action.constants';
import { CapacityDTO } from '@/dto/capacity.dto';
import { AppendedLogDTO } from '@/dto/deployment-log.dto';
import { RemovedSandboxDTO, SandboxDTO } from '@/dto/sandbox.dto';

// Sends one event at a time, so they arrive in the order they happened. A failed event is logged and dropped: it must
// not fail the work it reports, and a reader finds the current state by asking for it.
class EventBroadcaster {
  private last: Promise<void> = Promise.resolve();

  didChangeSandbox(sandbox: SandboxDTO): Promise<void> {
    return this.send(DeployerAction.DidChangeSandbox, { sandbox });
  }

  didRemoveSandbox(sandbox: RemovedSandboxDTO): Promise<void> {
    return this.send(DeployerAction.DidRemoveSandbox, sandbox);
  }

  didChangeCapacity(capacity: CapacityDTO): Promise<void> {
    return this.send(DeployerAction.DidChangeCapacity, capacity);
  }

  didAppendLog(part: AppendedLogDTO): Promise<void> {
    return this.send(DeployerAction.DidAppendLog, part);
  }

  // Resolves once every event given so far was sent, or failed.
  sent(): Promise<void> {
    return this.last;
  }

  private send(action: DeployerAction, data: object): Promise<void> {
    this.last = this.last.then(async () => {
      try {
        await transportService.broadcast(
          CorrelatedMessage.create(randomUUID(), action, TransportAdapterName.Kafka, data)
        );
      } catch (error) {
        logger.error('An event could not be sent', { action, error: errorMessage(error) });
      }
    });
    return this.last;
  }
}

export default new EventBroadcaster();
