import { CorrelatedMessage } from '@spalx/transport-pkg';

import sandboxAccessService from '@/services/sandbox/sandbox-access.service';
import { socketService } from '@/services/socket/socket.service';
import { buildCapacity, buildSandbox, OWNER_ID } from '../../../test/support/factories';
import sandboxEventService from './sandbox-event.service';

jest.mock('@/services/sandbox/sandbox-access.service');
jest.mock('@/services/socket/socket.service');

const event = (data: object): CorrelatedMessage => CorrelatedMessage.create('1', 'event', 'Kafka', data);

describe('SandboxEventService', () => {
  it('should drop what is known about access on every change', async () => {
    await sandboxEventService.onSandboxChanged(event({ sandbox: buildSandbox() }));
    await sandboxEventService.onSandboxRemoved(event({ id: 'gone', owner_id: OWNER_ID, is_public: false }));

    expect(sandboxAccessService.forget).toHaveBeenCalledWith(buildSandbox());
    expect(sandboxAccessService.forget).toHaveBeenCalledWith({ id: 'gone' });
  });

  it('should name a private sandbox to nobody but its owner', async () => {
    const sandbox = buildSandbox();
    const part = { sandbox_id: sandbox.id, deployment_id: 'd', sequence: 1, text: 'x' };

    await sandboxEventService.onSandboxChanged(event({ sandbox }));
    await sandboxEventService.onLogAppended(event({ ...part, owner_id: OWNER_ID, is_public: false }));
    await sandboxEventService.onSandboxRemoved(event({ id: sandbox.id, owner_id: OWNER_ID, is_public: false }));

    expect(socketService.sendToUser).toHaveBeenCalledTimes(3);
    expect(socketService.sendToUser).toHaveBeenCalledWith(OWNER_ID, 'sandbox.log', part);
    expect(socketService.sendToOthers).not.toHaveBeenCalled();
    expect(socketService.sendToAll).not.toHaveBeenCalled();
  });

  it('should tell others once that a visible sandbox is gone for them', async () => {
    const sandbox = buildSandbox({ id: 'shared', is_public: true });

    await sandboxEventService.onSandboxChanged(event({ sandbox }));
    await sandboxEventService.onSandboxChanged(event({ sandbox: { ...sandbox, is_public: false } }));
    await sandboxEventService.onSandboxChanged(event({ sandbox: { ...sandbox, is_public: false } }));

    expect(jest.mocked(socketService.sendToOthers).mock.calls).toEqual([
      [OWNER_ID, 'sandbox.changed', { ...sandbox, is_owner: false }],
      [OWNER_ID, 'sandbox.removed', { id: 'shared' }],
    ]);
  });

  it('should tell everyone about a removed visible sandbox, its log and the spots', async () => {
    const part = { sandbox_id: 's', deployment_id: 'd', sequence: 1, text: 'x' };

    await sandboxEventService.onLogAppended(event({ ...part, owner_id: OWNER_ID, is_public: true }));
    await sandboxEventService.onSandboxRemoved(event({ id: 's', owner_id: OWNER_ID, is_public: true }));
    await sandboxEventService.onCapacityChanged(event(buildCapacity()));

    expect(socketService.sendToOthers).toHaveBeenCalledWith(OWNER_ID, 'sandbox.log', part);
    expect(socketService.sendToOthers).toHaveBeenCalledWith(OWNER_ID, 'sandbox.removed', { id: 's' });
    expect(socketService.sendToAll).toHaveBeenCalledWith('capacity.changed', buildCapacity());
  });
});
