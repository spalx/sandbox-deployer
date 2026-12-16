import http from 'http';
import { AddressInfo } from 'net';
import { io, Socket } from 'socket.io-client';

import { verifyAccessToken } from '@/common/auth/access-token';
import { SocketEvent } from '@/common/constants/socket.constants';
import activeUserService from '@/services/user/active-user.service';
import { buildUser } from '../../../test/support/factories';
import { SocketService } from './socket.service';

jest.mock('@/common/auth/access-token');
jest.mock('@/services/user/active-user.service');

describe('SocketService', () => {
  let service: SocketService;
  let url: string;
  let sockets: Socket[];

  beforeEach(async () => {
    sockets = [];
    jest
      .mocked(verifyAccessToken)
      .mockImplementation(async (token) => ({ userId: token, expiresAt: Date.now() + 60_000 }));
    jest.mocked(activeUserService.find).mockResolvedValue(buildUser());
    service = new SocketService();
    const server = http.createServer();
    service.initialize(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterEach(async () => {
    sockets.forEach((socket) => socket.close());
    await service.shutdown();
  });

  // The token stands for the user's id.
  async function connect(token?: string): Promise<{ events: unknown[]; refusal?: string; socket: Socket }> {
    const socket = io(url, { transports: ['websocket'], reconnection: false, auth: token ? { token } : {} });
    sockets.push(socket);
    const events: unknown[] = [];
    socket.onAny((name, payload) => events.push([name, payload]));
    const refusal = await new Promise<string | undefined>((resolve) => {
      socket.on('connect', () => resolve(undefined));
      socket.on('connect_error', (error) => resolve(error.message));
    });
    return { events, refusal, socket };
  }

  const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 50));

  it('should reach every tab of a user, the others, or all', async () => {
    const [first, second, other] = [await connect('a'), await connect('a'), await connect('b')];

    service.sendToUser('a', SocketEvent.SandboxLog, { n: 1 });
    service.sendToOthers('a', SocketEvent.SandboxLog, { n: 2 });
    service.sendToAll(SocketEvent.SandboxLog, { n: 3 });
    await settle();

    const own = [
      ['sandbox.log', { n: 1 }],
      ['sandbox.log', { n: 3 }],
    ];
    expect(first.events).toEqual(own);
    expect(second.events).toEqual(own);
    expect(other.events).toEqual([
      ['sandbox.log', { n: 2 }],
      ['sandbox.log', { n: 3 }],
    ]);
  });

  it('should refuse a socket without a token or of a removed user', async () => {
    expect((await connect()).refusal).toBe('Unauthorized');

    jest.mocked(activeUserService.find).mockResolvedValue(null);
    expect((await connect('a')).refusal).toBe('Unauthorized');

    jest.mocked(verifyAccessToken).mockRejectedValue('not an Error');
    expect((await connect('a')).refusal).toBe('Unauthorized');
  });

  it('should end a connection with its token, and a removed user at once', async () => {
    jest.mocked(verifyAccessToken).mockResolvedValueOnce({ userId: 'a', expiresAt: Date.now() + 30 });
    const { socket: expiring } = await connect('a');
    const { socket: removed } = await connect('b');
    const { socket: staying } = await connect('c');

    service.disconnectUser('b');
    await settle();
    await settle();

    expect([expiring.connected, removed.connected, staying.connected]).toEqual([false, false, true]);
  });

  it('should send nothing before it is started', () => {
    const idle = new SocketService();

    expect(() => idle.sendToAll(SocketEvent.SandboxLog, {})).not.toThrow();
    expect(() => idle.disconnectUser('a')).not.toThrow();
  });
});
