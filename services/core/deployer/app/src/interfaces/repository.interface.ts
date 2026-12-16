import { RepositoryCredentialKind } from '@/constants/repository.constants';

export interface RepositoryCredential {
  kind: RepositoryCredentialKind;
  value: string;
}

export interface GitCredentialFiles {
  credentialFile: string;
  knownHostsFile: string;
}
