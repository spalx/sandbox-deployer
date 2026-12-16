import type { ICapacity } from '../../src/types/capacity';
import type { IBranches, IDataSet, ISandbox } from '../../src/types/sandbox';
import type { IUser } from '../../src/types/user';

export const member: IUser = { id: 'user-1', name: 'Dana Levi', email: 'dana@example.test', is_admin: false };
export const admin: IUser = { id: 'user-2', name: 'Noam Adler', email: 'noam@example.test', is_admin: true };

export const branches: IBranches = {
  default_branch: 'main',
  branches: [
    { name: 'feature/invoice-export', commit: '5e0d1c2b3a4958677685940312233445566778aa' },
    { name: 'main', commit: 'a1b2c3d4e5f60718293a4b5c6d7e8f9001122334' },
    { name: 'release-2.4.0', commit: '99887766554433221100ffeeddccbbaa00112233' },
  ],
};

export const dataSets: IDataSet[] = [
  { name: 'large-shop', title: 'Large shop', description: 'A year of orders, with the names masked', requires: [] },
  { name: 'reviews', title: 'Reviews', description: 'What customers said', requires: ['large-shop'] },
  { name: 'small-shop', title: 'Small shop', description: 'One of each product', requires: [] },
];

export function minutesAgo(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

export function capacity(overrides: Partial<ICapacity> = {}): ICapacity {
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

export function sandbox(overrides: Partial<ISandbox> = {}): ISandbox {
  const id = overrides.id ?? 'sandbox-1';
  return {
    id,
    slug: 'k3v9x2ab',
    url: 'https://sbx-k3v9x2ab.sandboxes.test',
    owner: { id: member.id, name: member.name },
    branch: 'main',
    commit: branches.branches[1].commit,
    is_public: false,
    data_sets: [],
    status: 'running',
    status_reason: null,
    notes: null,
    created_at: minutesAgo(60),
    updated_at: minutesAgo(5),
    is_owner: true,
    ...overrides,
  };
}

export function othersSandbox(overrides: Partial<ISandbox> = {}): ISandbox {
  return sandbox({
    id: 'sandbox-9',
    slug: 'q7w1e5rt',
    url: 'https://sbx-q7w1e5rt.sandboxes.test',
    owner: { id: 'user-7', name: 'Tamar Cohen' },
    branch: 'feature/invoice-export',
    is_public: true,
    is_owner: false,
    ...overrides,
  });
}
