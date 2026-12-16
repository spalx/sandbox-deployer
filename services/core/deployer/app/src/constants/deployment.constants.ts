export enum DeploymentStatus {
  Queued = 'queued',
  Running = 'running',
  Succeeded = 'succeeded',
  Failed = 'failed',
}

export const UNFINISHED_DEPLOYMENT_STATUSES: DeploymentStatus[] = [DeploymentStatus.Queued, DeploymentStatus.Running];

export const POLL_INTERVAL_MS = 1_000;
export const ENGINE_START_TIMEOUT_MS = 2 * 60_000;
export const WEB_PORT_TIMEOUT_MS = 5 * 60_000;
export const NOTES_MAX_BYTES = 8_192;
