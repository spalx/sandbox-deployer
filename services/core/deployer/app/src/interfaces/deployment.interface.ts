import DeploymentEntity from '@/entities/deployment.entity';
import SandboxEntity from '@/entities/sandbox.entity';

export interface QueuedDeployment {
  sandbox: SandboxEntity;
  deployment: DeploymentEntity;
}

export interface RunningDeployment {
  controller: AbortController;
  finished: Promise<void>;
  finish: () => void;
}

export interface DeployJobData {
  deployment_id: string;
}

export interface RemoveJobData {
  sandbox_id: string;
}

export interface DeploymentResult {
  commit: string;
  notes: string | null;
}
