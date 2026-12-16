// Where compose.yml mounts each of these in the deployer's own container.
export const RECIPE_DIR = '/recipe';
export const DATA_SETS_DIR = '/data-sets';
export const REPOSITORY_KEY_FILE = '/run/secrets/repository-key';
export const REPOSITORY_TOKEN_FILE = '/run/secrets/repository-token';
export const SANDBOX_IMAGE_DIR = '/app/sandbox-image';
// An empty named volume, so its file system is the one that holds the sandboxes' volumes.
export const DISK_PROBE_DIR = '/disk-probe';
