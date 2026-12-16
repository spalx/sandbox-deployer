import { createServer, Server } from 'http';
import { AddressInfo } from 'net';

import authService from '@/services/auth/auth.service';
import sandboxAccessService from '@/services/sandbox/sandbox-access.service';
import sandboxService from '@/services/sandbox/sandbox.service';
import activeUserService from '@/services/user/active-user.service';
import userService from '@/services/user/user.service';
import { buildCapacity, buildSandbox, buildUser, OWNER_ID } from '../test/support/factories';
import { createHttpApp } from './http-app';

jest.mock('@/common/auth/access-token', () => ({ verifyAccessToken: async () => ({ userId: 'x', expiresAt: 1 }) }));
jest.mock('@/services/auth/auth.service');
jest.mock('@/services/sandbox/sandbox.service');
jest.mock('@/services/sandbox/sandbox-access.service');
jest.mock('@/services/user/active-user.service');
jest.mock('@/services/user/user.service');

const admin = buildUser({ is_admin: true });
const view = { ...buildSandbox(), is_owner: true };
const ID = view.id;

describe('HTTP app', () => {
  let server: Server;
  let url: string;

  beforeAll(async () => {
    server = createServer(createHttpApp());
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });

  beforeEach(() => {
    jest.mocked(activeUserService.find).mockResolvedValue(admin);
  });

  function call(method: string, path: string, body?: object, headers: Record<string, string> = {}): Promise<Response> {
    return fetch(url + path, {
      method,
      redirect: 'manual',
      headers: { Authorization: 'Bearer t', 'Content-Type': 'application/json', ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  it.each<[string, string, object | undefined, () => jest.Mock, unknown[], number, unknown]>([
    ['GET', '/capacity', undefined, () => jest.mocked(sandboxService.getCapacity), [], 200, buildCapacity()],
    ['GET', '/branches', undefined, () => jest.mocked(sandboxService.getBranches), [], 200, { branches: [] }],
    ['GET', '/data-sets', undefined, () => jest.mocked(sandboxService.getDataSets), [], 200, { data_sets: [] }],
    ['GET', `/sandboxes/${ID}`, undefined, () => jest.mocked(sandboxService.get), [ID, admin], 200, view],
    [
      'POST',
      '/sandboxes',
      { branch: 'next' },
      () => jest.mocked(sandboxService.create),
      [{ branch: 'next', is_public: false }, admin],
      201,
      view,
    ],
    [
      'PUT',
      `/sandboxes/${ID}`,
      { is_public: true },
      () => jest.mocked(sandboxService.changeVisibility),
      [ID, admin, true],
      200,
      view,
    ],
    [
      'POST',
      `/sandboxes/${ID}/deployments`,
      undefined,
      () => jest.mocked(sandboxService.deploy),
      [ID, admin, {}],
      202,
      view,
    ],
    ['DELETE', `/sandboxes/${ID}`, undefined, () => jest.mocked(sandboxService.destroy), [ID, admin], 202, view],
    [
      'GET',
      `/sandboxes/${ID}/log?after=7`,
      undefined,
      () => jest.mocked(sandboxService.getLog),
      [ID, admin, 7],
      200,
      { parts: [] },
    ],
    [
      'POST',
      '/users',
      { email: 'A@example.com', name: 'A' },
      () => jest.mocked(userService.create),
      [{ email: 'a@example.com', name: 'A', is_admin: false }, admin],
      201,
      buildUser(),
    ],
  ])('should answer %s %s', async (method, path, body, service, input, status, output) => {
    service().mockResolvedValue(output);

    const response = await call(method, `/api/v1${path}`, body);

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual(output);
    expect(service()).toHaveBeenCalledWith(...input);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('should wrap lists, tickets and the signed-in user as the contract has them', async () => {
    jest.mocked(sandboxService.list).mockResolvedValue([view]);
    jest.mocked(userService.list).mockResolvedValue([admin]);
    jest.mocked(sandboxService.open).mockResolvedValue('https://sbx/enter');

    const ticket = await call('POST', `/api/v1/sandboxes/${ID}/tickets`);

    expect(await (await call('GET', '/api/v1/sandboxes')).json()).toEqual({ results: [view] });
    expect(await (await call('GET', '/api/v1/users')).json()).toEqual({ results: [admin] });
    expect(await (await call('GET', '/api/v1/me')).json()).toEqual(admin);
    expect(ticket.status).toBe(201);
    expect(await ticket.json()).toEqual({ url: 'https://sbx/enter' });
  });

  it('should remove a user, and refuse an id that is not one', async () => {
    expect((await call('DELETE', `/api/v1/users/${OWNER_ID}`)).status).toBe(204);
    expect(userService.remove).toHaveBeenCalledWith(OWNER_ID, admin);
    expect((await call('DELETE', '/api/v1/users/x')).status).toBe(400);
  });

  it('should route the sign-in endpoints, without a token', async () => {
    jest.mocked(authService.requestCode).mockResolvedValue('challenge');
    jest.mocked(authService.signIn).mockResolvedValue({ access_token: 'a', refresh_token: 'r' });
    jest.mocked(authService.renewSession).mockResolvedValue({ access_token: 'a', refresh_token: 'r' });
    const fromDashboard = {
      Authorization: '',
      Origin: 'https://sandboxes.example.com',
      Cookie: '__Host-refresh_token=r',
    };

    const responses = [
      await call('POST', '/api/v1/auth/authenticate', { identity: 'a@example.com' }, fromDashboard),
      await call('POST', '/api/v1/auth/token', { challenge_id: 'c', mfa_code: 'm' }, fromDashboard),
      await call('POST', '/api/v1/auth/refresh', undefined, fromDashboard),
      await call('DELETE', '/api/v1/auth/token', undefined, fromDashboard),
    ];

    expect(responses.map((response) => response.status)).toEqual([200, 200, 200, 204]);
  });

  it('should check passes and exchange tickets for the sandbox the proxy names', async () => {
    const proxy = { 'X-Sandbox-Slug': 'abcd1234', Cookie: 'sandbox_pass=pass' };
    const isAllowed = jest.mocked(sandboxAccessService.isAllowed).mockResolvedValue(true);
    const enter = jest.mocked(sandboxAccessService.enter).mockResolvedValue({ pass: 'pass', isHttps: false });

    expect((await call('GET', '/internal/sandbox-access/check', undefined, proxy)).status).toBe(204);
    expect(isAllowed).toHaveBeenCalledWith('pass', 'abcd1234');
    isAllowed.mockResolvedValue(false);
    expect((await call('GET', '/internal/sandbox-access/check', undefined, proxy)).status).toBe(401);

    const entered = await call('GET', '/internal/sandbox-access/enter?ticket=t', undefined, proxy);
    expect(enter).toHaveBeenCalledWith('t', 'abcd1234');
    expect(entered.headers.get('location')).toBe('/');
    expect(entered.headers.get('set-cookie')).toMatch(/^sandbox_pass=pass;.*HttpOnly; SameSite=Lax$/);

    const unnamed = await call('GET', '/internal/sandbox-access/enter?ticket=t');
    expect(unnamed.headers.get('location')).toBe('https://sandboxes.example.com');
    expect(unnamed.headers.get('set-cookie')).toBeNull();
    expect(enter).toHaveBeenCalledTimes(1);
  });

  it('should refuse a signed-in path nobody answers with 404', async () => {
    expect((await call('GET', '/api/v1/nothing')).status).toBe(404);
  });
});
