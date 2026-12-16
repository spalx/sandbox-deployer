import { vi } from 'vitest';

import './src/test-support/api';

// The app's socket is created when its module is imported.
vi.mock('socket.io-client', () => {
  const socket = { on: vi.fn(), off: vi.fn(), connect: vi.fn(), disconnect: vi.fn(), connected: false, active: false };
  return { io: vi.fn(() => socket) };
});
