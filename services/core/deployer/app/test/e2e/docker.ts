import { execFileSync } from 'child_process';
import { setTimeout as sleep } from 'timers/promises';

export function docker(...args: string[]): string {
  return execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

export async function waitUntil(condition: () => boolean, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!condition()) {
    if (Date.now() > deadline) {
      throw new Error('The condition was not met in time');
    }
    await sleep(200);
  }
}

// Every container, volume and network that carries the sandbox's label or name.
export function remainsOf(sandboxId: string, name: string): string[] {
  const label = `label=sandbox-deployer.sandbox=${sandboxId}`;
  return [
    docker('ps', '--all', '--quiet', '--filter', label),
    docker('volume', 'ls', '--quiet', '--filter', label),
    docker('network', 'ls', '--quiet', '--filter', label),
    docker('ps', '--all', '--quiet', '--filter', `name=${name}`),
    docker('volume', 'ls', '--quiet', '--filter', `name=${name}`),
    docker('network', 'ls', '--quiet', '--filter', `name=${name}`),
  ].filter(Boolean);
}
