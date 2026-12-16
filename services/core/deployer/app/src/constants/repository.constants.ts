export enum RepositoryCredentialKind {
  SshKey = 'ssh_key',
  Token = 'token',
}

// Hosts that take an access token as the password accept any user name, this one included.
export const TOKEN_USERNAME = 'x-access-token';
