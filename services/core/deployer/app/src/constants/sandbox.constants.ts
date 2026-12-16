export enum SandboxStatus {
  Queued = 'queued',
  Deploying = 'deploying',
  Running = 'running',
  Failed = 'failed',
  Destroying = 'destroying',
}

export const DEPLOYABLE_STATUSES: SandboxStatus[] = [SandboxStatus.Running, SandboxStatus.Failed];

export const SLUG_LENGTH = 8;
export const SLUG_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
export const SANDBOX_NAME_PREFIX = 'sbx-';

// Held while the used spots are counted and a sandbox is inserted, so two requests cannot take the same spot.
export const SPOT_LOCK_KEY = 728_160_431;

export const INTERRUPTED_REASON = 'The deployer restarted during the deployment. Deploy it again.';
export const DESTROYED_REASON = 'The sandbox was destroyed.';
