import { execFileSync } from 'child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import { RepositoryCredentialKind } from '@/constants/repository.constants';
import { gitEnvironment } from './git-environment';

const URL = 'https://git.example.com/team/shop.git';
const TOKEN = 'example-token-value';
const FILES = { credentialFile: '/run/sandbox/credential', knownHostsFile: '/run/sandbox/known-hosts' };

describe('gitEnvironment', () => {
  it('should only turn off prompts for a public repository', () => {
    expect(gitEnvironment(URL, null, FILES)).toEqual({ GIT_TERMINAL_PROMPT: '0' });
  });

  it('should sign in with the key file alone', () => {
    const { GIT_SSH_COMMAND: command } = gitEnvironment(URL, RepositoryCredentialKind.SshKey, FILES);

    expect(command).toContain("-i '/run/sandbox/credential'");
    expect(command).toContain('-o IdentitiesOnly=yes');
    expect(command).toContain("-o UserKnownHostsFile='/run/sandbox/known-hosts'");
  });

  describe('with a token', () => {
    let directory: string;
    let environment: Record<string, string>;

    beforeAll(() => {
      directory = mkdtempSync(join(tmpdir(), 'git-environment-'));
      writeFileSync(join(directory, 'token'), TOKEN);
      environment = gitEnvironment(URL, RepositoryCredentialKind.Token, {
        credentialFile: join(directory, 'token'),
        knownHostsFile: join(directory, 'known-hosts'),
      });
    });

    afterAll(() => rmSync(directory, { recursive: true, force: true }));

    // Asks git itself, with no other configuration, for the credential it would use.
    function credentialFor(host: string): string {
      return execFileSync('git', ['credential', 'fill'], {
        input: `protocol=https\nhost=${host}\n\n`,
        encoding: 'utf8',
        env: {
          PATH: process.env.PATH,
          GIT_CONFIG_GLOBAL: '/dev/null',
          GIT_CONFIG_NOSYSTEM: '1',
          ...environment,
        },
        stdio: ['pipe', 'pipe', 'ignore'],
      });
    }

    it('should give git the token for the repository', () => {
      expect(credentialFor('git.example.com')).toContain(`username=x-access-token\npassword=${TOKEN}\n`);
    });

    it('should not give it to another host', () => {
      expect(() => credentialFor('other.example.com')).toThrow();
    });

    it('should hold the path of the token, never its value', () => {
      expect(JSON.stringify(environment)).not.toContain(TOKEN);
    });
  });
});
