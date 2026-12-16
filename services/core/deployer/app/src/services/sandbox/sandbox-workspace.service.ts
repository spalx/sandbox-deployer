import { setTimeout as sleep } from 'timers/promises';
import { logger } from '@spalx/common-loggers-pkg';

import { errorMessage } from '@/common/error-message';
import { gitEnvironment } from '@/common/git-environment';
import { sandboxHost, sandboxName, sandboxUrl } from '@/common/sandbox-address';
import sandboxConfig from '@/config/sandbox.config';
import {
  ENGINE_START_TIMEOUT_MS,
  NOTES_MAX_BYTES,
  POLL_INTERVAL_MS,
  WEB_PORT_TIMEOUT_MS,
} from '@/constants/deployment.constants';
import { RepositoryCredentialKind } from '@/constants/repository.constants';
import {
  RECIPE_SCRIPT,
  SANDBOX_DATA_SETS_DIR,
  SANDBOX_HTTP_PORT,
  SANDBOX_KEY_FILE,
  SANDBOX_KNOWN_HOSTS_FILE,
  SANDBOX_NOTES_FILE,
  SANDBOX_RECIPE_DIR,
  SANDBOX_REPOSITORY_DIR,
  SANDBOX_TOKEN_FILE,
} from '@/constants/sandbox-path.constants';
import SandboxEntity from '@/entities/sandbox.entity';
import CommandFailedError from '@/errors/command-failed.error';
import DeploymentFailedError from '@/errors/deployment-failed.error';
import { RepositoryCredential } from '@/interfaces/repository.interface';
import dockerEngine from '@/services/docker/docker-engine.service';

const REMOVE_PREVIOUS_SCRIPT = [
  'set -e',
  'docker ps --all --quiet | xargs -r docker rm --force --volumes',
  'docker volume ls --quiet | xargs -r docker volume rm --force',
  'docker network prune --force',
  'rm -rf "$1"',
].join('\n');

// What happens inside a sandbox's container.
class SandboxWorkspaceService {
  async waitForEngine(sandbox: SandboxEntity, signal: AbortSignal): Promise<void> {
    const ready = await this.poll(sandbox, ['docker', 'info'], ENGINE_START_TIMEOUT_MS, signal);
    if (!ready) {
      throw new DeploymentFailedError("The sandbox's Docker engine did not start");
    }
  }

  // Containers with a restart policy come back with the volume they are kept on, before the repository does, so Docker
  // makes empty directories in place of the files they mount from it. Images and build cache stay.
  async removePrevious(sandbox: SandboxEntity, signal: AbortSignal): Promise<void> {
    const command = ['sh', '-c', REMOVE_PREVIOUS_SCRIPT, 'remove', SANDBOX_REPOSITORY_DIR];
    await dockerEngine.exec(sandboxName(sandbox.slug), command, {
      label: 'Removing the previous containers and data',
      signal,
    });
  }

  // Keeps the credential in the sandbox only while the given work runs, however it ends.
  async withCredential<T>(
    sandbox: SandboxEntity,
    credential: RepositoryCredential | null,
    signal: AbortSignal,
    work: () => Promise<T>
  ): Promise<T> {
    if (!credential) {
      return await work();
    }

    const name = sandboxName(sandbox.slug);
    const file = this.credentialFile(credential.kind);
    const remove = async (): Promise<unknown> =>
      await dockerEngine.exec(name, ['rm', '-f', file], { label: 'Removing the repository credential' });

    let result: T;
    try {
      await dockerEngine.exec(name, ['sh', '-c', 'umask 077 && cat > "$1"', 'write', file], {
        label: 'Passing the repository credential',
        input: credential.value,
        signal,
      });
      result = await work();
    } catch (failure) {
      try {
        await remove();
      } catch (error) {
        // The container of a failed deployment is stopped next, which clears the file as well.
        logger.warn('The repository credential could not be removed', {
          sandbox_id: sandbox.id,
          error: errorMessage(error),
        });
      }
      throw failure;
    }
    await remove();
    return result;
  }

  // Returns the commit that was checked out.
  async checkOut(sandbox: SandboxEntity, signal: AbortSignal, onOutput: (chunk: Buffer) => void): Promise<string> {
    const { branch } = sandbox;
    const url = sandboxConfig.repository_url;
    const git = async (args: string[], silent = false): Promise<string> =>
      await dockerEngine.exec(sandboxName(sandbox.slug), ['git', ...args], {
        label: `Fetching the branch ${branch}`,
        env: gitEnvironment(url, sandboxConfig.repository_credential, {
          credentialFile: this.credentialFile(sandboxConfig.repository_credential),
          knownHostsFile: SANDBOX_KNOWN_HOSTS_FILE,
        }),
        signal,
        timeoutMs: null,
        onOutput: silent ? undefined : onOutput,
      });
    const inRepository = ['-C', SANDBOX_REPOSITORY_DIR];
    const remoteBranch = `refs/remotes/origin/${branch}`;

    await git(['init', '--quiet', SANDBOX_REPOSITORY_DIR]);
    await git([...inRepository, 'remote', 'add', 'origin', url]);
    await git([...inRepository, 'fetch', '--depth=1', 'origin', `+refs/heads/${branch}:${remoteBranch}`]);
    await git([...inRepository, 'checkout', '--quiet', '-B', branch, remoteBranch]);
    return (await git([...inRepository, 'rev-parse', 'HEAD'], true)).trim();
  }

