import CommandFailedError from '@/errors/command-failed.error';
import commandRunner from '@/services/command/command-runner.service';
import dockerEngine from './docker-engine.service';

jest.mock('@/services/command/command-runner.service', () => ({ __esModule: true, default: { run: jest.fn() } }));

const run = jest.mocked(commandRunner.run);
const NAME = 'sbx-abcd1234';

function args(call = 0): string[] {
  expect(run.mock.calls[call][0]).toBe('docker');
  return [...run.mock.calls[call][1]];
}

function failWith(message: string): void {
  run.mockRejectedValueOnce(new CommandFailedError('Docker', 1, `Error response from daemon: ${message}`));
}

// The value that follows an option, so a test does not depend on the order of the others.
function valuesOf(option: string): string[] {
  const all = args();
  return all.flatMap((arg, index) => (arg === option ? [all[index + 1]] : []));
}

describe('DockerEngineService', () => {
  beforeEach(() => {
    run.mockReset().mockResolvedValue('');
  });

  it('should read the CPUs, memory and runtimes of the server', async () => {
    run.mockResolvedValueOnce('{"NCPU":8,"MemTotal":16000,"Runtimes":{"runc":{},"sysbox-runc":{}}}');

    await expect(dockerEngine.getInfo()).resolves.toEqual({
      cpus: 8,
      memory_bytes: 16_000,
      runtimes: ['runc', 'sysbox-runc'],
    });
  });

  describe('getImageLabel', () => {
    it('should give the label, or an empty one', async () => {
      run.mockResolvedValueOnce('{"hash":"abc"}').mockResolvedValueOnce('null');

      await expect(dockerEngine.getImageLabel('sandbox:test', 'hash')).resolves.toBe('abc');
      await expect(dockerEngine.getImageLabel('sandbox:test', 'hash')).resolves.toBe('');
    });

    it('should give null for an image the server does not have', async () => {
      failWith('No such image: sandbox:test');

      await expect(dockerEngine.getImageLabel('sandbox:test', 'hash')).resolves.toBeNull();
    });

    it('should pass any other failure on', async () => {
      failWith('permission denied');

      await expect(dockerEngine.getImageLabel('sandbox:test', 'hash')).rejects.toThrow('permission denied');
    });
  });

  it('should build an image with its label', async () => {
    await dockerEngine.buildImage('/app/sandbox-image', 'sandbox:test', 'hash=abc', 1_000);

    expect(args()).toEqual(['build', '--quiet', '--tag', 'sandbox:test', '--label', 'hash=abc', '/app/sandbox-image']);
    expect(run.mock.calls[0][2].timeoutMs).toBe(1_000);
  });

  describe('createNetwork', () => {
    it('should name the network interface after the sandbox and leave IPv6 off', async () => {
      await dockerEngine.createNetwork(NAME, 'sandbox-1');

      expect(valuesOf('--opt')).toEqual([`com.docker.network.bridge.name=${NAME}`]);
      expect(valuesOf('--driver')).toEqual(['bridge']);
      expect(valuesOf('--label')).toEqual(['sandbox-deployer.sandbox=sandbox-1']);
      expect(args()).toContain('--ipv6=false');
      expect(args().at(-1)).toBe(NAME);
    });

    it('should keep a network that exists', async () => {
      failWith(`network with name ${NAME} already exists`);

      await expect(dockerEngine.createNetwork(NAME, 'sandbox-1')).resolves.toBeUndefined();
    });

    it('should pass any other failure on', async () => {
      failWith('all predefined address pools have been fully subnetted');

      await expect(dockerEngine.createNetwork(NAME, 'sandbox-1')).rejects.toThrow('fully subnetted');
    });
  });

  it('should create a labelled volume', async () => {
    await dockerEngine.createVolume(NAME, 'sandbox-1');

    expect(args()).toEqual(['volume', 'create', '--label', 'sandbox-deployer.sandbox=sandbox-1', NAME]);
  });

  describe('createContainer', () => {
    const container = {
      name: NAME,
      sandboxId: 'sandbox-1',
      image: 'sandbox:test',
      runtime: 'sysbox-runc',
      privileged: false,
      cpus: 1.5,
      memoryMb: 4_096,
      recipeDir: '/srv/recipe',
      dataSets: [],
    };

    it('should limit it, label it, and put it on its own network and volume', async () => {
      await dockerEngine.createContainer(container);

      expect(valuesOf('--name')).toEqual([NAME]);
      expect(valuesOf('--label')).toEqual(['sandbox-deployer.sandbox=sandbox-1']);
      expect(valuesOf('--runtime')).toEqual(['sysbox-runc']);
      expect(valuesOf('--network')).toEqual([NAME]);
      expect(valuesOf('--cpus')).toEqual(['1.5']);
      expect(valuesOf('--memory')).toEqual(['4096m']);
      expect(valuesOf('--memory-swap')).toEqual(['4096m']);
      expect(valuesOf('--mount')).toEqual([
        `type=volume,source=${NAME},target=/var/lib/docker`,
        'type=bind,source=/srv/recipe,target=/recipe,readonly',
        'type=tmpfs,target=/run/sandbox,tmpfs-size=1048576,tmpfs-mode=0700',
      ]);
      expect(args().at(-1)).toBe('sandbox:test');
    });

    it('should mount its data sets read-only', async () => {
      await dockerEngine.createContainer({
        ...container,
        dataSets: [
          { name: 'large-shop', directory: '/srv/data-sets/large-shop' },
          { name: 'reviews', directory: '/srv/data-sets/reviews' },
        ],
      });

      expect(valuesOf('--mount')).toEqual(
        expect.arrayContaining([
          'type=bind,source=/srv/data-sets/large-shop,target=/data-sets/large-shop,readonly',
          'type=bind,source=/srv/data-sets/reviews,target=/data-sets/reviews,readonly',
        ])
      );
    });

    it('should publish no port and take no privileges', async () => {
      await dockerEngine.createContainer(container);

      expect(args()).not.toContain('--publish');
      expect(args()).not.toContain('--privileged');
    });

    it('should be privileged when that is asked for', async () => {
      await dockerEngine.createContainer({ ...container, runtime: 'runc', privileged: true });

      expect(args()).toContain('--privileged');
    });
  });

  it('should start and stop a container', async () => {
    await dockerEngine.startContainer(NAME);
    await dockerEngine.stopContainer(NAME);

    expect(args(0)).toEqual(['start', NAME]);
    expect(args(1)).toEqual(['stop', '-t', '10', NAME]);
  });

  it('should send a container a signal', async () => {
    await dockerEngine.signalContainer('proxy', 'HUP');

    expect(args()).toEqual(['kill', '--signal', 'HUP', 'proxy']);
  });

  it.each([
    ['removeContainer', () => dockerEngine.removeContainer(NAME), ['rm', '--force', '--volumes', NAME]],
    ['removeNetwork', () => dockerEngine.removeNetwork(NAME), ['network', 'rm', NAME]],
    ['removeVolume', () => dockerEngine.removeVolume(NAME), ['volume', 'rm', NAME]],
  ])('%s should succeed when there is nothing to remove', async (_name, remove, expected) => {
    failWith(`No such thing: ${NAME}`);

    await expect(remove()).resolves.toBeUndefined();
    expect(args()).toEqual(expected);
  });

  it('should find running containers by label', async () => {
    run.mockResolvedValueOnce('aaa\nbbb\n');

    await expect(dockerEngine.findContainers('role=proxy')).resolves.toEqual(['aaa', 'bbb']);
    expect(valuesOf('--filter')).toEqual(['label=role=proxy']);
  });

  it("should list a container's networks and a network's containers", async () => {
    run.mockResolvedValueOnce('{"edge":{},"sbx-abcd1234":{}}').mockResolvedValueOnce('{"aaa":{}}');

    await expect(dockerEngine.getContainerNetworks('proxy')).resolves.toEqual(['edge', NAME]);
    await expect(dockerEngine.getNetworkContainers(NAME)).resolves.toEqual(['aaa']);
  });

  it('should list no containers for an empty or missing network', async () => {
    run.mockResolvedValueOnce('null');
    await expect(dockerEngine.getNetworkContainers(NAME)).resolves.toEqual([]);

    failWith(`network ${NAME} not found`);
    await expect(dockerEngine.getNetworkContainers(NAME)).resolves.toEqual([]);
  });

  it('should connect and disconnect a container, also when that is already so', async () => {
    failWith('endpoint with name proxy already exists in network');
    await expect(dockerEngine.connectNetwork(NAME, 'proxy')).resolves.toBeUndefined();

    failWith('container proxy is not connected to network');
    await expect(dockerEngine.disconnectNetwork(NAME, 'proxy')).resolves.toBeUndefined();

    expect(args(0)).toEqual(['network', 'connect', NAME, 'proxy']);
    expect(args(1)).toEqual(['network', 'disconnect', '--force', NAME, 'proxy']);
  });

  describe('exec', () => {
    it('should run a command with its directory, variables and input', async () => {
      const { signal } = new AbortController();

      await dockerEngine.exec(NAME, ['cat'], {
        label: 'Reading',
        input: 'text',
        workdir: '/workspace',
        env: { A: '1', B: '2' },
        signal,
      });

      expect(args()).toEqual([
        ...['exec', '--interactive', '--workdir', '/workspace', '--env', 'A=1', '--env', 'B=2'],
        ...[NAME, 'cat'],
      ]);
      expect(run.mock.calls[0][2]).toMatchObject({ label: 'Reading', input: 'text', signal, timeoutMs: 120_000 });
    });

    it('should set no time limit of its own when told so', async () => {
      await dockerEngine.exec(NAME, ['bash'], { label: 'The recipe', timeoutMs: null });

      expect(args()).toEqual(['exec', NAME, 'bash']);
      expect(run.mock.calls[0][2].timeoutMs).toBeUndefined();
    });
  });
});
