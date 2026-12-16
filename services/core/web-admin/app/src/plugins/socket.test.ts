import { createPinia, setActivePinia, type Pinia } from 'pinia';
import { createApp, nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { answerWith, sent } from '@/test-support/api';
import { aCapacity, aSandbox } from '@/test-support/sandbox';
import { useAuthStore } from '@/stores/auth';
import { useCapacityStore } from '@/stores/capacity';
import { useConnectionStore } from '@/stores/connection';
import { useSandboxesStore } from '@/stores/sandboxes';

type Handler = (...args: unknown[]) => void;

const fake = vi.hoisted(() => {
  const handlers = new Map<string, Handler>();
  const socket = {
    active: false,
    on: vi.fn((event: string, handler: Handler) => handlers.set(event, handler)),
    connect: vi.fn(),
    disconnect: vi.fn(),
  };
  return { handlers, socket, io: vi.fn<(url: string, options: object) => typeof socket>(() => socket) };
});
vi.mock('socket.io-client', () => ({ io: fake.io }));

const { default: plugin } = await import('./socket');
const options = fake.io.mock.calls[0][1] as {
  autoConnect: boolean;
  auth: (send: (data: object) => void) => void;
};

const user = { id: 'user-1', name: 'Dana', email: 'dana@example.test', is_admin: false };
const emit = (event: string, ...args: unknown[]) => fake.handlers.get(event)?.(...args);
const refreshes = () => sent.filter(({ url }) => url === '/auth/refresh').length;
let pinia: Pinia;

async function signIn() {
  useAuthStore().$patch({ token: 't1', user });
  await nextTick();
}

beforeEach(() => {
  vi.useFakeTimers();
  pinia = createPinia();
  setActivePinia(pinia);
  fake.handlers.clear();
  const app = createApp({});
  app.use(pinia);
  app.use(plugin);
  vi.clearAllMocks();
  answerWith(({ url }) => {
    if (url === '/auth/refresh') return { data: { access_token: 't2' } };
    if (url === '/capacity') return { data: aCapacity() };
    return { data: { results: [aSandbox()] } };
  });
});

afterEach(async () => {
  useAuthStore().$patch({ token: null, user: null });
  await nextTick();
  vi.useRealTimers();
});

describe('socket', () => {
  it('connects while signed in, with the current token, and forgets the data after', async () => {
    expect(options.autoConnect).toBe(false);
    await signIn();
    expect(fake.socket.connect).toHaveBeenCalledTimes(1);

    const send = vi.fn();
    options.auth(send);
    expect(send).toHaveBeenCalledWith({ token: 't1' });

    useSandboxesStore().applyChange(aSandbox());
    useCapacityStore().apply(aCapacity());
    useAuthStore().$patch({ token: null, user: null });
    await nextTick();

    expect(fake.socket.disconnect).toHaveBeenCalled();
    expect(useSandboxesStore().own).toEqual([]);
    expect(useCapacityStore().capacity).toBeNull();
  });

  it('loads everything on each connection, the first and those after an interruption', async () => {
    await signIn();

    emit('connect');
    await vi.runAllTimersAsync();
    expect(useConnectionStore().connected).toBe(true);
    expect(useSandboxesStore().own).toHaveLength(1);
    expect(useCapacityStore().capacity?.total).toBe(3);

    emit('disconnect', 'transport close');
    expect(useConnectionStore().connected).toBe(false);
    emit('connect');
    await vi.runAllTimersAsync();
    expect(sent.filter(({ url }) => url === '/sandboxes')).toHaveLength(2);
    expect(refreshes()).toBe(0);
  });

  it('applies live updates', () => {
    emit('sandbox.changed', aSandbox());
    expect(useSandboxesStore().own).toHaveLength(1);

    emit('sandbox.removed', { id: 'sandbox-1' });
    expect(useSandboxesStore().own).toHaveLength(0);

    emit('capacity.changed', aCapacity({ total: 7 }));
    expect(useCapacityStore().capacity?.total).toBe(7);
  });

  it('reconnects with a new token after the server ended the connection, waiting longer each time', async () => {
    await signIn();
    emit('connect');
    fake.socket.connect.mockClear();

    emit('disconnect', 'io server disconnect');
    await vi.advanceTimersByTimeAsync(1000);
    expect(fake.socket.connect).toHaveBeenCalledTimes(1);

    emit('disconnect', 'io server disconnect');
    await vi.advanceTimersByTimeAsync(1000);
    expect(fake.socket.connect).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(fake.socket.connect).toHaveBeenCalledTimes(2);

    emit('connect');
    await vi.advanceTimersByTimeAsync(61_000);
    emit('disconnect', 'io server disconnect');
    await vi.advanceTimersByTimeAsync(1000);
    expect(fake.socket.connect).toHaveBeenCalledTimes(3);
  });

  it('refreshes after a refused handshake, and leaves a network fault to the client', async () => {
    await signIn();

    fake.socket.active = true;
    emit('connect_error', new Error('websocket error'));
    await vi.advanceTimersByTimeAsync(5000);
    expect(refreshes()).toBe(0);

    fake.socket.active = false;
    emit('connect_error', new Error('Unauthorized'));
    await vi.advanceTimersByTimeAsync(1000);
    expect(refreshes()).toBe(1);
  });

  it('tries again while the server cannot refresh, and stops once the session is over', async () => {
    await signIn();
    fake.socket.connect.mockClear();
    answerWith(() => ({ status: 503 }));

    emit('disconnect', 'io server disconnect');
    await vi.advanceTimersByTimeAsync(3000);
    expect(refreshes()).toBe(2);

    answerWith(() => ({ status: 401 }));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(refreshes()).toBe(1);
    expect(fake.socket.connect).not.toHaveBeenCalled();
    expect(useAuthStore().isSignedIn).toBe(false);
  });
});