  async runRecipe(
    sandbox: SandboxEntity,
    commit: string,
    signal: AbortSignal,
    onOutput: (chunk: Buffer) => void
  ): Promise<void> {
    // Both outputs go through one pipe, so their lines keep their order.
    const command = ['bash', '-c', 'exec "$@" 2>&1', 'recipe', `${SANDBOX_RECIPE_DIR}/${RECIPE_SCRIPT}`];
    try {
      await dockerEngine.exec(sandboxName(sandbox.slug), command, {
        label: 'The recipe',
        workdir: SANDBOX_REPOSITORY_DIR,
        env: this.recipeEnvironment(sandbox, commit),
        signal,
        timeoutMs: null,
        onOutput,
      });
    } catch (error) {
      if (error instanceof CommandFailedError) {
        throw new DeploymentFailedError(`The recipe ended with status ${error.exitCode}`, { cause: error });
      }
      throw error;
    }
  }

  // Asks the sandbox's own network address, as the proxy does: a server on its loopback address would not answer it.
  async waitForWebPort(sandbox: SandboxEntity, signal: AbortSignal): Promise<void> {
    const url = `http://${sandboxName(sandbox.slug)}:${SANDBOX_HTTP_PORT}/`;
    const request = ['curl', '--silent', '--output', '/dev/null', '--max-time', '5', '--noproxy', '*'];
    const host = ['--header', `Host: ${sandboxHost(sandbox.slug)}`];
    const answered = await this.poll(sandbox, [...request, ...host, url], WEB_PORT_TIMEOUT_MS, signal);
    if (!answered) {
      throw new DeploymentFailedError(`The sandbox does not answer on port ${SANDBOX_HTTP_PORT}`);
    }
  }

  async readNotes(sandbox: SandboxEntity, signal: AbortSignal): Promise<string> {
    const script = 'if [ -f "$1" ]; then head -c "$2" "$1"; fi';
    return await dockerEngine.exec(
      sandboxName(sandbox.slug),
      ['sh', '-c', script, 'read', SANDBOX_NOTES_FILE, String(NOTES_MAX_BYTES)],
      { label: 'Reading the notes', signal }
    );
  }

  private recipeEnvironment(sandbox: SandboxEntity, commit: string): Record<string, string> {
    const kind = sandboxConfig.repository_credential;
    return {
      SANDBOX_ID: sandbox.id,
      SANDBOX_SLUG: sandbox.slug,
      SANDBOX_HOST: sandboxHost(sandbox.slug),
      SANDBOX_URL: sandboxUrl(sandbox.slug),
      SANDBOX_BRANCH: sandbox.branch,
      SANDBOX_COMMIT: commit,
      SANDBOX_DIR: SANDBOX_REPOSITORY_DIR,
      SANDBOX_HTTP_PORT: String(SANDBOX_HTTP_PORT),
      SANDBOX_NOTES_FILE,
      ...(sandbox.data_sets.length ? { SANDBOX_DATA_DIR: SANDBOX_DATA_SETS_DIR } : {}),
      ...(kind === RepositoryCredentialKind.SshKey ? { SANDBOX_GIT_KEY_FILE: SANDBOX_KEY_FILE } : {}),
      ...(kind === RepositoryCredentialKind.Token ? { SANDBOX_GIT_TOKEN_FILE: SANDBOX_TOKEN_FILE } : {}),
    };
  }

  private credentialFile(kind: RepositoryCredentialKind | null): string {
    return kind === RepositoryCredentialKind.Token ? SANDBOX_TOKEN_FILE : SANDBOX_KEY_FILE;
  }

  // Repeats a command until it succeeds. false when the time is up first.
  private async poll(
    sandbox: SandboxEntity,
    command: string[],
    timeoutMs: number,
    signal: AbortSignal
  ): Promise<boolean> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      try {
        await dockerEngine.exec(sandboxName(sandbox.slug), command, { label: 'Checking the sandbox', signal });
        return true;
      } catch (error) {
        signal.throwIfAborted();
        if (!(error instanceof CommandFailedError)) {
          throw error;
        }
      }
      await sleep(POLL_INTERVAL_MS, undefined, { signal });
    }
    return false;
  }
}

export default new SandboxWorkspaceService();
