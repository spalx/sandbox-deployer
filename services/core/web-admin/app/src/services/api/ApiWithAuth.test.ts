import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';

import { answerWith, sent } from '@/test-support/api';
import { useAuthStore } from '@/stores/auth';
import ApiWithAuth from './ApiWithAuth';

const sentTo = (url: string) => sent.filter((request) => request.url === url);

function signIn(token: string | null = 'old') {
  const store = useAuthStore();
  store.token = token;
  store.user = { id: 'user-1', name: 'Dana', email: 'dana@example.test', is_admin: false };
  return store;
}

beforeEach(() => setActivePinia(createPinia()));

describe('ApiWithAuth', () => {
  it('sends the token, and none when signed out', async () => {
    signIn();
    answerWith(() => ({ data: 1 }));

    await ApiWithAuth.get('/capacity');
    useAuthStore().token = null;
    await ApiWithAuth.get('/capacity');

    expect(sent.map(({ authorization }) => authorization)).toEqual(['Bearer old', undefined]);
  });

  it('shares one refresh between refused requests, and repeats each once with the new token', async () => {
    signIn();
    answerWith(({ url, authorization }) => {
      if (url === '/auth/refresh') return { data: { access_token: 'new' } };
      return authorization === 'Bearer new' ? { data: url } : { status: 401 };
    });

    const answers = await Promise.all([ApiWithAuth.get('/sandboxes'), ApiWithAuth.get('/capacity')]);

    expect(answers.map(({ data }) => data)).toEqual(['/sandboxes', '/capacity']);
    expect(sentTo('/auth/refresh')).toHaveLength(1);
    expect(sentTo('/sandboxes')).toHaveLength(2);
  });

  it('holds a request made during a refresh until the new token is there', async () => {
    signIn();
    answerWith(({ url }) => (url === '/auth/refresh' ? { data: { access_token: 'new' } } : { data: 1 }));

    const refreshing = useAuthStore().refresh();
    await ApiWithAuth.get('/sandboxes');
    await refreshing;

    expect(sentTo('/sandboxes')).toMatchObject([{ authorization: 'Bearer new' }]);
  });

  it('repeats without a refresh when another request already got a new token', async () => {
    const store = signIn();
    answerWith(({ authorization }) => {
      if (authorization === 'Bearer new') return { data: 1 };
      store.token = 'new';
      return { status: 401 };
    });

    await ApiWithAuth.get('/sandboxes');

    expect(sentTo('/auth/refresh')).toHaveLength(0);
    expect(sentTo('/sandboxes')).toHaveLength(2);
  });

  it('ends the session when the refresh is refused', async () => {
    const store = signIn();
    answerWith(() => ({ status: 401 }));

    await expect(ApiWithAuth.get('/sandboxes')).rejects.toMatchObject({ response: { status: 401 } });

    expect(store.isSignedIn).toBe(false);
    expect(store.expired).toBe(true);
    expect(sentTo('/sandboxes')).toHaveLength(1);
  });

  it('gives up after one repeat, and passes other errors on', async () => {
    signIn();
    answerWith(({ url }) => (url === '/auth/refresh' ? { data: { access_token: 'new' } } : { status: 401 }));
    await expect(ApiWithAuth.get('/sandboxes')).rejects.toMatchObject({ response: { status: 401 } });
    expect(sentTo('/sandboxes')).toHaveLength(2);

    answerWith(() => ({ status: 500 }));
    await expect(ApiWithAuth.get('/sandboxes')).rejects.toMatchObject({ response: { status: 500 } });
    expect(sentTo('/auth/refresh')).toHaveLength(0);
  });
});
