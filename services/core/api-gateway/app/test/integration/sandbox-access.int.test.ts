import { CorrelatedMessage } from '@spalx/transport-pkg';

import redis from '@/common/redis';
import deployerService from '@/services/deployer/deployer.service';
import sandboxEventService from '@/services/sandbox/sandbox-event.service';
import { ADMIN_ID, buildSandbox, OTHER_ID, OWNER_ID } from '../support/factories';
import { accessTokenFor } from '../support/iam-keys';
import { FakeServices } from '../support/fake-services';
import { bodyOf, cookieOf, DASHBOARD, Gateway } from '../support/gateway';

const ENTER = '/internal/sandbox-access/enter';
const CHECK = '/internal/sandbox-access/check';
const ticketed = buildSandbox({ is_public: true });

let services: FakeServices;
let gateway: Gateway;

beforeEach(async () => {
  services = new FakeServices();
  services.install();
  services.sandboxes = [{ ...ticketed }];
  gateway = new Gateway();
  await gateway.start();
});

afterEach(async () => {
  jest.useRealTimers();
  await gateway.stop();
});

async function ticketFor(userId: string): Promise<string> {
  const response = await gateway.call('POST', `/api/v1/sandboxes/${ticketed.id}/tickets`, { userId });
  return new URL((await bodyOf<{ url: string }>(response)).url).searchParams.get('ticket') ?? '';
}

function enter(ticket: string, slug = ticketed.slug): Promise<Response> {
  return gateway.call('GET', `${ENTER}?ticket=${ticket}`, { headers: { 'X-Sandbox-Slug': slug } });
}

async function passFor(userId: string): Promise<string> {
  return cookieOf(await enter(await ticketFor(userId)));
}

async function check(cookie: string, slug = ticketed.slug): Promise<number> {
  return (await gateway.call('GET', CHECK, { headers: { Cookie: cookie, 'X-Sandbox-Slug': slug } })).status;
}

function announce(changes: Partial<typeof ticketed>): Promise<void> {
  const data = { sandbox: { ...ticketed, ...changes } };
  return sandboxEventService.onSandboxChanged(CorrelatedMessage.create('1', 'event', 'Kafka', data));
}

describe('Open a sandbox', () => {
  it('should give the owner an address that lets them in', async () => {
    const response = await gateway.call('POST', `/api/v1/sandboxes/${ticketed.id}/tickets`, { userId: OWNER_ID });
    const { url } = await bodyOf<{ url: string }>(response);
    const entered = await enter(new URL(url).searchParams.get('ticket') ?? '');

    expect(response.status).toBe(201);
    expect(url).toMatch(/^https:\/\/sbx-abcd1234\.example\.com\/__sandbox\/enter\?ticket=[\w-]{43}$/);
    expect(entered.status).toBe(302);
    expect(entered.headers.get('location')).toBe('/');
    expect(entered.headers.getSetCookie()).toEqual([
      expect.stringMatching(
        /^sandbox_pass=[^;]+; Max-Age=28800; Path=\/; Expires=[^;]+; HttpOnly; Secure; SameSite=Lax$/
      ),
    ]);
    expect(await check(cookieOf(entered))).toBe(204);
    expect(services.auditLog).toEqual([expect.objectContaining({ action: 'sandbox.open', target_id: ticketed.id })]);
    expect(JSON.stringify(services.auditLog)).not.toContain(new URL(url).searchParams.get('ticket'));
  });

  it('should leave out Secure for an address served over http', async () => {
    services.sandboxes[0].url = 'http://sbx-abcd1234.localhost:8080';

    const entered = await enter(await ticketFor(OWNER_ID));

    expect(entered.headers.getSetCookie()[0]).not.toContain('Secure');
  });

  it('should answer 409 when the sandbox is not running', async () => {
    services.sandboxes[0].status = 'deploying';

    const response = await gateway.call('POST', `/api/v1/sandboxes/${ticketed.id}/tickets`, { userId: OWNER_ID });

    expect(response.status).toBe(409);
  });
});

describe('Tickets', () => {
  function expectSentToDashboard(response: Response): void {
    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe(DASHBOARD);
    expect(response.headers.getSetCookie()).toEqual([]);
  }

  it('should work once', async () => {
    const ticket = await ticketFor(OWNER_ID);
    await enter(ticket);

    expectSentToDashboard(await enter(ticket));
  });

  it('should let only one of several requests at once use it', async () => {
    const ticket = await ticketFor(OWNER_ID);

    const entered = await Promise.all(Array.from({ length: 10 }, () => enter(ticket)));

    expect(entered.filter((response) => response.headers.getSetCookie().length > 0)).toHaveLength(1);
  });

  it('should live 30 seconds in Redis, and open nothing once expired', async () => {
    const ticket = await ticketFor(OWNER_ID);
    const [key] = await redis.keys('*');
    expect(await redis.ttl(key)).toBeGreaterThan(25);
    expect(await redis.ttl(key)).toBeLessThanOrEqual(30);
    expect(key).not.toContain(ticket);

    await redis.pexpire(key, 1);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expectSentToDashboard(await enter(ticket));
  });

  it('should set no cookie at the address of another sandbox, and be spent there', async () => {
    const ticket = await ticketFor(OWNER_ID);

    expectSentToDashboard(await enter(ticket, 'other123'));
    expectSentToDashboard(await enter(ticket));
  });

  it('should set no cookie without a slug from the proxy', async () => {
    expectSentToDashboard(await gateway.call('GET', `${ENTER}?ticket=${await ticketFor(OWNER_ID)}`));
  });

  it.each(['?ticket=unknown', '', '?ticket=a&ticket=b'])('should send %p to the dashboard', async (query) => {
    expectSentToDashboard(await gateway.call('GET', ENTER + query, { headers: { 'X-Sandbox-Slug': ticketed.slug } }));
  });
});

