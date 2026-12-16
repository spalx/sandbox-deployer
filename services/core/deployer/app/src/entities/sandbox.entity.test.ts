import { buildSandbox, COMMIT, SANDBOX_ID } from '../../test/factories/sandbox.factory';

describe('SandboxEntity', () => {
  it('should be output as the contract describes', () => {
    expect(buildSandbox({ notes: 'Sign in as demo', data_sets: ['large-shop'] }).output()).toEqual({
      id: SANDBOX_ID,
      slug: 'abcd1234',
      url: 'https://sbx-abcd1234.sandboxes.example.com',
      owner: { id: 'owner-1', name: 'Example Owner' },
      branch: 'main',
      commit: COMMIT,
      is_public: false,
      data_sets: ['large-shop'],
      status: 'running',
      status_reason: null,
      notes: 'Sign in as demo',
      created_at: '2026-01-02T03:04:05.000Z',
      updated_at: '2026-01-02T03:05:05.000Z',
    });
  });

  it('should be visible to its owner, and to others only when it is public', () => {
    expect(buildSandbox().isVisibleTo('owner-1')).toBe(true);
    expect(buildSandbox().isVisibleTo('other-1')).toBe(false);
    expect(buildSandbox({ is_public: true }).isVisibleTo('other-1')).toBe(true);
    expect(buildSandbox({ is_public: true }).isOwnedBy('other-1')).toBe(false);
  });
});
