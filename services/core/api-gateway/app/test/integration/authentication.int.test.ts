import { logger } from '@spalx/common-loggers-pkg';
import { authService } from '@spalx/iam-pkg';

import { RATE_LIMITS } from '@/common/constants/rate-limit.constants';
import { ADMIN_ID, buildUser, OWNER_ID } from '../support/factories';
import { CODE, FakeServices } from '../support/fake-services';
import { bodyOf, cookieOf, DASHBOARD, Gateway } from '../support/gateway';

const COOKIE = '__Host-refresh_token';
const FROM_DASHBOARD = { Origin: DASHBOARD };

let services: FakeServices;
let gateway: Gateway;

beforeEach(async () => {
  services = new FakeServices();
  services.install();
  gateway = new Gateway();
  await gateway.start();
});

afterEach(() => gateway.stop());

function addUser(email: string): void {
  services.users.push(buildUser({ id: crypto.randomUUID(), email }));
}

async function requestCode(identity: string, headers: Record<string, string> = {}): Promise<Response> {
  return gateway.call('POST', '/api/v1/auth/authenticate', { body: { identity }, headers });
}

async function signIn(email: string): Promise<{ accessToken: string; cookie: string; response: Response }> {
  const challengeId = await (await requestCode(email)).json();
  const response = await gateway.call('POST', '/api/v1/auth/token', {
    body: { challenge_id: challengeId, mfa_code: CODE },
  });
  const { access_token } = await bodyOf<{ access_token: string }>(response);
  return { accessToken: access_token, cookie: cookieOf(response), response };
}

describe('Sign in by emailed code', () => {
  it('should sign a user in with the code sent to their address', async () => {
    addUser('known@example.com');

    const { accessToken, response } = await signIn(' Known@Example.com ');
    const me = await gateway.call('GET', '/api/v1/me', { headers: { Authorization: `Bearer ${accessToken}` } });

    expect(services.emails).toEqual([
      expect.objectContaining({ to: ['known@example.com'], body: expect.stringContaining(CODE) }),
    ]);
    expect(me.status).toBe(200);
    expect(await me.json()).toMatchObject({ email: 'known@example.com', is_admin: false });
    expect(response.headers.getSetCookie()).toEqual([
      expect.stringMatching(
        /^__Host-refresh_token=[^;]+; Max-Age=604800; Path=\/; Expires=[^;]+; HttpOnly; Secure; SameSite=Strict$/
      ),
    ]);
    expect(services.auditLog).toEqual([expect.objectContaining({ action: 'user.signIn' })]);
  });

  it('should answer only the access token in the body', async () => {
    addUser('body@example.com');
    const challengeId = await (await requestCode('body@example.com')).json();

    const response = await gateway.call('POST', '/api/v1/auth/token', {
      body: { challenge_id: challengeId, mfa_code: CODE },
    });

    expect(Object.keys(await bodyOf<object>(response))).toEqual(['access_token']);
  });

  it('should refuse a wrong code with 401 and say so', async () => {
    addUser('wrong@example.com');
    const challengeId = await (await requestCode('wrong@example.com')).json();

    const response = await gateway.call('POST', '/api/v1/auth/token', {
      body: { challenge_id: challengeId, mfa_code: 'nope' },
    });

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ message: 'The code is wrong or has expired' });
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it('should answer an unknown address like a known one, and send nothing', async () => {
    addUser('real@example.com');
    const timed = async (email: string): Promise<{ status: number; body: unknown; ms: number }> => {
      const startedAt = performance.now();
      const response = await requestCode(email);
      return { status: response.status, body: await response.json(), ms: performance.now() - startedAt };
    };

    const known = await timed('real@example.com');
    const unknown = await timed('stranger@example.com');

    expect(unknown.status).toBe(known.status);
    expect(known.body).toEqual(expect.any(String));
    expect(unknown.body).toEqual(expect.any(String));
    expect(Math.abs(known.ms - unknown.ms)).toBeLessThan(150);
    expect(services.emails.map((email) => email.to)).toEqual([['real@example.com']]);
  });

  it('should say the service is unavailable when iam does not answer', async () => {
    jest
      .spyOn(authService, 'authenticate')
      .mockRejectedValue(Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }));

    const response = await requestCode('real2@example.com');

    expect(response.status).toBe(503);
    expect(logger.error).toHaveBeenCalled();
  });

  it.each([{}, { identity: 'not-an-address' }, { identity: 5 }])('should refuse %j with 400', async (body) => {
    const response = await gateway.call('POST', '/api/v1/auth/authenticate', { body });

    expect(response.status).toBe(400);
  });
});

