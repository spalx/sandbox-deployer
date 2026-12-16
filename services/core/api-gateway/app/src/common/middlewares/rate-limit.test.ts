import express from 'express';
import { createServer, Server } from 'http';
import { AddressInfo } from 'net';

import { RATE_LIMITS } from '@/common/constants/rate-limit.constants';
import { codeByAccountRateLimit, createRateLimit } from './rate-limit';

describe('Rate limits', () => {
  let server: Server;
  let url: string;

  beforeAll(async () => {
    const app = express();
    app.set('trust proxy', 1);
    app.use(express.json());
    app.post('/account', codeByAccountRateLimit, (_req, res) => void res.end());
    app.post('/address', createRateLimit({ windowMs: 60_000, limit: 1 }), (_req, res) => void res.end());
    server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });

  function send(path: string, address: string, body: object = {}): Promise<Response> {
    return fetch(url + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': address },
      body: JSON.stringify(body),
    });
  }

  it('should count an account however its address is written and wherever it is asked from', async () => {
    for (let attempt = 0; attempt < RATE_LIMITS.codeByAccount.limit; attempt += 1) {
      expect((await send('/account', `192.0.2.${attempt}`, { identity: 'ada@example.com' })).status).toBe(200);
    }

    const refused = await send('/account', '192.0.2.99', { identity: ' ADA@example.com ' });

    expect(refused.status).toBe(429);
    expect(await refused.json()).toEqual({ message: 'Too many attempts. Try again later.' });
    expect(Number(refused.headers.get('retry-after'))).toBeGreaterThan(0);
    expect((await send('/account', '192.0.2.99', { identity: 'other@example.com' })).status).toBe(200);
    expect((await send('/account', '192.0.2.99', { identity: 5 })).status).toBe(200);
  });

  it('should count one IPv6 network as one address', async () => {
    expect((await send('/address', '2001:db8:1:1::1')).status).toBe(200);
    expect((await send('/address', '2001:db8:1:1::2')).status).toBe(429);
    expect((await send('/address', '2001:db8:2:1::1')).status).toBe(200);
  });
});
