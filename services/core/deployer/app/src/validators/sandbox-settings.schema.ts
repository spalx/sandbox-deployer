import { z } from 'zod';

import { UNPRIVILEGED_RUNTIME } from '@/constants/docker.constants';
import { RepositoryCredentialKind } from '@/constants/repository.constants';
import { SandboxSettings } from '@/interfaces/sandbox-settings.interface';

const URL_CREDENTIALS = /^(https?:\/\/[^/]*@|[a-z+]+:\/\/[^/@]*:[^/@]*@)/i;
// ssh://git@git.example.com/team/shop.git, or git@git.example.com:team/shop.git
const SSH_URL = /^(ssh:\/\/|[^/:]+@[^/:]+:)/i;
const HTTPS_URL = /^https:\/\//i;
const DOMAIN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/;
const IMAGE = /^[a-z0-9][a-zA-Z0-9._/:@-]*$/;

const text = z.string('is not set').trim();
const number = text.transform(Number).pipe(z.number('must be a number'));
const positive = number.pipe(z.number().positive('must be more than 0'));
const positiveInteger = positive.pipe(z.number().int('must be a whole number'));
const reserve = number.pipe(z.number().min(0, 'must be 0 or more'));
const absolutePath = text.startsWith('/', 'must be an absolute path');
const mountSource = absolutePath.refine((path) => !path.includes(','), 'must not contain a comma');

function credentialKind(keyFile?: string, tokenFile?: string): RepositoryCredentialKind | null {
  if (keyFile) {
    return RepositoryCredentialKind.SshKey;
  }
  return tokenFile ? RepositoryCredentialKind.Token : null;
}

export const sandboxSettingsSchema = z
  .object({
    SANDBOX_REPO_URL: text
      .refine((url) => !url.startsWith('-'), 'is not a repository address')
      .refine(
        (url) => !URL_CREDENTIALS.test(url),
        'must not hold a credential; use SANDBOX_REPO_KEY_FILE or SANDBOX_REPO_TOKEN_FILE'
      ),
    SANDBOX_REPO_KEY_FILE: absolutePath.optional(),
    SANDBOX_REPO_TOKEN_FILE: absolutePath.optional(),
    SANDBOX_RECIPE_DIR: mountSource,
    SANDBOX_DATA_DIR: mountSource.optional(),
    SANDBOX_DOMAIN: text.regex(DOMAIN, 'is not a domain name'),
    SANDBOX_URL_SCHEME: text.pipe(z.enum(['http', 'https'], 'must be http or https')),
    SANDBOX_URL_PORT: positiveInteger.pipe(z.number().max(65_535, 'is not a port')).optional(),
    SANDBOX_MAX_COUNT: positiveInteger,
    SANDBOX_CPUS: positive,
    SANDBOX_MEMORY_MB: positiveInteger,
    SANDBOX_DISK_GB: positive,
    SANDBOX_CPU_OVERCOMMIT: number.pipe(z.number().min(1, 'must be 1 or more')),
    SANDBOX_RESERVED_CPUS: reserve,
    SANDBOX_RESERVED_MEMORY_MB: reserve,
    SANDBOX_RESERVED_DISK_GB: reserve,
    SANDBOX_DEPLOY_TIMEOUT_MINUTES: positive,
    SANDBOX_DEPLOY_CONCURRENCY: positiveInteger.optional(),
    SANDBOX_CONTAINER_RUNTIME: text,
    SANDBOX_ALLOW_PRIVILEGED: text.pipe(z.enum(['0', '1'], 'must be 0 or 1')).optional(),
    SANDBOX_IMAGE: text.regex(IMAGE, 'is not an image name'),
    SANDBOX_PROXY_CONTAINER_LABEL: text,
  })
  .refine((env) => !env.SANDBOX_REPO_KEY_FILE || !env.SANDBOX_REPO_TOKEN_FILE, {
    path: ['SANDBOX_REPO_TOKEN_FILE'],
    message: 'must not be set together with SANDBOX_REPO_KEY_FILE',
  })
  .refine((env) => !env.SANDBOX_REPO_KEY_FILE || SSH_URL.test(env.SANDBOX_REPO_URL), {
    path: ['SANDBOX_REPO_URL'],
    message: 'must be an SSH address when SANDBOX_REPO_KEY_FILE is set',
  })
  .refine((env) => !env.SANDBOX_REPO_TOKEN_FILE || HTTPS_URL.test(env.SANDBOX_REPO_URL), {
    path: ['SANDBOX_REPO_URL'],
    message: 'must be an https address when SANDBOX_REPO_TOKEN_FILE is set',
  })
  .refine((env) => env.SANDBOX_CONTAINER_RUNTIME === UNPRIVILEGED_RUNTIME || env.SANDBOX_ALLOW_PRIVILEGED === '1', {
    path: ['SANDBOX_CONTAINER_RUNTIME'],
    message:
      `must be ${UNPRIVILEGED_RUNTIME}: any other runtime runs sandboxes privileged, which gives their code a way ` +
      "to this server. Set SANDBOX_ALLOW_PRIVILEGED=1 to accept that on a developer's machine",
  })
  .transform((env): SandboxSettings => ({
    repository_url: env.SANDBOX_REPO_URL,
    repository_credential: credentialKind(env.SANDBOX_REPO_KEY_FILE, env.SANDBOX_REPO_TOKEN_FILE),
    recipe_dir: env.SANDBOX_RECIPE_DIR,
    data_dir: env.SANDBOX_DATA_DIR ?? null,
    domain: env.SANDBOX_DOMAIN,
    url_scheme: env.SANDBOX_URL_SCHEME,
    url_port: env.SANDBOX_URL_PORT ?? null,
    max_count: env.SANDBOX_MAX_COUNT,
    cpus: env.SANDBOX_CPUS,
    memory_mb: env.SANDBOX_MEMORY_MB,
    disk_gb: env.SANDBOX_DISK_GB,
    cpu_overcommit: env.SANDBOX_CPU_OVERCOMMIT,
    reserved_cpus: env.SANDBOX_RESERVED_CPUS,
    reserved_memory_mb: env.SANDBOX_RESERVED_MEMORY_MB,
    reserved_disk_gb: env.SANDBOX_RESERVED_DISK_GB,
    deploy_timeout_minutes: env.SANDBOX_DEPLOY_TIMEOUT_MINUTES,
    deploy_concurrency: env.SANDBOX_DEPLOY_CONCURRENCY ?? 1,
    container_runtime: env.SANDBOX_CONTAINER_RUNTIME,
    allow_privileged: env.SANDBOX_ALLOW_PRIVILEGED === '1',
    image: env.SANDBOX_IMAGE,
    proxy_container_label: env.SANDBOX_PROXY_CONTAINER_LABEL,
  }));
