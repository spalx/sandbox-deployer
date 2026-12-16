import { RepositoryCredentialKind, TOKEN_USERNAME } from '@/constants/repository.constants';
import { GitCredentialFiles } from '@/interfaces/repository.interface';

// Git reads the credential from its file only when it signs in, so its value is in no argument, variable or address.
// The token is offered to the repository's own host only.
export function gitEnvironment(
  repositoryUrl: string,
  kind: RepositoryCredentialKind | null,
  files: GitCredentialFiles
): Record<string, string> {
  const base = { GIT_TERMINAL_PROMPT: '0' };
  if (kind === RepositoryCredentialKind.SshKey) {
    return {
      ...base,
      GIT_SSH_COMMAND:
        `ssh -i '${files.credentialFile}' -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=accept-new ` +
        `-o UserKnownHostsFile='${files.knownHostsFile}'`,
    };
  }
  if (kind === RepositoryCredentialKind.Token) {
    return {
      ...base,
      GIT_CONFIG_COUNT: '1',
      GIT_CONFIG_KEY_0: `credential.${new URL(repositoryUrl).origin}.helper`,
      GIT_CONFIG_VALUE_0:
        `!f() { test "$1" = get && echo username=${TOKEN_USERNAME} && ` +
        `echo "password=$(cat '${files.credentialFile}')"; }; f`,
    };
  }
  return base;
}
