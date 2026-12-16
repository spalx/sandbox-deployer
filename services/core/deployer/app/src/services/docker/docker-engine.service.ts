import { errorMessage } from '@/common/error-message';
import { COMMAND_TIMEOUT_MS } from '@/constants/command.constants';
import {
  BRIDGE_NAME_OPTION,
  EXISTING_RESOURCE,
  MISSING_RESOURCE,
  SANDBOX_LABEL,
  SANDBOX_PIDS_LIMIT,
  STOP_TIMEOUT_SECONDS,
} from '@/constants/docker.constants';
import {
  SANDBOX_DATA_SETS_DIR,
  SANDBOX_DOCKER_DIR,
  SANDBOX_RECIPE_DIR,
  SANDBOX_SECRETS_DIR,
} from '@/constants/sandbox-path.constants';
import { CommandOptions } from '@/interfaces/command.interface';
import { DockerServerInfo, ExecOptions, SandboxContainer } from '@/interfaces/docker.interface';
import commandRunner from '@/services/command/command-runner.service';

// The engine of the server, through its command-line client.
class DockerEngineService {
  async getInfo(): Promise<DockerServerInfo> {
    const output = await this.docker(['info', '--format', '{{json .}}'], { label: 'Reading the Docker engine' });
    const info = JSON.parse(output) as { NCPU: number; MemTotal: number; Runtimes: Record<string, unknown> };
    return { cpus: info.NCPU, memory_bytes: info.MemTotal, runtimes: Object.keys(info.Runtimes) };
  }

  // null when the server does not have the image, and '' when the image does not have the label.
  async getImageLabel(image: string, label: string): Promise<string | null> {
    try {
      const output = await this.docker(['image', 'inspect', '--format', '{{json .Config.Labels}}', image], {
        label: 'Inspecting the sandbox image',
      });
      const labels = JSON.parse(output) as Record<string, string> | null;
      return labels?.[label] ?? '';
    } catch (error) {
      if (MISSING_RESOURCE.test(errorMessage(error))) {
        return null;
      }
      throw error;
    }
  }

  async buildImage(directory: string, image: string, label: string, timeoutMs: number): Promise<void> {
    await this.docker(['build', '--quiet', '--tag', image, '--label', label, directory], {
      label: 'Building the sandbox image',
      timeoutMs,
    });
  }

  // The network's interface carries the sandbox's name, which the server's firewall rules match.
  async createNetwork(name: string, sandboxId: string, signal?: AbortSignal): Promise<void> {
    const args = ['network', 'create', '--driver', 'bridge', '--ipv6=false', '--opt', `${BRIDGE_NAME_OPTION}=${name}`];
    await this.unless(EXISTING_RESOURCE, [...args, '--label', `${SANDBOX_LABEL}=${sandboxId}`, name], {
      label: 'Creating the network',
      signal,
    });
  }

  async createVolume(name: string, sandboxId: string, signal?: AbortSignal): Promise<void> {
    await this.docker(['volume', 'create', '--label', `${SANDBOX_LABEL}=${sandboxId}`, name], {
      label: 'Creating the volume',
      signal,
    });
  }

  async createContainer(container: SandboxContainer, signal?: AbortSignal): Promise<void> {
    const memory = `${container.memoryMb}m`;
    const args = [
      ['create', '--name', container.name, '--hostname', container.name],
      ['--label', `${SANDBOX_LABEL}=${container.sandboxId}`],
      ['--runtime', container.runtime],
      container.privileged ? ['--privileged'] : [],
      ['--network', container.name],
      ['--restart', 'unless-stopped'],
      // The same limit for memory and for memory with swap leaves no swap.
      ['--cpus', String(container.cpus), '--memory', memory, '--memory-swap', memory],
      ['--pids-limit', String(SANDBOX_PIDS_LIMIT)],
      ['--log-driver', 'json-file', '--log-opt', 'max-size=10m', '--log-opt', 'max-file=3'],
      ['--mount', `type=volume,source=${container.name},target=${SANDBOX_DOCKER_DIR}`],
      ['--mount', `type=bind,source=${container.recipeDir},target=${SANDBOX_RECIPE_DIR},readonly`],
      container.dataSets.flatMap(({ name, directory }) => [
        '--mount',
        `type=bind,source=${directory},target=${SANDBOX_DATA_SETS_DIR}/${name},readonly`,
      ]),
      ['--mount', `type=tmpfs,target=${SANDBOX_SECRETS_DIR},tmpfs-size=1048576,tmpfs-mode=0700`],
      [container.image],
    ];
    await this.docker(args.flat(), { label: 'Creating the container', signal });
  }

