import { UserEntityDTO } from '@spalx/iam-pkg';

import { Capacity, Sandbox } from '@/interfaces/sandbox.interface';
import { User } from '@/interfaces/user.interface';

export const OWNER_ID = '11111111-1111-4111-8111-111111111111';
export const OTHER_ID = '22222222-2222-4222-8222-222222222222';
export const ADMIN_ID = '33333333-3333-4333-8333-333333333333';

export function buildUser(overrides: Partial<User> = {}): User {
  return { id: OWNER_ID, name: 'Olive Owner', email: 'owner@example.com', is_admin: false, ...overrides };
}

export function buildIamUser({ id, name, email, is_admin }: User): UserEntityDTO {
  const role = is_admin ? 'admin' : 'member';
  return { id, roles: [{ id: `role-${role}`, name: role, permissions: [] }], meta: { name, email } };
}

export function buildSandbox(overrides: Partial<Sandbox> = {}): Sandbox {
  return {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    slug: 'abcd1234',
    url: 'https://sbx-abcd1234.example.com',
    owner: { id: OWNER_ID, name: 'Olive Owner' },
    branch: 'main',
    commit: '0123abc',
    is_public: false,
    data_set: null,
    status: 'running',
    status_reason: null,
    notes: null,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

export function buildCapacity(overrides: Partial<Capacity> = {}): Capacity {
  return {
    total: 3,
    used: 1,
    free: 2,
    maximum: 3,
    limited_by: 'maximum',
    per_sandbox: { cpus: 2, memory_mb: 4096, disk_gb: 20 },
    ...overrides,
  };
}
