import { join, resolve } from 'path';

import { WORK_DIR } from './work-dir';

// Replaces @/constants/container-path.constants: here the deployer runs on the machine itself.
export const RECIPE_DIR = join(WORK_DIR, 'recipe');
export const DATA_SETS_DIR = join(WORK_DIR, 'data-sets');
export const REPOSITORY_KEY_FILE = join(WORK_DIR, 'repository-key');
export const REPOSITORY_TOKEN_FILE = join(WORK_DIR, 'repository-token');
export const SANDBOX_IMAGE_DIR = resolve(__dirname, '../../../sandbox-image');
export const DISK_PROBE_DIR = '/';