  async startContainer(name: string, signal?: AbortSignal): Promise<void> {
    await this.docker(['start', name], { label: 'Starting the container', signal });
  }

  async stopContainer(name: string): Promise<void> {
    await this.unless(MISSING_RESOURCE, ['stop', '-t', String(STOP_TIMEOUT_SECONDS), name], {
      label: 'Stopping the container',
    });
  }

  async signalContainer(name: string, signal: string): Promise<void> {
    await this.docker(['kill', '--signal', signal, name], { label: 'Signalling the container' });
  }

  async removeContainer(name: string): Promise<void> {
    await this.unless(MISSING_RESOURCE, ['rm', '--force', '--volumes', name], { label: 'Removing the container' });
  }

  async removeNetwork(name: string): Promise<void> {
    await this.unless(MISSING_RESOURCE, ['network', 'rm', name], { label: 'Removing the network' });
  }

  async removeVolume(name: string): Promise<void> {
    await this.unless(MISSING_RESOURCE, ['volume', 'rm', name], { label: 'Removing the volume' });
  }

  async findContainers(label: string): Promise<string[]> {
    const output = await this.docker(['ps', '--quiet', '--no-trunc', '--filter', `label=${label}`], {
      label: 'Finding containers',
    });
    return output.split('\n').filter(Boolean);
  }

  async getContainerNetworks(container: string): Promise<string[]> {
    const output = await this.docker(['inspect', '--format', '{{json .NetworkSettings.Networks}}', container], {
      label: 'Inspecting a container',
    });
    return Object.keys(JSON.parse(output) as object);
  }

  // Empty when the network does not exist.
  async getNetworkContainers(network: string): Promise<string[]> {
    const output = await this.unless(
      MISSING_RESOURCE,
      ['network', 'inspect', '--format', '{{json .Containers}}', network],
      { label: 'Inspecting the network' }
    );
    return output ? Object.keys((JSON.parse(output) as object | null) ?? {}) : [];
  }

  async connectNetwork(network: string, container: string): Promise<void> {
    await this.unless(EXISTING_RESOURCE, ['network', 'connect', network, container], {
      label: 'Connecting to the network',
    });
  }

  async disconnectNetwork(network: string, container: string): Promise<void> {
    await this.unless(MISSING_RESOURCE, ['network', 'disconnect', '--force', network, container], {
      label: 'Disconnecting from the network',
    });
  }

  async exec(container: string, command: readonly string[], options: ExecOptions): Promise<string> {
    const { input, workdir, env = {}, timeoutMs = COMMAND_TIMEOUT_MS, ...rest } = options;
    const args = [
      ['exec'],
      input === undefined ? [] : ['--interactive'],
      workdir === undefined ? [] : ['--workdir', workdir],
      Object.entries(env).flatMap(([name, value]) => ['--env', `${name}=${value}`]),
      [container, ...command],
    ];
    return await commandRunner.run('docker', args.flat(), { ...rest, input, timeoutMs: timeoutMs ?? undefined });
  }

  // Answers '' instead of failing when the failure is the one that is expected.
  private async unless(expected: RegExp, args: string[], options: CommandOptions): Promise<string> {
    try {
      return await this.docker(args, options);
    } catch (error) {
      if (expected.test(errorMessage(error))) {
        return '';
      }
      throw error;
    }
  }

  private async docker(args: readonly string[], options: CommandOptions): Promise<string> {
    return await commandRunner.run('docker', args, { timeoutMs: COMMAND_TIMEOUT_MS, ...options });
  }
}

export default new DockerEngineService();
