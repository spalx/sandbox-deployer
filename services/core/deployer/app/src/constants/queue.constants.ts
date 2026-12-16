export const QUEUE_DEPLOYMENT = 'SandboxDeployment';
export const QUEUE_MAINTENANCE = 'SandboxMaintenance';

export enum DeploymentJobName {
  Deploy = 'Deploy',
}

export enum MaintenanceJobName {
  Remove = 'Remove',
  Reconcile = 'Reconcile',
}

export const REMOVE_ATTEMPTS = 3;
export const REMOVE_RETRY_DELAY_MS = 5_000;
export const RECONCILE_SCHEDULER_ID = 'reconcile-sandboxes';
export const RECONCILE_INTERVAL_MS = 15_000;
export const MAINTENANCE_CONCURRENCY = 3;
