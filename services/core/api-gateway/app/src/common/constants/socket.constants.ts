export enum SocketEvent {
  SandboxChanged = 'sandbox.changed',
  SandboxRemoved = 'sandbox.removed',
  CapacityChanged = 'capacity.changed',
  SandboxLog = 'sandbox.log',
}

export const SIGNED_IN_ROOM = 'signed-in';
export const USER_ROOM_PREFIX = 'user:';

// Dashboards send nothing after the handshake.
export const SOCKET_MAX_MESSAGE_BYTES = 10_000;

// setTimeout's longest delay
export const MAX_TIMER_MS = 2 ** 31 - 1;
