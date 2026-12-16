import { logger } from '@spalx/common-loggers-pkg';

import sandboxConfig from '@/config/sandbox.config';
import { RepositoryCredentialKind } from '@/constants/repository.constants';
import CommandFailedError from '@/errors/command-failed.error';
import dockerEngine from '@/services/docker/docker-engine.service';
import { buildSandbox, COMMIT, SANDBOX_ID } from '../../../test/factories/sandbox.factory';
import sandboxWorkspaceService from './sandbox-workspace.service';

jest.mock('@/services/docker/docker-engine.service');
jest.mock('@/config/sandbox.config', () => ({
  __esModule: true,
  default: {
    repository_url: 'https://git.example.com/team/shop.git',
    repository_credential: null,
    domain: 'sandboxes.example.com',
    url_scheme: 'https',
    url_port: null,
  },
}));

const exec = jest.mocked(dockerEngine.exec);
const settings = sandboxConfig as { repository_credential: RepositoryCredentialKind | null };
const NAME = 'sbx-abcd1234';
const HOSTILE = 'fix/$(id);`id`';
const sandbox = buildSandbox();
const refused = new CommandFailedError('Checking the sandbox', 1, 'refused');

function commands(): string[][] {
  return exec.mock.calls.map(([, command]) => [...command]);
}

