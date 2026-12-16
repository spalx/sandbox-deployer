import { DeploymentStatus } from '@/constants/deployment.constants';
import { SandboxStatus } from '@/constants/sandbox.constants';
import DeploymentEntity from '@/entities/deployment.entity';
import SandboxEntity from '@/entities/sandbox.entity';

export const SANDBOX_ID = 'a3f1c2d4-5b6e-4f70-8a91-b2c3d4e5f601';
export const DEPLOYMENT_ID = 'b4e2d3c5-6c7f-4a81-9ba2-c3d4e5f60712';
export const COMMIT = '1f0c9a8b7d6e5f4a3b2c1d0e9f8a7b6c5d4e3f2a';

export function buildSandbox(changes: Partial<SandboxEntity> = {}): SandboxEntity {
  return Object.assign(new SandboxEntity(), {
    id: SANDBOX_ID,
    slug: 'abcd1234',
    owner_id: 'owner-1',
    owner_name: 'Example Owner',
    branch: 'main',
    commit: COMMIT,
    is_public: false,
    data_set: null,
    status: SandboxStatus.Running,
    status_reason: null,
    notes: null,
    created_at: new Date('2026-01-02T03:04:05.000Z'),
    updated_at: new Date('2026-01-02T03:05:05.000Z'),
    ...changes,
  });
}

export function buildDeployment(changes: Partial<DeploymentEntity> = {}): DeploymentEntity {
  return Object.assign(new DeploymentEntity(), {
    id: DEPLOYMENT_ID,
    sandbox_id: SANDBOX_ID,
    branch: 'main',
    commit: COMMIT,
    status: DeploymentStatus.Queued,
    status_reason: null,
    started_at: null,
    finished_at: null,
    created_at: new Date('2026-01-02T03:04:05.000Z'),
    ...changes,
  });
}
