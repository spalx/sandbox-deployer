import { sandboxName } from '@/common/sandbox-address';
import sandboxConfig from '@/config/sandbox.config';
import { UNPRIVILEGED_RUNTIME } from '@/constants/docker.constants';
import SandboxEntity from '@/entities/sandbox.entity';
import dataSetService from '@/services/data-set/data-set.service';
import dockerEngine from '@/services/docker/docker-engine.service';
import sandboxImageService from '@/services/docker/sandbox-image.service';
import reverseProxyService from '@/services/proxy/reverse-proxy.service';

// What a sandbox occupies on the server: one container, one volume and one network.
class SandboxResourceService {
  // Starts a new container on the sandbox's volume, so each deployment begins without the previous one's processes
  // and files, yet with its images and build cache.
  async create(sandbox: SandboxEntity, signal: AbortSignal): Promise<void> {
    const name = sandboxName(sandbox.slug);
    const dataSetDir = await dataSetService.resolveDirectory(sandbox.data_set);
    await sandboxImageService.ensure();

    await dockerEngine.removeContainer(name);
    await dockerEngine.createNetwork(name, sandbox.id, signal);
    await dockerEngine.createVolume(name, sandbox.id, signal);
    await dockerEngine.createContainer(
      {
        name,
        sandboxId: sandbox.id,
        image: sandboxConfig.image,
        runtime: sandboxConfig.container_runtime,
        privileged: sandboxConfig.container_runtime !== UNPRIVILEGED_RUNTIME,
        cpus: sandboxConfig.cpus,
        memoryMb: sandboxConfig.memory_mb,
        recipeDir: sandboxConfig.recipe_dir,
        dataSetDir,
      },
      signal
    );
    await dockerEngine.startContainer(name, signal);
    await reverseProxyService.connect([sandbox]);
  }

  // Ends everything that runs in the sandbox and clears its memory-only files.
  async stop(sandbox: SandboxEntity): Promise<void> {
    await dockerEngine.stopContainer(sandboxName(sandbox.slug));
  }

  // Succeeds when there is nothing left to remove, so it can be repeated after a failure.
  async remove(sandbox: SandboxEntity): Promise<void> {
    const name = sandboxName(sandbox.slug);
    await dockerEngine.removeContainer(name);
    for (const container of await dockerEngine.getNetworkContainers(name)) {
      await dockerEngine.disconnectNetwork(name, container);
    }
    await dockerEngine.removeNetwork(name);
    await dockerEngine.removeVolume(name);
  }
}

export default new SandboxResourceService();