describe('Not signed in', () => {
  it.each([
    ['GET', '/me'],
    ['GET', '/capacity'],
    ['GET', '/branches'],
    ['GET', '/data-sets'],
    ['GET', '/sandboxes'],
    ['POST', '/sandboxes'],
    ['GET', '/sandboxes/x/log'],
    ['POST', '/sandboxes/x/tickets'],
    ['GET', '/users'],
    ['POST', '/users'],
    ['DELETE', `/users/${OWNER_ID}`],
    ['GET', '/anything-else'],
  ])('should refuse %s %s with 401', async (method, path) => {
    const response = await gateway.call(method, `/api/v1${path}`);

    expect(response.status).toBe(401);
  });

  it('should refuse a token that is not one', async () => {
    const response = await gateway.call('GET', '/api/v1/me', { headers: { Authorization: 'Bearer nonsense' } });

    expect(response.status).toBe(401);
  });
});

describe('Attempts are limited', () => {
  it('should refuse further codes for one account with 429, known or not', async () => {
    const statuses: number[] = [];
    for (let attempt = 0; attempt <= RATE_LIMITS.codeByAccount.limit; attempt += 1) {
      // A new address each time, so only the account's own limit counts.
      statuses.push((await requestCode('flooded@example.com', { 'X-Forwarded-For': `198.51.100.${attempt}` })).status);
    }

    expect(statuses.slice(0, -1).every((status) => status === 200)).toBe(true);
    expect(statuses.at(-1)).toBe(429);
  });

  it('should refuse further attempts from one address with 429', async () => {
    const attempts = Array.from({ length: RATE_LIMITS.signIn.limit + 1 }, () =>
      gateway.call('POST', '/api/v1/auth/token', { body: { challenge_id: 'x', mfa_code: 'y' } })
    );

    const statuses = (await Promise.all(attempts)).map((response) => response.status);

    expect(statuses.filter((status) => status === 429)).toHaveLength(1);
  });

  it('should count the address the proxy names, not one the visitor adds in front of it', async () => {
    const statuses: number[] = [];
    for (let attempt = 0; attempt <= RATE_LIMITS.signIn.limit; attempt += 1) {
      const response = await gateway.call('POST', '/api/v1/auth/token', {
        body: { challenge_id: 'x', mfa_code: 'y' },
        headers: { 'X-Forwarded-For': `192.0.2.${attempt}, 198.51.100.200` },
      });
      statuses.push(response.status);
    }

    expect(statuses.at(-1)).toBe(429);
  });
});

