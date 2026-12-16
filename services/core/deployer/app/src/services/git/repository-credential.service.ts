import { readFile } from 'fs/promises';

import sandboxConfig from '@/config/sandbox.config';
import { REPOSITORY_KEY_FILE, REPOSITORY_TOKEN_FILE } from '@/constants/container-path.constants';
import { SECRET_MIN_LENGTH } from '@/constants/log.constants';
import { RepositoryCredentialKind } from '@/constants/repository.constants';
import { RepositoryCredential } from '@/interfaces/repository.interface';

class RepositoryCredentialService {
  // Read on every use, so a replaced key or token needs no restart.
  async read(): Promise<RepositoryCredential | null> {
    const kind = sandboxConfig.repository_credential;
    if (kind === null) {
      return null;
    }

    const isKey = kind === RepositoryCredentialKind.SshKey;
    const value = (await readFile(isKey ? REPOSITORY_KEY_FILE : REPOSITORY_TOKEN_FILE, 'utf8')).trim();
    if (!value) {
      throw new Error(`The file set in ${isKey ? 'SANDBOX_REPO_KEY_FILE' : 'SANDBOX_REPO_TOKEN_FILE'} is empty`);
    }
    // OpenSSH refuses a key whose last line has no line ending.
    return { kind, value: isKey ? `${value.replaceAll('\r\n', '\n')}\n` : value };
  }

  // Output is masked line by line, so every line of a key is a secret of its own, except its public header and footer.
  secretsOf(credential: RepositoryCredential | null): string[] {
    return (credential?.value.split('\n') ?? [])
      .map((line) => line.trim())
      .filter((line) => line.length >= SECRET_MIN_LENGTH && !line.startsWith('-----'));
  }
}

export default new RepositoryCredentialService();
