import type { ICapacity } from '@/types/capacity';

export interface ISpots {
  yours: number;
  others: number;
  free: number;
}

// The list of the user's own sandboxes and the capacity arrive apart, so one can briefly be ahead of the other.
export function splitSpots(capacity: ICapacity, ownSandboxes: number): ISpots {
  const yours = Math.min(ownSandboxes, capacity.used);
  return { yours, others: capacity.used - yours, free: Math.max(0, capacity.free) };
}

export function limitText({ limited_by, maximum, per_sandbox }: ICapacity): string {
  const gigabytes = Math.round(per_sandbox.memory_mb / 102.4) / 10;
  const reasons: Record<ICapacity['limited_by'], string> = {
    maximum: '',
    cpu: `CPU is what limits this server: each sandbox needs ${per_sandbox.cpus} cores.`,
    memory: `Memory is what limits this server: each sandbox needs ${gigabytes} GB.`,
    disk: `Disk space is what limits this server: each sandbox needs ${per_sandbox.disk_gb} GB.`,
  };
  const reason = reasons[limited_by];
  return reason && `${reason} The configured maximum is ${maximum} sandboxes.`;
}

export function fullReason(capacity: ICapacity, ownSandboxes: number): string {
  if (capacity.free > 0) return '';
  if (capacity.total === 0) return 'This server has no room for a sandbox.';
  return ownSandboxes
    ? 'Every spot is in use. Destroy a sandbox of yours to free one.'
    : 'Every spot is in use. One is free again when its owner destroys a sandbox.';
}
