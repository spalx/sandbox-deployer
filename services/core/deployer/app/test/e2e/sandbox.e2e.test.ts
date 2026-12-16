import { readdirSync, renameSync, rmSync } from 'fs';
import { join } from 'path';
import { setTimeout as sleep } from 'timers/promises';
import { GenericContainer, StartedTestContainer } from 'testcontainers';
import { CorrelatedMessage, transportService } from '@spalx/transport-pkg';

import { gitEnvironment } from '@/common/git-environment';
import sandboxConfig from '@/config/sandbox.config';
import { DATA_SETS_DIR } from '@/constants/container-path.constants';
import { UNPRIVILEGED_RUNTIME } from '@/constants/docker.constants';
import { SandboxStatus } from '@/constants/sandbox.constants';
import { RepositoryCredentialKind } from '@/constants/repository.constants';
import {
  SANDBOX_DATA_SETS_DIR,
  SANDBOX_KEY_FILE,
  SANDBOX_KNOWN_HOSTS_FILE,
  SANDBOX_SECRETS_DIR,
  SANDBOX_TOKEN_FILE,
} from '@/constants/sandbox-path.constants';
import { SandboxDTO } from '@/dto/sandbox.dto';
import SandboxEntity from '@/entities/sandbox.entity';
import sandboxRepository from '@/repositories/sandbox.repository';
import deploymentQueue from '@/queues/queues/deployment.queue';
import maintenanceQueue from '@/queues/queues/maintenance.queue';
import capacityService from '@/services/capacity/capacity.service';
import deploymentService from '@/services/deployment/deployment.service';
import recoveryService from '@/services/recovery/recovery.service';
import startupCheckService from '@/services/recovery/startup-check.service';
import sandboxRemovalService from '@/services/sandbox/sandbox-removal.service';
import sandboxWorkspaceService from '@/services/sandbox/sandbox-workspace.service';
import sandboxService from '@/services/sandbox/sandbox.service';
import { docker, remainsOf, waitUntil } from './docker';
import { prepareWorkDir, startGitServer } from './git-server';
import { GIT_SERVER_NAME, PROXY_LABEL, WORK_DIR } from './work-dir';

const OWNER = { id: 'user-1', name: 'Example User' };
const MINUTE_MS = 60_000;

jest.setTimeout(15 * MINUTE_MS);

