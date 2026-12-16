import { io, type Socket } from 'socket.io-client';
import { watch, type App } from 'vue';

import { useAuthStore } from '@/stores/auth';
import { useCapacityStore } from '@/stores/capacity';
import { useConnectionStore } from '@/stores/connection';
import { useSandboxesStore } from '@/stores/sandboxes';
import type { ICapacity } from '@/types/capacity';
import type { ILogEvent, ISandbox } from '@/types/sandbox';

interface ServerEvents {
  'sandbox.changed': (sandbox: ISandbox) => void;
  'sandbox.removed': (removed: { id: string }) => void;
  'capacity.changed': (capacity: ICapacity) => void;
  'sandbox.log': (part: ILogEvent) => void;
}

const MIN_DELAY_MS = 1000;
const MAX_DELAY_MS = 30_000;
const STABLE_CONNECTION_MS = 60_000;

const socket: Socket<ServerEvents> = io(import.meta.env.VITE_BACKEND_URL, {
  transports: ['websocket'],
  reconnectionDelay: MIN_DELAY_MS,
  reconnectionDelayMax: MAX_DELAY_MS,
  autoConnect: false,
  // Each attempt, reconnections included, sends the current token.
  auth: (send) => send({ token: useAuthStore().token }),
});

let delay = MIN_DELAY_MS;
let connectedAt = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

// The gateway ends a connection whose token expired, and the client does not reconnect by itself after that.
function reconnectWithFreshToken(): void {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    const outcome = await useAuthStore().refresh();
    if (outcome === 'refreshed') socket.connect();
    if (outcome === 'unreachable') reconnectWithFreshToken();
  }, delay);
  delay = Math.min(delay * 2, MAX_DELAY_MS);
}

function handleConnect(): void {
  connectedAt = Date.now();
  useConnectionStore().connected = true;
  // Nothing sent while the page was disconnected arrives later.
  void useSandboxesStore().fetch();
  void useCapacityStore().fetch();
}

function handleDisconnect(reason: Socket.DisconnectReason): void {
  useConnectionStore().connected = false;
  if (Date.now() - connectedAt > STABLE_CONNECTION_MS) delay = MIN_DELAY_MS;
  if (reason === 'io server disconnect') reconnectWithFreshToken();
}

function followSession(isSignedIn: boolean): void {
  if (isSignedIn) {
    socket.connect();
    return;
  }
  clearTimeout(timer);
  delay = MIN_DELAY_MS;
  socket.disconnect();
  useSandboxesStore().$reset();
  useCapacityStore().$reset();
}

export default {
  install(app: App): void {
    app.provide('socket', socket);

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', () => {
      if (!socket.active) reconnectWithFreshToken();
    });
    socket.on('sandbox.changed', (sandbox) => useSandboxesStore().applyChange(sandbox));
    socket.on('sandbox.removed', ({ id }) => useSandboxesStore().applyRemoval(id));
    socket.on('capacity.changed', (capacity) => useCapacityStore().apply(capacity));

    const authStore = useAuthStore();
    watch(() => authStore.isSignedIn, followSession, { immediate: true });
  },
};

export { socket };
