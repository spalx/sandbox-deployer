import { mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

// Holds the recipe, the repository and the key the test makes. Docker mounts the recipe from here. A new directory for
// each run: Docker Desktop goes on reporting a path as missing for a while after it was removed.
process.env.E2E_WORK_DIR ??= mkdtempSync(join(tmpdir(), 'sandbox-deployer-e2e-'));

export const WORK_DIR = process.env.E2E_WORK_DIR;
export const GIT_CONFIG_FILE = join(WORK_DIR, 'gitconfig');
export const GIT_SERVER_NAME = 'git-server';
export const PROXY_LABEL = 'sandbox-deployer-e2e.role';
