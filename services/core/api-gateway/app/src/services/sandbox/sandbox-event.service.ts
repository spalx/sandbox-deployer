import { CorrelatedMessage } from '@spalx/transport-pkg';

import { SocketEvent } from '@/common/constants/socket.constants';
import { toSandboxView } from '@/common/sandbox-view';
import {
  CapacitySchema,
  DidAppendLogSchema,
  DidChangeSandboxSchema,
  DidRemoveSandboxSchema,
} from '@/dto/deployer-event.dto';
import sandboxAccessService from '@/services/sandbox/sandbox-access.service';
import visibleSandboxesService from '@/services/sandbox/visible-sandboxes.service';
import { socketService } from '@/services/socket/socket.service';

// Passes the deployer's events to the sockets of the users who may see the sandbox.
class SandboxEventService {
  async onSandboxChanged({ data }: CorrelatedMessage): Promise<void> {
    const { sandbox } = DidChangeSandboxSchema.parse(data);
    const ownerId = sandbox.owner.id;
    sandboxAccessService.forget(sandbox);

    socketService.sendToUser(ownerId, SocketEvent.SandboxChanged, toSandboxView(sandbox, ownerId));
    if (sandbox.is_public) {
      visibleSandboxesService.note(sandbox);
      socketService.sendToOthers(ownerId, SocketEvent.SandboxChanged, { ...sandbox, is_owner: false });
    } else if (visibleSandboxesService.withdraw(sandbox.id)) {
      socketService.sendToOthers(ownerId, SocketEvent.SandboxRemoved, { id: sandbox.id });
    }
  }

  async onSandboxRemoved({ data }: CorrelatedMessage): Promise<void> {
    const { id, owner_id, is_public } = DidRemoveSandboxSchema.parse(data);
    sandboxAccessService.forget({ id });

    socketService.sendToUser(owner_id, SocketEvent.SandboxRemoved, { id });
    const wasShown = visibleSandboxesService.withdraw(id);
    if (is_public || wasShown) {
      socketService.sendToOthers(owner_id, SocketEvent.SandboxRemoved, { id });
    }
  }

  async onCapacityChanged({ data }: CorrelatedMessage): Promise<void> {
    socketService.sendToAll(SocketEvent.CapacityChanged, CapacitySchema.parse(data));
  }

  async onLogAppended({ data }: CorrelatedMessage): Promise<void> {
    const { owner_id, is_public, ...part } = DidAppendLogSchema.parse(data);
    socketService.sendToUser(owner_id, SocketEvent.SandboxLog, part);
    if (is_public) {
      socketService.sendToOthers(owner_id, SocketEvent.SandboxLog, part);
    }
  }
}

export default new SandboxEventService();