describe('Every request is checked', () => {
  it('should refuse a request without a pass', async () => {
    expect(await check('')).toBe(401);
    expect((await gateway.call('GET', CHECK)).status).toBe(401);
  });

  it('should refuse the pass of another sandbox', async () => {
    services.sandboxes.push(buildSandbox({ id: 'second', slug: 'other123', is_public: true }));
    const pass = await passFor(OWNER_ID);

    expect(await check(pass, 'other123')).toBe(401);
  });

  it('should refuse an altered pass, a dashboard token and a pass sent twice', async () => {
    const pass = await passFor(OWNER_ID);
    const [header, payload, signature] = pass.split('=')[1].split('.');
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString());
    const forged = Buffer.from(JSON.stringify({ ...claims, sub: OTHER_ID })).toString('base64url');

    expect(await check(`sandbox_pass=${header}.${forged}.${signature}`)).toBe(401);
    expect(await check(`sandbox_pass=${await accessTokenFor(OWNER_ID)}`)).toBe(401);
    expect(await check(`${pass}; ${pass}`)).toBe(401);
  });

  it('should refuse a pass after 8 hours', async () => {
    const pass = await passFor(OWNER_ID);
    jest.useFakeTimers({
      doNotFake: ['nextTick', 'setImmediate', 'setTimeout'],
      now: Date.now() + 8 * 3_600_000 + 1_000,
    });

    expect(await check(pass)).toBe(401);
  });

  it('should not serve as a token of the API', async () => {
    const pass = (await passFor(OWNER_ID)).split('=')[1];

    expect((await gateway.call('GET', '/api/v1/me', { headers: { Authorization: `Bearer ${pass}` } })).status).toBe(
      401
    );
  });

  it('should ask the deployer once for a page of requests', async () => {
    const pass = await passFor(OTHER_ID);

    const statuses = await Promise.all(Array.from({ length: 20 }, () => check(pass)));

    expect(new Set(statuses)).toEqual(new Set([204]));
    expect(deployerService.checkAccess).toHaveBeenCalledTimes(1);
  });

  it('should stop the passes of others at once when the owner makes it private', async () => {
    const [ownerPass, otherPass] = [await passFor(OWNER_ID), await passFor(OTHER_ID)];
    expect([await check(ownerPass), await check(otherPass)]).toEqual([204, 204]);

    await gateway.call('PUT', `/api/v1/sandboxes/${ticketed.id}`, { userId: OWNER_ID, body: { is_public: false } });

    expect([await check(ownerPass), await check(otherPass)]).toEqual([204, 401]);
  });

  it('should stop them when an event says so, and within 30 seconds without one', async () => {
    const pass = await passFor(OTHER_ID);
    expect(await check(pass)).toBe(204);

    services.sandboxes[0].is_public = false;
    expect(await check(pass)).toBe(204);
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'setTimeout'], now: Date.now() + 30_001 });
    expect(await check(pass)).toBe(401);

    services.sandboxes[0].is_public = true;
    await announce({ is_public: true });
    expect(await check(pass)).toBe(204);

    services.sandboxes[0].is_public = false;
    await announce({ is_public: false });
    expect(await check(pass)).toBe(401);
  });

  it('should refuse a removed sandbox at once', async () => {
    const pass = await passFor(OTHER_ID);
    expect(await check(pass)).toBe(204);

    services.sandboxes = [];
    const data = { id: ticketed.id, owner_id: OWNER_ID, is_public: true };
    await sandboxEventService.onSandboxRemoved(CorrelatedMessage.create('1', 'event', 'Kafka', data));

    expect(await check(pass)).toBe(401);
  });

  it('should refuse the pass of a removed user at once', async () => {
    const pass = await passFor(OTHER_ID);
    expect(await check(pass)).toBe(204);

    await gateway.call('DELETE', `/api/v1/users/${OTHER_ID}`, { userId: ADMIN_ID });

    expect(await check(pass)).toBe(401);
  });

  it('should refuse when the deployer is down and nothing is known, and recover with it', async () => {
    const pass = await passFor(OTHER_ID);

    services.deployerIsDown = true;
    expect(await check(pass)).toBe(401);
    services.deployerIsDown = false;
    expect(await check(pass)).toBe(204);
    services.deployerIsDown = true;
    expect(await check(pass)).toBe(204);
  });
});
