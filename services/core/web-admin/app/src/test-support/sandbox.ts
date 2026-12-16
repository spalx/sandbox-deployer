import type { ICapacity } from '@/types/capacity';
import type { ISandbox } from '@/types/sandbox';

export function aSandbox(overrides: Partial<ISandbox> = {}): ISandbox {
  return {
    id: 'sandbox-1',
    slug: 'k3v9x2ab',
    url: 'https://sbx-k3v9x2ab.sandboxes.test',
    owner: { id: 'user-1', name: 'Dana Levi' },
    branch: 'main',
    commit: 'a1b2c3d4e5f6',
    is_public: false,
    data_set: null,
    status: 'running',
    status_reason: null,
    notes: null,
    created_at: '2030-01-01T10:00:00.000Z',
    updated_at: '2030-01-01T10:00:00.000Z',
    is_owner: true,
    ...overrides,
  };
}

export function aCapacity(overrides: Partial<ICapacity> = {}): ICapacity {
  return {
    total: 3,
    used: 1,
    free: 2,
    maximum: 3,
    limited_by: 'maximum',
    per_sandbox: { cpus: 4, memory_mb: 8192, disk_gb: 40 },
    ...overrides,
  };
}
