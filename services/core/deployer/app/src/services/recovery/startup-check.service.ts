import { constants } from 'fs';
import { access } from 'fs/promises';
import { join } from 'path';

import sandboxConfig from '@/config/sandbox.config';
import { RECIPE_DIR } from '@/constants/container-path.constants';
import { RECIPE_SCRIPT } from '@/constants/sandbox-path.constants';
import dockerEngine from '@/services/docker/docker-engine.service';
import repositoryCredentialService from '@/services/git/repository-credential.service';

class StartupCheckService {
  // Refuses to start with a recipe, credential or container runtime that no deployment could use.
  async run(): Promise<void> {
    try {
      await access(join(RECIPE_DIR, RECIPE_SCRIPT), constants.X_OK);
    } catch (error) {
      throw new Error(`SANDBOX_RECIPE_DIR has no executable ${RECIPE_SCRIPT}`, { cause: error });
    }

    await repositoryCredentialService.read();

    const { runtimes } = await dockerEngine.getInfo();
    if (!runtimes.includes(sandboxConfig.container_runtime)) {
      throw new Error(
        `SANDBOX_CONTAINER_RUNTIME is ${sandboxConfig.container_runtime}, which this server does not have. ` +
          `It has: ${runtimes.join(', ')}`
      );
    }
  }
}

export default new StartupCheckService();
