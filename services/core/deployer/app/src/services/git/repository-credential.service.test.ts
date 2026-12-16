import { readFile } from 'fs/promises';

import sandboxConfig from '@/config/sandbox.config';
import { RepositoryCredentialKind } from '@/constants/repository.constants';
import repositoryCredentialService from './repository-credential.service';

jest.mock('fs/promises', () => ({ readFile: jest.fn() }));
jest.mock('@/config/sandbox.config', () => ({ __esModule: true, default: { repository_credential: null } }));

const settings = sandboxConfig as { repository_credential: RepositoryCredentialKind | null };
const KEY = ['-----BEGIN OPENSSH PRIVATE KEY-----', 'first-line-of-key', 'last', '-----END OPENSSH PRIVATE KEY-----'];

describe('RepositoryCredentialService', () => {
  afterEach(() => {
    settings.repository_credential = null;
  });

  it('should read nothing for a public repository', async () => {
    await expect(repositoryCredentialService.read()).resolves.toBeNull();
    expect(readFile).not.toHaveBeenCalled();
  });

  it('should read a key and end it with a line ending', async () => {
    settings.repository_credential = RepositoryCredentialKind.SshKey;
    jest.mocked(readFile).mockResolvedValueOnce(KEY.join('\r\n'));

    await expect(repositoryCredentialService.read()).resolves.toEqual({
      kind: 'ssh_key',
      value: `${KEY.join('\n')}\n`,
    });
    expect(readFile).toHaveBeenCalledWith('/run/secrets/repository-key', 'utf8');
  });

  it('should read a token without the line ending of its file', async () => {
    settings.repository_credential = RepositoryCredentialKind.Token;
    jest.mocked(readFile).mockResolvedValueOnce('example-token-value\n');

    await expect(repositoryCredentialService.read()).resolves.toEqual({ kind: 'token', value: 'example-token-value' });
    expect(readFile).toHaveBeenCalledWith('/run/secrets/repository-token', 'utf8');
  });

  it.each([
    [RepositoryCredentialKind.SshKey, 'SANDBOX_REPO_KEY_FILE'],
    [RepositoryCredentialKind.Token, 'SANDBOX_REPO_TOKEN_FILE'],
  ])('should refuse an empty %s and name its setting', async (kind, setting) => {
    settings.repository_credential = kind;
    jest.mocked(readFile).mockResolvedValueOnce(' \n');

    await expect(repositoryCredentialService.read()).rejects.toThrow(`The file set in ${setting} is empty`);
  });

  it('should treat each line of a key as a secret, except its header, footer and short lines', () => {
    const credential = { kind: RepositoryCredentialKind.SshKey, value: KEY.join('\n') };

    expect(repositoryCredentialService.secretsOf(credential)).toEqual(['first-line-of-key']);
  });

  it('should treat a token as a secret, and know none without a credential', () => {
    const credential = { kind: RepositoryCredentialKind.Token, value: 'example-token-value' };

    expect(repositoryCredentialService.secretsOf(credential)).toEqual(['example-token-value']);
    expect(repositoryCredentialService.secretsOf(null)).toEqual([]);
  });
});
