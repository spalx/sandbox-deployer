import { mkdtemp, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { BadRequestError, InternalServerError } from '@spalx/rest-pkg';
import { logger } from '@spalx/common-loggers-pkg';

import { errorMessage } from '@/common/error-message';
import { gitEnvironment } from '@/common/git-environment';
import sandboxConfig from '@/config/sandbox.config';
import { LIST_BRANCHES_TIMEOUT_MS } from '@/constants/command.constants';
import { BranchDTO, BranchesDTO } from '@/dto/branch.dto';
import commandRunner from '@/services/command/command-runner.service';
import repositoryCredentialService from '@/services/git/repository-credential.service';

const BRANCH_PREFIX = 'refs/heads/';

class GitService {
  async getBranches(): Promise<BranchesDTO> {
    let output: string;
    try {
      output = await this.listRemote();
    } catch (error) {
      logger.error('The repository could not be read', { error: errorMessage(error) });
      throw new InternalServerError('The repository could not be read');
    }

    const lines = output.split('\n').map((line) => line.split('\t'));
    const branches = lines
      .filter(([, ref]) => ref?.startsWith(BRANCH_PREFIX))
      .map(([commit, ref]): BranchDTO => ({ name: ref.slice(BRANCH_PREFIX.length), commit }));
    if (!branches.length) {
      throw new InternalServerError('The repository has no branches');
    }

    const head = lines.find(([target, ref]) => ref === 'HEAD' && target.startsWith(`ref: ${BRANCH_PREFIX}`));
    const defaultBranch = head?.[0].slice(`ref: ${BRANCH_PREFIX}`.length) ?? branches[0].name;
    return { default_branch: defaultBranch, branches };
  }

  // Without a name, the repository's default branch.
  async resolveBranch(name?: string): Promise<BranchDTO> {
    const { default_branch: defaultBranch, branches } = await this.getBranches();
    const wanted = name ?? defaultBranch;
    const branch = branches.find((candidate) => candidate.name === wanted);
    if (!branch) {
      throw new BadRequestError(`The repository has no branch named ${wanted}`);
    }
    return branch;
  }

  private async listRemote(): Promise<string> {
    const credential = await repositoryCredentialService.read();
    const directory = await mkdtemp(join(tmpdir(), 'repository-'));
    try {
      const files = { credentialFile: join(directory, 'credential'), knownHostsFile: join(directory, 'known-hosts') };
      if (credential) {
        // OpenSSH refuses a key other users can read, which a mounted file may be.
        await writeFile(files.credentialFile, credential.value, { mode: 0o600 });
      }
      return await commandRunner.run(
        'git',
        ['ls-remote', '--symref', '--', sandboxConfig.repository_url, 'HEAD', `${BRANCH_PREFIX}*`],
        {
          label: 'Listing the branches',
          env: gitEnvironment(sandboxConfig.repository_url, credential?.kind ?? null, files),
          timeoutMs: LIST_BRANCHES_TIMEOUT_MS,
        }
      );
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
}

export default new GitService();
