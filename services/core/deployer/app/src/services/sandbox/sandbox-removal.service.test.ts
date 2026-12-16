import { SandboxStatus } from '@/constants/sandbox.constants';
import sandboxRepository from '@/repositories/sandbox.repository';
import capacityService from '@/services/capacity/capacity.service';
import deploymentRegistry from '@/services/deployment/deployment-registry.service';
import eventBroadcaster from '@/services/events/event-broadcaster.service';
import sandboxResourceService from '@/services/sandbox/sandbox-resource.service';
import { buildSandbox, SANDBOX_ID } from '../../../test/factories/sandbox.factory';
import sandboxRemovalService from './sandbox-removal.service';

jest.mock('@/repositories/sandbox.repository');
jest.mock('@/services/capacity/capacity.service');
jest.mock('@/services/deployment/deployment-registry.service');
jest.mock('@/services/events/event-broadcaster.service');
jest.mock('@/services/sandbox/sandbox-resource.service');

describe('SandboxRemovalService - remove', () => {
  beforeEach(() => {
    jest.mocked(sandboxRepository.findById).mockResolvedValue(buildSandbox({ status: SandboxStatus.Destroying }));
    jest.mocked(sandboxResourceService.remove).mockReset();
  });

  it('should end the deployment, remove everything, free the spot and announce it', async () => {
    await sandboxRemovalService.remove(SANDBOX_ID);

    const order = [
      jest.mocked(deploymentRegistry.abort),
      jest.mocked(sandboxResourceService.remove),
      jest.mocked(sandboxRepository.delete),
      jest.mocked(eventBroadcaster.didRemoveSandbox),
      jest.mocked(capacityService.getCapacity),
      jest.mocked(eventBroadcaster.didChangeCapacity),
    ].map((mock) => mock.mock.invocationCallOrder[0]);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(eventBroadcaster.didRemoveSandbox).toHaveBeenCalledWith({
      id: SANDBOX_ID,
      owner_id: 'owner-1',
      is_public: false,
    });
  });

  it('should keep the spot while something of the sandbox is left', async () => {
    jest.mocked(sandboxResourceService.remove).mockRejectedValue(new Error('volume is in use'));

    await expect(sandboxRemovalService.remove(SANDBOX_ID)).rejects.toThrow('volume is in use');
    expect(sandboxRepository.delete).not.toHaveBeenCalled();
  });

  it.each([
    ['is gone', null],
    ['is not being destroyed', buildSandbox()],
  ])('should do nothing when the sandbox %s', async (_name, sandbox) => {
    jest.mocked(sandboxRepository.findById).mockResolvedValue(sandbox);

    await sandboxRemovalService.remove(SANDBOX_ID);

    expect(sandboxResourceService.remove).not.toHaveBeenCalled();
  });
});
