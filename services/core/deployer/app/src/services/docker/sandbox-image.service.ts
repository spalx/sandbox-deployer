import { createHash } from 'crypto';
import { readdir, readFile } from 'fs/promises';
import { join } from 'path';
import { logger } from '@spalx/common-loggers-pkg';

import sandboxConfig from '@/config/sandbox.config';
import { SANDBOX_IMAGE_DIR } from '@/constants/container-path.constants';
import { IMAGE_BUILD_TIMEOUT_MS, IMAGE_HASH_LABEL } from '@/constants/docker.constants';
import dockerEngine from '@/services/docker/docker-engine.service';

class SandboxImageService {
  private pending: Promise<void> | null = null;

  // Builds the sandbox image when the server lacks it, or has one this service built from other files. An image of
  // that name built by someone else is used as it is.
  async ensure(): Promise<void> {
    this.pending ??= this.build().finally(() => {
      this.pending = null;
    });
    await this.pending;
  }

  private async build(): Promise<void> {
    const hash = await this.hashFiles();
    const builtFrom = await dockerEngine.getImageLabel(sandboxConfig.image, IMAGE_HASH_LABEL);
    if (builtFrom === hash || builtFrom === '') {
      return;
    }

    logger.info('Building the sandbox image', { image: sandboxConfig.image });
    await dockerEngine.buildImage(
      SANDBOX_IMAGE_DIR,
      sandboxConfig.image,
      `${IMAGE_HASH_LABEL}=${hash}`,
      IMAGE_BUILD_TIMEOUT_MS
    );
    logger.info('Built the sandbox image', { image: sandboxConfig.image });
  }

  private async hashFiles(): Promise<string> {
    const hash = createHash('sha256');
    for (const name of (await readdir(SANDBOX_IMAGE_DIR)).sort()) {
      hash.update(name).update(await readFile(join(SANDBOX_IMAGE_DIR, name)));
    }
    return hash.digest('hex');
  }
}

export default new SandboxImageService();