describe('SandboxWorkspaceService', () => {
  let controller: AbortController;

  beforeEach(() => {
    controller = new AbortController();
    settings.repository_credential = null;
    exec.mockReset().mockResolvedValue('');
  });

  describe('waitForEngine', () => {
    it('should ask again until the engine answers', async () => {
      exec.mockRejectedValueOnce(refused);

      await sandboxWorkspaceService.waitForEngine(sandbox, controller.signal);

      expect(commands()).toEqual([
        ['docker', 'info'],
        ['docker', 'info'],
      ]);
    });

    it('should fail when the engine never answers', async () => {
      exec.mockRejectedValue(refused);
      const now = jest.spyOn(Date, 'now').mockReturnValueOnce(0).mockReturnValueOnce(1).mockReturnValue(120_001);

      await expect(sandboxWorkspaceService.waitForEngine(sandbox, controller.signal)).rejects.toThrow(
        "The sandbox's Docker engine did not start"
      );
      now.mockRestore();
    });

    it('should stop waiting when the deployment is aborted', async () => {
      const reason = new Error('destroyed');
      exec.mockImplementationOnce(async () => {
        controller.abort(reason);
        throw refused;
      });

      await expect(sandboxWorkspaceService.waitForEngine(sandbox, controller.signal)).rejects.toBe(reason);
    });

    it('should not repeat a check that could not be made at all', async () => {
      exec.mockRejectedValueOnce(new Error('spawn docker ENOENT'));

      await expect(sandboxWorkspaceService.waitForEngine(sandbox, controller.signal)).rejects.toThrow('ENOENT');
    });
  });

  it('should remove the previous containers, volumes, networks and files, and keep the images', async () => {
    await sandboxWorkspaceService.removePrevious(sandbox, controller.signal);

    const [[, , script, , directory]] = commands();
    expect(directory).toBe('/workspace/repo');
    expect(script.indexOf('rm -rf "$1"')).toBeGreaterThan(script.indexOf('docker rm --force --volumes'));
    expect(script).toContain('docker rm --force --volumes');
    expect(script).toContain('docker volume rm --force');
    expect(script).toContain('docker network prune --force');
    expect(script).not.toMatch(/image|system|builder/);
  });

  describe('withCredential', () => {
    const key = { kind: RepositoryCredentialKind.SshKey, value: 'key-text\n' };
    const token = { kind: RepositoryCredentialKind.Token, value: 'example-token-value' };

    it('should do the work alone for a public repository', async () => {
      await expect(
        sandboxWorkspaceService.withCredential(sandbox, null, controller.signal, async () => 'done')
      ).resolves.toBe('done');
      expect(exec).not.toHaveBeenCalled();
    });

    it.each([
      ['key', key, '/run/sandbox/repository-key'],
      ['token', token, '/run/sandbox/repository-token'],
    ])('should write the %s over standard input, and remove it after the work', async (_name, credential, file) => {
      const result = await sandboxWorkspaceService.withCredential(sandbox, credential, controller.signal, async () => {
        expect(exec).toHaveBeenCalledTimes(1);
        return 'done';
      });

      expect(result).toBe('done');
      expect(commands()).toEqual([
        ['sh', '-c', 'umask 077 && cat > "$1"', 'write', file],
        ['rm', '-f', file],
      ]);
      expect(exec.mock.calls[0][2].input).toBe(credential.value);
      expect(JSON.stringify(commands())).not.toContain(credential.value.trim());
    });

    it('should remove it after a failure', async () => {
      const failure = new Error('status 3');

      await expect(
        sandboxWorkspaceService.withCredential(sandbox, key, controller.signal, async () => {
          throw failure;
        })
      ).rejects.toBe(failure);
      expect(commands().at(-1)).toEqual(['rm', '-f', '/run/sandbox/repository-key']);
    });

    it('should remove it although the deployment was aborted', async () => {
      await expect(
        sandboxWorkspaceService.withCredential(sandbox, key, controller.signal, async () => {
          controller.abort(new Error('too long'));
          controller.signal.throwIfAborted();
        })
      ).rejects.toThrow('too long');
      expect(commands().at(-1)).toEqual(['rm', '-f', '/run/sandbox/repository-key']);
      expect(exec.mock.calls.at(-1)?.[2].signal).toBeUndefined();
    });

    it('should fail the deployment when it cannot be removed', async () => {
      exec.mockResolvedValueOnce('').mockRejectedValueOnce(new Error('container is paused'));

      await expect(
        sandboxWorkspaceService.withCredential(sandbox, key, controller.signal, async () => 'done')
      ).rejects.toThrow('container is paused');
    });

    it('should report the first failure when removing it fails too', async () => {
      exec.mockResolvedValueOnce('').mockRejectedValueOnce(new Error('container is not running'));

      await expect(
        sandboxWorkspaceService.withCredential(sandbox, key, controller.signal, async () => {
          throw new Error('status 137');
        })
      ).rejects.toThrow('status 137');
      expect(logger.warn).toHaveBeenCalledTimes(1);
    });
  });

  describe('checkOut', () => {
    it('should fetch only the branch and return its commit', async () => {
      const onOutput = jest.fn();
      exec.mockImplementation(async (_name, command) => (command.includes('rev-parse') ? `${COMMIT}\n` : ''));

      await expect(sandboxWorkspaceService.checkOut(sandbox, controller.signal, onOutput)).resolves.toBe(COMMIT);

      expect(commands()).toEqual([
        ['git', 'init', '--quiet', '/workspace/repo'],
        ['git', '-C', '/workspace/repo', 'remote', 'add', 'origin', 'https://git.example.com/team/shop.git'],
        [
          ...['git', '-C', '/workspace/repo', 'fetch', '--depth=1', 'origin'],
          '+refs/heads/main:refs/remotes/origin/main',
        ],
        ['git', '-C', '/workspace/repo', 'checkout', '--quiet', '-B', 'main', 'refs/remotes/origin/main'],
        ['git', '-C', '/workspace/repo', 'rev-parse', 'HEAD'],
      ]);
      expect(exec.mock.calls.map(([, , { onOutput: given }]) => given === onOutput)).toEqual([
        ...[true, true, true, true, false],
      ]);
    });

    it('should pass a branch with shell characters as one argument', async () => {
      await sandboxWorkspaceService.checkOut(buildSandbox({ branch: HOSTILE }), controller.signal, jest.fn());

      expect(commands()[2].at(-1)).toBe(`+refs/heads/${HOSTILE}:refs/remotes/origin/${HOSTILE}`);
      expect(commands()[3].slice(-2)).toEqual([HOSTILE, `refs/remotes/origin/${HOSTILE}`]);
      expect(commands().every(([program]) => program === 'git')).toBe(true);
    });

    it.each([
      [RepositoryCredentialKind.SshKey, '/run/sandbox/repository-key'],
      [RepositoryCredentialKind.Token, '/run/sandbox/repository-token'],
    ])('should tell git where the %s is', async (kind, file) => {
      settings.repository_credential = kind;

      await sandboxWorkspaceService.checkOut(sandbox, controller.signal, jest.fn());

      expect(JSON.stringify(exec.mock.calls[2][2].env)).toContain(file);
    });
  });

  describe('runRecipe', () => {
    it('should run it in the checkout, with both outputs in order and no limit of its own', async () => {
      const onOutput = jest.fn();

      await sandboxWorkspaceService.runRecipe(sandbox, COMMIT, controller.signal, onOutput);

      expect(exec).toHaveBeenCalledWith(
        NAME,
        ['bash', '-c', 'exec "$@" 2>&1', 'recipe', '/recipe/deploy.sh'],
        expect.objectContaining({ workdir: '/workspace/repo', timeoutMs: null, onOutput, signal: controller.signal })
      );
    });

    it('should give it the variables of the contract', async () => {
      await sandboxWorkspaceService.runRecipe(sandbox, COMMIT, controller.signal, jest.fn());

      expect(exec.mock.calls[0][2].env).toEqual({
        SANDBOX_ID,
        SANDBOX_SLUG: 'abcd1234',
        SANDBOX_HOST: 'sbx-abcd1234.sandboxes.example.com',
        SANDBOX_URL: 'https://sbx-abcd1234.sandboxes.example.com',
        SANDBOX_BRANCH: 'main',
        SANDBOX_COMMIT: COMMIT,
        SANDBOX_DIR: '/workspace/repo',
        SANDBOX_HTTP_PORT: '80',
        SANDBOX_NOTES_FILE: '/workspace/notes.txt',
      });
    });

    it.each([
      [RepositoryCredentialKind.SshKey, { SANDBOX_GIT_KEY_FILE: '/run/sandbox/repository-key' }],
      [RepositoryCredentialKind.Token, { SANDBOX_GIT_TOKEN_FILE: '/run/sandbox/repository-token' }],
    ])('should tell it where the %s is', async (kind, variable) => {
      settings.repository_credential = kind;

      await sandboxWorkspaceService.runRecipe(sandbox, COMMIT, controller.signal, jest.fn());

      expect(exec.mock.calls[0][2].env).toMatchObject(variable);
    });

    it('should tell it where the data sets are', async () => {
      const withData = buildSandbox({ data_sets: ['large-shop'] });

      await sandboxWorkspaceService.runRecipe(withData, COMMIT, controller.signal, jest.fn());

      expect(exec.mock.calls[0][2].env).toMatchObject({ SANDBOX_DATA_DIR: '/data-sets' });
    });

    it('should report the status it ended with', async () => {
      exec.mockRejectedValueOnce(new CommandFailedError('The recipe', 3, 'long output'));

      await expect(sandboxWorkspaceService.runRecipe(sandbox, COMMIT, controller.signal, jest.fn())).rejects.toThrow(
        'The recipe ended with status 3'
      );
    });

    it('should pass any other failure on', async () => {
      const reason = new Error('too long');
      exec.mockRejectedValueOnce(reason);

      await expect(sandboxWorkspaceService.runRecipe(sandbox, COMMIT, controller.signal, jest.fn())).rejects.toBe(
        reason
      );
    });
  });

  describe('waitForWebPort', () => {
    it("should ask the sandbox's own address, under its public name", async () => {
      await sandboxWorkspaceService.waitForWebPort(sandbox, controller.signal);

      const [command] = commands();
      expect(command.at(-1)).toBe(`http://${NAME}:80/`);
      expect(command).toContain('Host: sbx-abcd1234.sandboxes.example.com');
    });

    it('should fail when nothing answers', async () => {
      const now = jest.spyOn(Date, 'now').mockReturnValueOnce(0).mockReturnValue(300_001);

      await expect(sandboxWorkspaceService.waitForWebPort(sandbox, controller.signal)).rejects.toThrow(
        'The sandbox does not answer on port 80'
      );
      now.mockRestore();
    });
  });

  it('should read a limited part of the notes', async () => {
    exec.mockResolvedValueOnce('Sign in as demo');

    await expect(sandboxWorkspaceService.readNotes(sandbox, controller.signal)).resolves.toBe('Sign in as demo');
    expect(commands()[0].slice(-2)).toEqual(['/workspace/notes.txt', '8192']);
  });
});
