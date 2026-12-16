export const SANDBOX_REPOSITORY_DIR = '/workspace/repo';
export const SANDBOX_NOTES_FILE = '/workspace/notes.txt';
export const SANDBOX_RECIPE_DIR = '/recipe';
export const SANDBOX_DATA_SETS_DIR = '/data-sets';
export const SANDBOX_DOCKER_DIR = '/var/lib/docker';
export const SANDBOX_HTTP_PORT = 80;
// Held in memory only: it is never written to the sandbox's disk, and is gone when the container stops.
export const SANDBOX_SECRETS_DIR = '/run/sandbox';
export const SANDBOX_KEY_FILE = `${SANDBOX_SECRETS_DIR}/repository-key`;
export const SANDBOX_TOKEN_FILE = `${SANDBOX_SECRETS_DIR}/repository-token`;
export const SANDBOX_KNOWN_HOSTS_FILE = `${SANDBOX_SECRETS_DIR}/known-hosts`;
export const RECIPE_SCRIPT = 'deploy.sh';
