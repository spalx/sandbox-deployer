import { DESTROYED_REASON, SandboxStatus } from '@/constants/sandbox.constants';
import DeploymentFailedError from '@/errors/deployment-failed.error';
import sandboxRepository from '@/repositories/sandbox.repository';
import capacityService from '@/services/capacity/capacity.service';
import deploymentRegistry from '@/services/deployment/deployment-registry.service';
import eventBroadcaster from '@/services/events/event-broadcaster.service';
import sandboxResourceService from '@/services/sandbox/sandbox-resource.service';

class SandboxRemovalService {
  // Gives the spot back only once nothing of the sandbox is left on the server.
  async remove(sandboxId: string): Promise<void> {
    const sandbox = await sandboxRepository.findById(sandboxId);
    if (sandbox?.status !== SandboxStatus.Destroying) {
      return;
    }

    await deploymentRegistry.abort(sandbox.id, new DeploymentFailedError(DESTROYED_REASON));
    await sandboxResourceService.remove(sandbox);
    await sandboxRepository.delete(sandbox.id);

    void eventBroadcaster.didRemoveSandbox({
      id: sandbox.id,
      owner_id: sandbox.owner_id,
      is_public: sandbox.is_public,
    });
    void eventBroadcaster.didChangeCapacity(await capacityService.getCapacity());
  }
}

export default new SandboxRemovalService();
