import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';

import { answerWith, sent, type IAnswer } from '@/test-support/api';
import { useAuthStore } from './auth';

const user = { id: 'user-1', name: 'Dana', email: 'dana@example.test', is_admin: true };

function server(answers: Record<string, IAnswer>) {
  answerWith(({ url }) => answers[url]);
}

beforeEach(() => setActivePinia(createPinia()));

describe('restore', () => {
  it('signs in from the cookie, once', async () => {
    server({ '/auth/refresh': { data: { access_token: 't' } }, '/me': { data: user } });
    const store = useAuthStore();
    expect(store.isAdmin).toBe(false);

    await store.restore();
    await store.restore();

    expect(store).toMatchObject({ token: 't', user, isSignedIn: true, isAdmin: true, unreachable: false });
    expect(sent.map(({ url }) => url)).toEqual(['/auth/refresh', '/me']);
  });

  it('leaves a visitor without a session signed out, and not "expired"', async () => {
    server({ '/auth/refresh': { status: 401 } });
    const store = useAuthStore();

    await store.restore();

    expect(store).toMatchObject({ isSignedIn: false, expired: false, unreachable: false, restored: true });
  });

  it.each<Record<string, IAnswer>>([
    { '/auth/refresh': { status: 0 } },
    { '/auth/refresh': { status: 503 } },
    { '/auth/refresh': { status: 429 } },
    { '/auth/refresh': { data: { access_token: 't' } }, '/me': { status: 500 } },
  ])('says the server is unreachable instead of signing out: %o', async (answers) => {
    server(answers);
    const store = useAuthStore();

    await store.restore();

    expect(store).toMatchObject({ unreachable: true, restored: false });
  });
});

describe('signIn', () => {
  it('loads the user', async () => {
    server({ '/auth/token': { data: { access_token: 't' } }, '/me': { data: user } });
    const store = useAuthStore();

    const result = await store.signIn({ challenge_id: 'c', mfa_code: '1' });

    expect(result.success).toBe(true);
    expect(store.isSignedIn).toBe(true);
  });

  it('stays signed out after a wrong code, or when the user cannot be loaded', async () => {
    const store = useAuthStore();
    server({ '/auth/token': { status: 401 } });
    expect(await store.signIn({ challenge_id: 'c', mfa_code: '1' })).toMatchObject({ success: false, status: 401 });

    server({ '/auth/token': { data: { access_token: 't' } }, '/me': { status: 500 } });
    expect(await store.signIn({ challenge_id: 'c', mfa_code: '1' })).toMatchObject({ success: false, status: 500 });
    expect(store.token).toBeNull();
  });
});

describe('refresh', () => {
  it('keeps the session when the server has a fault', async () => {
    const store = useAuthStore();
    store.$patch({ token: 't', user });
    server({ '/auth/refresh': { status: 502 } });

    expect(await store.refresh()).toBe('unreachable');
    expect(store.isSignedIn).toBe(true);
  });
});

describe('signOut', () => {
  it.each([
    [204, false],
    [401, false],
    [500, true],
  ])('after a %i answer leaves signed in: %s', async (status, isSignedIn) => {
    const store = useAuthStore();
    store.$patch({ token: 't', user });
    server({ '/auth/token': { status } });

    await store.signOut();

    expect(store.isSignedIn).toBe(isSignedIn);
    expect(store.expired).toBe(false);
  });
});
