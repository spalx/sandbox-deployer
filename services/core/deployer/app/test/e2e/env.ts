import { join } from 'path';

import { GIT_CONFIG_FILE, GIT_SERVER_NAME, PROXY_LABEL, WORK_DIR } from './work-dir';

const runtime = process.env.SANDBOX_CONTAINER_RUNTIME || 'runc';

// The runtime and the image can be given from outside, to run the same test on a server with another runtime.
Object.assign(process.env, {
  GIT_CONFIG_GLOBAL: GIT_CONFIG_FILE,
  SANDBOX_REPO_URL: `ssh://git@${GIT_SERVER_NAME}/srv/demo.git`,
  SANDBOX_REPO_KEY_FILE: join(WORK_DIR, 'repository-key'),
  SANDBOX_RECIPE_DIR: join(WORK_DIR, 'recipe'),
  SANDBOX_DATA_DIR: join(WORK_DIR, 'data-sets'),
  SANDBOX_DOMAIN: 'sandboxes.localhost',
  SANDBOX_URL_SCHEME: 'http',
  SANDBOX_MAX_COUNT: '1',
  SANDBOX_CPUS: '2',
  SANDBOX_MEMORY_MB: '1024',
  SANDBOX_DISK_GB: '2',
  SANDBOX_RESERVED_CPUS: '0',
  SANDBOX_RESERVED_MEMORY_MB: '0',
  SANDBOX_RESERVED_DISK_GB: '0',
  SANDBOX_DEPLOY_TIMEOUT_MINUTES: '15',
  SANDBOX_CONTAINER_RUNTIME: runtime,
  SANDBOX_ALLOW_PRIVILEGED: process.env.SANDBOX_ALLOW_PRIVILEGED || (runtime === 'sysbox-runc' ? '0' : '1'),
  SANDBOX_IMAGE: process.env.SANDBOX_IMAGE || 'sandbox-deployer-e2e:latest',
  SANDBOX_PROXY_CONTAINER_LABEL: `${PROXY_LABEL}=reverse-proxy`,
});
