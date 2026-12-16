import type { ISandbox, SandboxStatus } from '@/types/sandbox';

export function isInProgress(status: SandboxStatus): boolean {
  return status === 'queued' || status === 'deploying';
}

export function canRedeploy(sandbox: ISandbox): boolean {
  return sandbox.is_owner && (sandbox.status === 'running' || sandbox.status === 'failed');
}

export function canDestroy(sandbox: ISandbox): boolean {
  return sandbox.is_owner && sandbox.status !== 'destroying';
}

export function shortCommit(commit: string | null): string {
  return commit?.slice(0, 7) ?? '';
}
