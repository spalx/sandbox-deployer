import { createServer, Server } from 'http';
import { AddressInfo } from 'net';

import redis from '@/common/redis';
import { createHttpApp } from '@/http-app';
import sandboxAccessService from '@/services/sandbox/sandbox-access.service';
import activeUserService from '@/services/user/active-user.service';
import { socketService } from '@/services/socket/socket.service';
import { ADMIN_ID, buildSandbox, OTHER_ID, OWNER_ID } from './factories';
import { accessTokenFor } from './iam-keys';

export const DASHBOARD = 'https://sandboxes.example.com';

let gatewayCount = 0;

// The gateway's real HTTP app and sockets on a free port, called the way the reverse proxy calls them.
export class Gateway {
  url = '';
  private server: Server | null = null;
  // Each gateway is called from an address of its own, so one test's attempts don't count against another's.
  private readonly address = `203.0.113.${(gatewayCount += 1)}`;

  async start(): Promise<void> {
    if (redis.status === 'wait' || redis.status === 'end') {
      await redis.connect();
    }
    await redis.flushall();
    [OWNER_ID, OTHER_ID, ADMIN_ID].forEach((id) => activeUserService.forget(id));
    sandboxAccessService.forget(buildSandbox());

    const server = createServer(createHttpApp());
    socketService.initialize(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    this.server = server;
    this.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  }

  async stop(): Promise<void> {
    this.server?.closeAllConnections();
    await socketService.shutdown();
  }

  async call(
    method: string,
    path: string,
    { userId, body, headers = {} }: { userId?: string; body?: unknown; headers?: Record<string, string> } = {}
  ): Promise<Response> {
    return fetch(this.url + path, {
      method,
      redirect: 'manual',
      headers: {
        'X-Forwarded-For': this.address,
        ...(userId ? { Authorization: `Bearer ${await accessTokenFor(userId)}` } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }
}

export function cookieOf(response: Response): string {
  return response.headers.getSetCookie()[0]?.split(';')[0] ?? '';
}

export async function bodyOf<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}