describe('a sandbox on a real Docker engine', () => {
  let gitServer: StartedTestContainer;
  let proxy: StartedTestContainer;
  let key: string;
  let job: Promise<void>;
  let removal: Promise<void>;
  let events: CorrelatedMessage[];
  const created: SandboxDTO[] = [];

  function startProxy(): Promise<StartedTestContainer> {
    return new GenericContainer('alpine:3.24')
      .withCommand(['sleep', 'infinity'])
      .withLabels({ [PROXY_LABEL]: 'reverse-proxy' })
      .start();
  }

  async function create(branch?: string): Promise<SandboxDTO> {
    const sandbox = await sandboxService.create({ owner: OWNER, branch, is_public: false, data_sets: [] });
    created.push(sandbox);
    // The server joins the sandbox's network as soon as it exists, long before the branch is fetched.
    await waitUntil(() => docker('network', 'ls', '--quiet', '--filter', `name=${nameOf(sandbox)}`) !== '', MINUTE_MS);
    docker('network', 'connect', '--alias', GIT_SERVER_NAME, nameOf(sandbox), gitServer.getId());
    return sandbox;
  }

  function nameOf(sandbox: SandboxDTO): string {
    return `sbx-${sandbox.slug}`;
  }

  async function read(sandbox: SandboxDTO): Promise<SandboxDTO> {
    return await sandboxService.get({ id: sandbox.id, viewer_id: OWNER.id });
  }

  async function logOf(sandbox: SandboxDTO): Promise<string> {
    const { parts } = await sandboxService.getLog({ id: sandbox.id, viewer_id: OWNER.id });
    return parts.map((part) => part.text).join('');
  }

  async function destroy(sandbox: SandboxDTO): Promise<void> {
    await sandboxService.destroy({ id: sandbox.id, viewer_id: OWNER.id });
    await removal;
  }

  // As the reverse proxy does: by name, over the sandbox's network.
  async function open(sandbox: SandboxDTO, path = '/'): Promise<string> {
    const { output } = await proxy.exec(['wget', '-q', '-O', '-', `http://${nameOf(sandbox)}:80${path}`]);
    return output.trim();
  }

  function statusesOf(sandbox: SandboxDTO): SandboxStatus[] {
    return events
      .filter(({ action }) => action === 'deployer.didChangeSandbox')
      .map(({ data }) => (data as { sandbox: SandboxDTO }).sandbox)
      .filter(({ id }) => id === sandbox.id)
      .map(({ status }) => status);
  }

  beforeAll(async () => {
    key = prepareWorkDir();
    [gitServer, proxy] = await Promise.all([startGitServer(), startProxy()]);
  });

  beforeEach(() => {
    events = [];
    jest.spyOn(transportService, 'broadcast').mockImplementation(async (message) => {
      events.push(message);
    });
    jest.spyOn(deploymentQueue, 'deploy').mockImplementation(async (id) => {
      job = deploymentService.run(id);
    });
    jest.spyOn(maintenanceQueue, 'remove').mockImplementation(async (id) => {
      removal = sandboxRemovalService.remove(id);
    });
  });

  afterAll(async () => {
    for (const sandbox of created) {
      const name = nameOf(sandbox);
      for (const id of [gitServer?.getId(), proxy?.getId()]) {
        try {
          docker('network', 'disconnect', '--force', name, id);
        } catch {
          // Already gone with the sandbox.
        }
      }
      for (const args of [
        ['rm', '--force', '--volumes', name],
        ['network', 'rm', name],
        ['volume', 'rm', '--force', name],
      ]) {
        try {
          docker(...args);
        } catch {
          // Already gone with the sandbox.
        }
      }
    }
    await Promise.all([gitServer?.stop(), proxy?.stop()]);
    rmSync(WORK_DIR, { recursive: true, force: true });
  });

  it('is created, switched, broken, recovered and destroyed', async () => {
    // Creates on the default branch
    await startupCheckService.run();
    const sandbox = await create();
    expect(sandbox).toMatchObject({ branch: 'main', status: 'queued' });
    await expect(capacityService.getCapacity()).resolves.toMatchObject({ used: 1, free: 0 });
    await job;

    const running = await read(sandbox);
    expect([running.status, running.status_reason, await logOf(sandbox)]).toEqual([
      'running',
      null,
      expect.stringContaining('The sandbox is running.'),
    ]);
    expect(running.notes).toBe(`Branch main at commit ${running.commit}`);
    expect(statusesOf(sandbox)).toEqual(['queued', 'deploying', 'deploying', 'running']);
    await expect(open(sandbox)).resolves.toBe('the main branch');

    // Limits and isolation
    const [container] = JSON.parse(docker('inspect', nameOf(sandbox)));
    expect(container.HostConfig).toMatchObject({ Memory: 1024 ** 3, MemorySwap: 1024 ** 3, NanoCpus: 2e9 });
    expect(container.HostConfig.PortBindings).toEqual({});
    expect(container.HostConfig.Runtime).toBe(sandboxConfig.container_runtime);
    expect(container.HostConfig.Privileged).toBe(sandboxConfig.container_runtime !== UNPRIVILEGED_RUNTIME);
    const [network] = JSON.parse(docker('network', 'inspect', nameOf(sandbox)));
    expect(network.Options['com.docker.network.bridge.name']).toBe(nameOf(sandbox));
    expect(network.EnableIPv6).toBe(false);

    // The key is masked in the log and gone from the sandbox
    const keyLines = key.split('\n').filter((line) => line && !line.startsWith('-----'));
    const log = await logOf(sandbox);
    expect(log).toContain('[secret]');
    keyLines.forEach((line) => expect(log).not.toContain(line));
    expect(docker('exec', nameOf(sandbox), 'ls', SANDBOX_SECRETS_DIR)).not.toContain('repository-key');
    expect(docker('exec', nameOf(sandbox), 'stat', '-f', '-c', '%T', SANDBOX_SECRETS_DIR)).toBe('tmpfs');
    keyLines.forEach((line) =>
      expect(() => docker('exec', nameOf(sandbox), 'grep', '-rqF', line, '/workspace', '/root', '/tmp')).toThrow()
    );

    // A token is passed the same way, read by git inside the sandbox, and gone after a success and a failure
    const { signal } = new AbortController();
    const token = { kind: RepositoryCredentialKind.Token, value: 'example-token-value' };
    const askGit = (): string => {
      expect(docker('exec', nameOf(sandbox), 'stat', '-c', '%a', SANDBOX_TOKEN_FILE)).toBe('600');
      const files = { credentialFile: SANDBOX_TOKEN_FILE, knownHostsFile: SANDBOX_KNOWN_HOSTS_FILE };
      const environment = gitEnvironment('https://git.example.com/team/shop.git', token.kind, files);
      const variables = Object.entries(environment).flatMap(([name, value]) => ['--env', `${name}=${value}`]);
      const script = 'printf "protocol=https\\nhost=git.example.com\\n\\n" | git credential fill';
      return docker('exec', ...variables, nameOf(sandbox), 'sh', '-c', script);
    };
    const entity = await sandboxRepository.findById(sandbox.id);
    await expect(
      sandboxWorkspaceService.withCredential(entity as SandboxEntity, token, signal, async () => askGit())
    ).resolves.toContain('password=example-token-value');
    expect(() => docker('exec', nameOf(sandbox), 'test', '-e', SANDBOX_TOKEN_FILE)).toThrow();
    await expect(
      sandboxWorkspaceService.withCredential(entity as SandboxEntity, token, signal, async () => {
        throw new Error('failed');
      })
    ).rejects.toThrow('failed');
    expect(() => docker('exec', nameOf(sandbox), 'test', '-e', SANDBOX_TOKEN_FILE)).toThrow();

    // Switches the branch, at the same address and with clean data
    docker('exec', nameOf(sandbox), 'docker', 'restart', 'repo-web-1');
    await waitUntil(() => {
      try {
        return docker('exec', nameOf(sandbox), 'curl', '-sf', 'http://127.0.0.1/starts') === 'started\nstarted';
      } catch {
        return false;
      }
    }, MINUTE_MS);
    await sandboxService.deploy({ id: sandbox.id, viewer_id: OWNER.id, branch: 'feature/next' });
    await job;
    await expect(read(sandbox)).resolves.toMatchObject({ status: 'running', branch: 'feature/next' });
    await expect(open(sandbox)).resolves.toBe('the next branch');
    await expect(open(sandbox, '/starts')).resolves.toBe('started');
    await expect(open(sandbox, '/settings.html')).resolves.toBe('the next branch');
    expect(await logOf(sandbox)).not.toContain('Pulling fs layer');
    expect(() => docker('exec', nameOf(sandbox), 'test', '-e', SANDBOX_DATA_SETS_DIR)).toThrow();

    // Starts on two of the data sets, which its recipe reads and nothing in it can change
    await sandboxService.deploy({ id: sandbox.id, viewer_id: OWNER.id, data_sets: ['demo', 'reviews'] });
    await job;
    await expect(read(sandbox)).resolves.toMatchObject({
      status: 'running',
      branch: 'feature/next',
      data_sets: ['demo', 'reviews'],
    });
    await expect(open(sandbox, '/settings.html')).resolves.toBe('the demo data\nthe reviews');
    expect(() => docker('exec', nameOf(sandbox), 'rm', `${SANDBOX_DATA_SETS_DIR}/demo/page.html`)).toThrow(
      'Read-only file system'
    );
    expect(readdirSync(join(DATA_SETS_DIR, 'demo')).sort()).toEqual(['about.json', 'page.html']);

    // Goes on running when a redeployment is refused because its data set was removed
    renameSync(join(DATA_SETS_DIR, 'demo'), join(WORK_DIR, 'removed'));
    await expect(sandboxService.deploy({ id: sandbox.id, viewer_id: OWNER.id })).rejects.toMatchObject({ code: 400 });
    await expect(open(sandbox, '/settings.html')).resolves.toBe('the demo data\nthe reviews');
    await sandboxService.deploy({ id: sandbox.id, viewer_id: OWNER.id, data_sets: [] });
    await job;
    await expect(read(sandbox)).resolves.toMatchObject({ status: 'running', data_sets: [] });
    await expect(open(sandbox, '/settings.html')).resolves.toBe('the next branch');

    // Reconnects a recreated proxy
    await proxy.stop();
    proxy = await startProxy();
    await recoveryService.reconcile();
    await expect(open(sandbox)).resolves.toBe('the next branch');

    // A failing recipe
    await sandboxService.deploy({ id: sandbox.id, viewer_id: OWNER.id, branch: 'broken' });
    await job;
    await expect(read(sandbox)).resolves.toMatchObject({
      status: 'failed',
      status_reason: 'The recipe ended with status 3',
    });
    expect(await logOf(sandbox)).toContain('standard error before the end\nFailed: The recipe ended with status 3');
    expect(docker('inspect', '--format', '{{.State.Running}}', nameOf(sandbox))).toBe('false');
    docker('start', nameOf(sandbox));
    expect(() => docker('exec', nameOf(sandbox), 'test', '-e', SANDBOX_KEY_FILE)).toThrow();

    // Destroyed
    await destroy(sandbox);
    expect(remainsOf(sandbox.id, nameOf(sandbox))).toEqual([]);
    await expect(read(sandbox)).rejects.toThrow('The sandbox does not exist');
    await expect(capacityService.getCapacity()).resolves.toMatchObject({ used: 0, free: 1 });
    expect(events.map(({ action }) => action).slice(-2)).toEqual([
      'deployer.didRemoveSandbox',
      'deployer.didChangeCapacity',
    ]);
  });

  it('leaves nothing when it is destroyed during its deployment', async () => {
    const sandbox = await create('slow');
    await waitUntil(
      () =>
        statusesOf(sandbox).includes(SandboxStatus.Failed) ||
        events.some(({ data }) => 'text' in data && String(data.text).includes('hanging')),
      5 * MINUTE_MS
    );
    await expect(read(sandbox)).resolves.toMatchObject({ status: 'deploying', status_reason: null });

    await destroy(sandbox);
    await job;
    await sleep(1_000);

    expect(remainsOf(sandbox.id, nameOf(sandbox))).toEqual([]);
    expect(statusesOf(sandbox).at(-1)).toBe('destroying');
  });
});
