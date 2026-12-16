import { toUser } from './user-view';

const role = (name: string): { id: string; name: string; permissions: string[] } => ({
  id: name,
  name,
  permissions: [],
});

describe('toUser', () => {
  it('should read the name, the email and the role', () => {
    const entity = { id: '1', roles: [role('admin')], meta: { name: 'Ada', email: 'ada@example.com' } };

    expect(toUser(entity)).toEqual({ id: '1', name: 'Ada', email: 'ada@example.com', is_admin: true });
  });

  it('should name a user without a name by their email', () => {
    expect(toUser({ id: '1', roles: [role('member')], meta: { email: 'ada@example.com' } })).toMatchObject({
      name: 'ada@example.com',
      is_admin: false,
    });
    expect(toUser({ id: '1', roles: [], meta: {} })).toMatchObject({ name: '', email: '' });
  });
});
