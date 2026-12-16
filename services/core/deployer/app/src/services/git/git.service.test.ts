import { existsSync, readFileSync, statSync } from 'fs';

import { RepositoryCredentialKind } from '@/constants/repository.constants';
import CommandFailedError from '@/errors/command-failed.error';
import commandRunner from '@/services/command/command-runner.service';
import repositoryCredentialService from '@/services/git/repository-credential.service';
import gitService from './git.service';

jest.mock('@/services/command/command-runner.service', () => ({ __esModule: true, default: { run: jest.fn() } }));
jest.mock('@/services/git/repository-credential.service', () => ({ __esModule: true, default: { read: jest.fn() } }));

const run = jest.mocked(commandRunner.run);
const HOSTILE = 'fix/$(touch${IFS}x);`id`';
const LISTING = [
  'ref: refs/heads/main\tHEAD',
  '1111\tHEAD',
  '2222\trefs/heads/feature/login',
  `3333\trefs/heads/${HOSTILE}`,
  '1111\trefs/heads/main',
  '',
].join('\n');

describe('GitService', () => {
  beforeEach(() => {
    run.mockReset().mockResolvedValue(LISTING);
    jest.mocked(repositoryCredentialService.read).mockReset().mockResolvedValue(null);
  });

  describe('getBranches', () => {
    it('should list the branches and name the default one', async () => {
      await expect(gitService.getBranches()).resolves.toEqual({
        default_branch: 'main',
        branches: [
          { name: 'feature/login', commit: '2222' },
          { name: HOSTILE, commit: '3333' },
          { name: 'main', commit: '1111' },
        ],
      });
    });

    it('should ask git with arguments alone', async () => {
      await gitService.getBranches();

      expect(run).toHaveBeenCalledWith(
        'git',
        ['ls-remote', '--symref', '--', 'https://git.example.com/team/shop.git', 'HEAD', 'refs/heads/*'],
        expect.objectContaining({ env: { GIT_TERMINAL_PROMPT: '0' }, timeoutMs: 30_000 })
      );
    });

    it('should take the first branch when the repository names no default', async () => {
      run.mockResolvedValueOnce('2222\trefs/heads/develop\n');

      await expect(gitService.getBranches()).resolves.toMatchObject({ default_branch: 'develop' });
    });

    it('should refuse a repository without branches', async () => {
      run.mockResolvedValueOnce('');

      await expect(gitService.getBranches()).rejects.toThrow('The repository has no branches');
    });

    it('should report an unreachable repository without its details', async () => {
      run.mockRejectedValueOnce(new CommandFailedError('Listing', 128, 'Permission denied (publickey)'));

      await expect(gitService.getBranches()).rejects.toMatchObject({
        code: 500,
        message: 'The repository could not be read',
      });
    });

    it('should keep the credential in a private file only while git runs', async () => {
      jest
        .mocked(repositoryCredentialService.read)
        .mockResolvedValue({ kind: RepositoryCredentialKind.SshKey, value: 'key-text\n' });
      let file = '';
      run.mockImplementationOnce(async (_command, args, options) => {
        file = /-i '([^']+)'/.exec(options.env?.GIT_SSH_COMMAND ?? '')?.[1] ?? '';
        expect(readFileSync(file, 'utf8')).toBe('key-text\n');
        expect(statSync(file).mode & 0o777).toBe(0o600);
        expect(args.join(' ')).not.toContain('key-text');
        throw new Error('unreachable');
      });

      await expect(gitService.getBranches()).rejects.toThrow();

      expect(file).not.toBe('');
      expect(existsSync(file)).toBe(false);
    });
  });

  describe('resolveBranch', () => {
    it('should give the latest commit of the branch', async () => {
      await expect(gitService.resolveBranch('feature/login')).resolves.toEqual({
        name: 'feature/login',
        commit: '2222',
      });
    });

    it('should take the default branch when none is named', async () => {
      await expect(gitService.resolveBranch()).resolves.toEqual({ name: 'main', commit: '1111' });
    });

    it('should take a name with shell characters as it is', async () => {
      await expect(gitService.resolveBranch(HOSTILE)).resolves.toEqual({ name: HOSTILE, commit: '3333' });
    });

    it.each(['feature', 'refs/heads/main', 'main; id'])('should refuse the unknown branch %s', async (name) => {
      await expect(gitService.resolveBranch(name)).rejects.toMatchObject({
        code: 400,
        message: `The repository has no branch named ${name}`,
      });
    });
  });
});