describe('Session renewal', () => {
  async function refresh(cookie: string, headers: Record<string, string> = FROM_DASHBOARD): Promise<Response> {
    return gateway.call('POST', '/api/v1/auth/refresh', { headers: { Cookie: cookie, ...headers } });
  }

  it('should renew the session of the dashboard and replace its cookie', async () => {
    addUser('renew@example.com');
    const { cookie } = await signIn('renew@example.com');

    const response = await refresh(cookie);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ access_token: expect.any(String) });
    expect(cookieOf(response)).toMatch(/^__Host-refresh_token=/);
    expect(cookieOf(response)).not.toBe(cookie);
    expect(response.headers.get('access-control-allow-origin')).toBe(DASHBOARD);
    expect(response.headers.get('access-control-allow-credentials')).toBe('true');
  });

  it('should give two tabs that renew at once the same session', async () => {
    addUser('tabs@example.com');
    const { cookie } = await signIn('tabs@example.com');

    const [first, second] = await Promise.all([refresh(cookie), refresh(cookie)]);
    const late = await refresh(cookie);

    expect([first.status, second.status, late.status]).toEqual([200, 200, 200]);
    expect(cookieOf(second)).toBe(cookieOf(first));
    expect(cookieOf(late)).toBe(cookieOf(first));
  });

  it.each([
    ['a sandbox on a sibling address', { Origin: 'https://sbx-abcd1234.example.com' }],
    ['no origin', {}],
    ['the dashboard over plain http', { Origin: 'http://sandboxes.example.com' }],
    ['an opaque origin', { Origin: 'null' }],
  ])('should refuse a request from %s and keep the session', async (_title, headers: Record<string, string>) => {
    const refreshToken = 'kept';
    services.sessions.set(refreshToken, OWNER_ID);

    const renewal = await refresh(`${COOKIE}=${refreshToken}`, headers);
    const signOut = await gateway.call('DELETE', '/api/v1/auth/token', {
      headers: { Cookie: `${COOKIE}=${refreshToken}`, ...headers },
    });

    expect([renewal.status, signOut.status]).toEqual([403, 403]);
    expect(renewal.headers.getSetCookie()).toEqual([]);
    expect(services.sessions.has(refreshToken)).toBe(true);
  });

  it('should refuse a cookie sent twice, which a sandbox could have planted', async () => {
    services.sessions.set('genuine', OWNER_ID);

    const response = await refresh(`${COOKIE}=planted; ${COOKIE}=genuine`);

    expect(response.status).toBe(401);
    expect(services.sessions.has('genuine')).toBe(true);
  });

  it('should ignore the cookie name without the prefix when served over https', async () => {
    services.sessions.set('genuine', OWNER_ID);

    expect((await refresh('refresh_token=genuine')).status).toBe(401);
  });

  it('should drop the cookie of a session that has ended', async () => {
    const response = await refresh(`${COOKIE}=unknown`);

    expect(response.status).toBe(401);
    expect(response.headers.getSetCookie()).toEqual([expect.stringMatching(/^__Host-refresh_token=;.*1970/)]);
  });

  it('should end the session on sign-out, even when another tab has just renewed it', async () => {
    addUser('leave@example.com');
    const { cookie } = await signIn('leave@example.com');
    await refresh(cookie);
    expect(services.sessions.size).toBe(1);

    const response = await gateway.call('DELETE', '/api/v1/auth/token', {
      headers: { Cookie: cookie, ...FROM_DASHBOARD },
    });

    expect(response.status).toBe(204);
    expect(response.headers.getSetCookie()).toEqual([expect.stringMatching(/^__Host-refresh_token=;/)]);
    expect(services.sessions.size).toBe(0);
  });
});

describe('Administrators manage users', () => {
  const newUser = { email: 'new@example.com', name: 'Nina New' };

  it('should let an added person sign in', async () => {
    const added = await gateway.call('POST', '/api/v1/users', { userId: ADMIN_ID, body: newUser });

    const { accessToken } = await signIn(newUser.email);

    expect(added.status).toBe(201);
    expect(await added.json()).toEqual({ ...newUser, id: expect.any(String), is_admin: false });
    expect(accessToken).toEqual(expect.any(String));
    expect(services.auditLog.map((entry) => entry.action)).toEqual(['user.create', 'user.signIn']);
  });

  it('should refuse an address that has a user with 409', async () => {
    const response = await gateway.call('POST', '/api/v1/users', {
      userId: ADMIN_ID,
      body: { email: 'OWNER@example.com', name: 'Again' },
    });

    expect(response.status).toBe(409);
  });

  it.each([
    ['GET', '/users'],
    ['POST', '/users'],
    ['DELETE', `/users/${ADMIN_ID}`],
  ])('should refuse a member who calls %s %s with 403', async (method, path) => {
    const response = await gateway.call(method, `/api/v1${path}`, {
      userId: OWNER_ID,
      ...(method === 'POST' ? { body: newUser } : {}),
    });

    expect(response.status).toBe(403);
    expect(services.users).toHaveLength(3);
  });

  it('should list the users for an administrator', async () => {
    const response = await gateway.call('GET', '/api/v1/users', { userId: ADMIN_ID });

    expect((await bodyOf<{ results: unknown[] }>(response)).results).toContainEqual({
      id: OWNER_ID,
      name: 'Olive Owner',
      email: 'owner@example.com',
      is_admin: false,
    });
  });

  it('should not let an administrator remove themselves', async () => {
    const response = await gateway.call('DELETE', `/api/v1/users/${ADMIN_ID}`, { userId: ADMIN_ID });

    expect(response.status).toBe(400);
    expect(services.users).toHaveLength(3);
  });

  it('should answer 404 for a user that does not exist', async () => {
    const response = await gateway.call('DELETE', `/api/v1/users/${crypto.randomUUID()}`, { userId: ADMIN_ID });

    expect(response.status).toBe(404);
  });
});
