import { execFileSync } from 'child_process';
import { chmodSync, cpSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join, resolve } from 'path';
import { GenericContainer, StartedTestContainer, Wait } from 'testcontainers';

import { GIT_CONFIG_FILE, GIT_SERVER_NAME, WORK_DIR } from './work-dir';

const IMAGE = 'alpine:3.24';
const RECIPE_EXAMPLE = resolve(__dirname, '../../../../../../env/deployer/recipe.example/deploy.sh');
const START_SCRIPT = [
  'set -e',
  'apk add --no-cache git openssh-server',
  'ssh-keygen -A',
  'adduser -D git',
  // An account without a password is locked, and a locked one cannot sign in with a key either.
  "sed -i 's/^git:!/git:*/' /etc/shadow",
  'mkdir -p /home/git/.ssh',
  'cp /srv/authorized_keys /home/git/.ssh/authorized_keys',
  'chown -R git:git /home/git/.ssh /srv/demo.git',
  'chmod 700 /home/git/.ssh && chmod 600 /home/git/.ssh/authorized_keys',
  'exec /usr/sbin/sshd -D -e',
].join('\n');

const REPOSITORY = join(WORK_DIR, 'repository');

function git(...args: string[]): void {
  execFileSync('git', ['-C', REPOSITORY, '-c', 'user.name=demo', '-c', 'user.email=demo@example.com', ...args]);
}

function commitBranch(branch: string, file: string, content: string): void {
  git('checkout', '--quiet', '-B', branch, 'main');
  writeFileSync(join(REPOSITORY, file), content);
  git('add', '--all');
  git('commit', '--quiet', '--message', `Change ${file}`);
}

// Makes the recipe, the data sets, the key and a repository with one branch for each outcome.
export function prepareWorkDir(): string {
  mkdirSync(REPOSITORY, { recursive: true });
  cpSync(join(__dirname, 'recipe'), join(WORK_DIR, 'recipe'), { recursive: true });
  cpSync(RECIPE_EXAMPLE, join(WORK_DIR, 'recipe', 'example.sh'));
  chmodSync(join(WORK_DIR, 'recipe', 'example.sh'), 0o755);
  writeFileSync(GIT_CONFIG_FILE, '');
  cpSync(join(__dirname, 'data-sets'), join(WORK_DIR, 'data-sets'), { recursive: true });

  const key = join(WORK_DIR, 'repository-key');
  execFileSync('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-C', 'deployer', '-f', key]);

  cpSync(join(__dirname, 'demo-repository'), REPOSITORY, { recursive: true });
  git('init', '--quiet', '--initial-branch=main');
  git('add', '--all');
  git('commit', '--quiet', '--message', 'Add the site');
  commitBranch('feature/next', 'site/index.html', 'the next branch\n');
  commitBranch('broken', 'recipe-fails', '');
  commitBranch('slow', 'recipe-hangs', '');
  git('checkout', '--quiet', 'main');
  execFileSync('git', ['clone', '--quiet', '--bare', REPOSITORY, join(WORK_DIR, 'demo.git')]);

  return readFileSync(key, 'utf8');
}

export async function startGitServer(): Promise<StartedTestContainer> {
  const server = await new GenericContainer(IMAGE)
    .withCopyDirectoriesToContainer([{ source: join(WORK_DIR, 'demo.git'), target: '/srv/demo.git' }])
    .withCopyFilesToContainer([{ source: join(WORK_DIR, 'repository-key.pub'), target: '/srv/authorized_keys' }])
    .withCommand(['sh', '-c', START_SCRIPT])
    .withExposedPorts(22)
    .withWaitStrategy(Wait.forLogMessage(/Server listening/))
    .start();

  // Sandboxes reach the server by its name on their network. The deployer, on this machine, reaches its port.
  const address = `ssh://git@127.0.0.1:${server.getMappedPort(22)}/`;
  writeFileSync(GIT_CONFIG_FILE, `[url "${address}"]\n\tinsteadOf = ssh://git@${GIT_SERVER_NAME}/\n`);
  return server;
}
