import { flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter, type RouteRecordRaw } from 'vue-router';

import { useAuthStore } from '@/stores/auth';
import defaultRouter, { guard, leaveWhenSignedOut, routes } from './index';

const user = { id: 'user-1', name: 'Dana', email: 'dana@example.test', is_admin: false };
const page = { render: () => null };

function withoutPages(records: RouteRecordRaw[]): RouteRecordRaw[] {
  return records.map(
    (record) =>
      ({
        ...record,
        ...(record.component && { component: page }),
        ...(record.children && { children: withoutPages(record.children) }),
      }) as RouteRecordRaw
  );
}

function aRouter() {
  const router = createRouter({ history: createMemoryHistory(), routes: withoutPages(routes) });
  router.beforeEach(guard);
  return router;
}

async function visit(path: string) {
  const router = aRouter();
  await router.push(path);
  return router;
}

beforeEach(() => {
  setActivePinia(createPinia());
  useAuthStore().restored = true;
});

describe('guard', () => {
  it('sends a visitor to sign in, remembering the page', async () => {
    expect((await visit('/sandboxes/1')).currentRoute.value.fullPath).toBe('/sign-in?redirect=/sandboxes/1');
    expect((await visit('/')).currentRoute.value.fullPath).toBe('/sign-in');
  });

  it('lets a signed-in user in, and away from the sign-in page', async () => {
    useAuthStore().$patch({ token: 't', user });

    expect((await visit('/sandboxes/1')).currentRoute.value.name).toBe('sandbox');
    expect((await visit('/sign-in?redirect=/sandboxes/1')).currentRoute.value.name).toBe('sandbox');
    expect((await visit('/sign-in?redirect=//elsewhere.test')).currentRoute.value.name).toBe('dashboard');
    expect((await visit('/nowhere')).currentRoute.value.name).toBe('dashboard');
  });

  it('opens user management to administrators only', async () => {
    useAuthStore().$patch({ token: 't', user });
    expect((await visit('/users')).currentRoute.value.name).toBe('dashboard');

    useAuthStore().$patch({ user: { ...user, is_admin: true } });
    expect((await visit('/users')).currentRoute.value.name).toBe('users');
  });

  it('goes nowhere while the server cannot be reached', async () => {
    vi.spyOn(useAuthStore(), 'restore').mockResolvedValue();
    useAuthStore().unreachable = true;

    expect((await visit('/users')).currentRoute.value.matched).toEqual([]);
  });
});

describe('leaveWhenSignedOut', () => {
  it.each([
    [true, '/sign-in?redirect=/sandboxes/1'],
    [false, '/sign-in'],
  ])('when the session expired: %s', async (expired, path) => {
    const store = useAuthStore();
    store.$patch({ token: 't', user });
    const router = await visit('/sandboxes/1');
    leaveWhenSignedOut(router);

    store.$patch({ token: null, user: null, expired });
    await flushPromises();

    expect(router.currentRoute.value.fullPath).toBe(path);
  });

  it('stays on the sign-in page', async () => {
    const router = await visit('/sign-in');
    leaveWhenSignedOut(router);

    useAuthStore().$patch({ token: 't', user });
    await flushPromises();

    expect(router.currentRoute.value.name).toBe('sign-in');
  });
});

describe('the app router', () => {
  it('names the page and the app in the tab', async () => {
    await defaultRouter.push('/sign-in');

    expect(document.title).toBe('Sign in · Sandboxes');
  });
});
