import { auditLogService } from '@spalx/audit-log-pkg';

import { ADMIN_ID, buildSandbox, OTHER_ID, OWNER_ID } from '../support/factories';
import { FakeServices } from '../support/fake-services';
import { bodyOf, Gateway } from '../support/gateway';

const hidden = buildSandbox();
const shown = buildSandbox({ id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', slug: 'shown123', is_public: true });

let services: FakeServices;
let gateway: Gateway;

beforeEach(async () => {
  services = new FakeServices();
  services.install();
  services.sandboxes = [{ ...hidden }, { ...shown }];
  gateway = new Gateway();
  await gateway.start();
});

afterEach(() => gateway.stop());

function call(method: string, path: string, userId: string, body?: unknown): Promise<Response> {
  return gateway.call(method, `/api/v1${path}`, { userId, body });
}

describe('Deploy a sandbox', () => {
  it('should deploy a private sandbox on the default branch without a choice', async () => {
    const response = await call('POST', '/sandboxes', OWNER_ID);

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      branch: 'main',
      is_public: false,
      data_sets: [],
      is_owner: true,
      owner: { id: OWNER_ID, name: 'Olive Owner' },
    });
    expect(services.auditLog).toEqual([expect.objectContaining({ action: 'sandbox.create' })]);
  });

  it('should deploy the chosen branch and visibility', async () => {
    const response = await call('POST', '/sandboxes', OWNER_ID, { branch: 'feature/a_b-1.2', is_public: true });

    expect(await response.json()).toMatchObject({ branch: 'feature/a_b-1.2', is_public: true });
  });

  it('should deploy with the chosen data sets', async () => {
    const response = await call('POST', '/sandboxes', OWNER_ID, { data_sets: ['large-shop', 'reviews'] });

    expect(await response.json()).toMatchObject({ data_sets: ['large-shop', 'reviews'] });
  });

  it('should pass on the 409 of a full server', async () => {
    services.freeSpots = 0;

    const response = await call('POST', '/sandboxes', OWNER_ID, {});

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ message: 'No spot is free' });
  });

  it.each([
    { branch: '--upload-pack=x' },
    { branch: 'a b' },
    { branch: '' },
    { is_public: 'yes' },
    { data_sets: ['../recipe'] },
    { data_sets: 'large-shop' },
  ])('should refuse %j with 400', async (body) => {
    expect((await call('POST', '/sandboxes', OWNER_ID, body)).status).toBe(400);
  });

  it('should deploy even when the audit entry cannot be written', async () => {
    jest.spyOn(auditLogService, 'createLog').mockRejectedValue(new Error('down'));

    expect((await call('POST', '/sandboxes', OWNER_ID)).status).toBe(201);
  });
});

describe('Visibility', () => {
  it('should list own and visible sandboxes only', async () => {
    const listed = await bodyOf<{ results: unknown[] }>(await call('GET', '/sandboxes', OTHER_ID));

    expect(listed.results).toEqual([{ ...shown, is_owner: false }]);
  });

  it('should answer 404 for another user private sandbox', async () => {
    const responses = await Promise.all([
      call('GET', `/sandboxes/${hidden.id}`, OTHER_ID),
      call('GET', `/sandboxes/${hidden.id}/log`, OTHER_ID),
      call('POST', `/sandboxes/${hidden.id}/tickets`, OTHER_ID),
      call('DELETE', `/sandboxes/${hidden.id}`, OTHER_ID),
    ]);

    expect(responses.map((response) => response.status)).toEqual([404, 404, 404, 404]);
  });

  it('should let the owner change it', async () => {
    const response = await call('PUT', `/sandboxes/${shown.id}`, OWNER_ID, { is_public: false });

    expect(await response.json()).toMatchObject({ is_public: false, is_owner: true });
    expect((await call('GET', `/sandboxes/${shown.id}`, OTHER_ID)).status).toBe(404);
    expect(services.auditLog).toEqual([
      expect.objectContaining({ action: 'sandbox.share', meta: { is_public: false } }),
    ]);
  });

  it('should refuse switch, share and destroy of a visible sandbox by someone else with 403', async () => {
    const responses = await Promise.all([
      call('POST', `/sandboxes/${shown.id}/deployments`, OTHER_ID, { branch: 'x' }),
      call('PUT', `/sandboxes/${shown.id}`, OTHER_ID, { is_public: false }),
      call('DELETE', `/sandboxes/${shown.id}`, ADMIN_ID),
    ]);

    expect(responses.map((response) => response.status)).toEqual([403, 403, 403]);
  });
});

describe('Switch and destroy', () => {
  it('should move the sandbox to another branch, then refuse a second switch with 409', async () => {
    const first = await call('POST', `/sandboxes/${hidden.id}/deployments`, OWNER_ID, { branch: 'next' });
    const second = await call('POST', `/sandboxes/${hidden.id}/deployments`, OWNER_ID);

    expect(first.status).toBe(202);
    expect(await first.json()).toMatchObject({ branch: 'next', status: 'queued' });
    expect(second.status).toBe(409);
  });

  it.each([
    ['keep the data sets', {}, ['large-shop']],
    ['change them', { data_sets: ['small-shop', 'reviews'] }, ['small-shop', 'reviews']],
    ['empty them', { data_sets: [] }, []],
  ])('should %s', async (_name, body, expected) => {
    services.sandboxes = [buildSandbox({ data_sets: ['large-shop'] })];

    const response = await call('POST', `/sandboxes/${hidden.id}/deployments`, OWNER_ID, body);

    expect(await response.json()).toMatchObject({ data_sets: expected });
  });

  it('should refuse a data set that is not a name with 400', async () => {
    const response = await call('POST', `/sandboxes/${hidden.id}/deployments`, OWNER_ID, { data_sets: ['Not a name'] });

    expect(response.status).toBe(400);
  });

  it('should destroy it for its owner', async () => {
    const response = await call('DELETE', `/sandboxes/${hidden.id}`, OWNER_ID);

    expect(response.status).toBe(202);
    expect(await response.json()).toMatchObject({ status: 'destroying' });
    expect(services.auditLog).toEqual([expect.objectContaining({ action: 'sandbox.destroy', target_id: hidden.id })]);
  });
});

describe('Capacity, branches, data sets and log', () => {
  it('should show the spots without naming private sandboxes', async () => {
    const capacity = await (await call('GET', '/capacity', OTHER_ID)).json();

    expect(capacity).toMatchObject({ total: 3, used: 2 });
    expect(JSON.stringify(capacity)).not.toContain(hidden.id);
  });

  it('should list the branches', async () => {
    expect(await (await call('GET', '/branches', OWNER_ID)).json()).toMatchObject({ default_branch: 'main' });
  });

  it('should list the data sets', async () => {
    expect(await (await call('GET', '/data-sets', OWNER_ID)).json()).toEqual({
      data_sets: [{ name: 'large-shop', title: 'Large shop', description: 'A year of orders', requires: [] }],
    });
  });

  it('should answer the log after the part already known', async () => {
    const log = await bodyOf<{ parts: unknown[] }>(await call('GET', `/sandboxes/${hidden.id}/log?after=2`, OWNER_ID));

    expect(log.parts).toEqual([{ sequence: 3, text: 'line 3' }]);
    expect((await call('GET', `/sandboxes/${hidden.id}/log?after=x`, OWNER_ID)).status).toBe(400);
  });

  it('should answer 503 when the deployer does not answer', async () => {
    services.deployerIsDown = true;

    expect((await call('GET', '/capacity', OWNER_ID)).status).toBe(503);
  });
});

describe('Remove a user who owns sandboxes', () => {
  it('should destroy the sandboxes and end the access of the user at once', async () => {
    expect((await call('GET', '/me', OWNER_ID)).status).toBe(200);

    const response = await call('DELETE', `/users/${OWNER_ID}`, ADMIN_ID);

    expect(response.status).toBe(204);
    expect(services.sandboxes).toEqual([]);
    expect((await call('GET', '/me', OWNER_ID)).status).toBe(401);
  });

  it('should keep the user when their sandboxes cannot be destroyed', async () => {
    services.deployerIsDown = true;

    expect((await call('DELETE', `/users/${OWNER_ID}`, ADMIN_ID)).status).toBe(503);
    expect(services.users.some((user) => user.id === OWNER_ID)).toBe(true);
  });
});

describe('HTTP basics', () => {
  it('should refuse broken JSON and an oversized body as the caller fault', async () => {
    const send = (body: string): Promise<Response> =>
      fetch(`${gateway.url}/api/v1/auth/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });

    expect((await send('{')).status).toBe(400);
    expect((await send(JSON.stringify({ challenge_id: 'x'.repeat(20_000) }))).status).toBe(413);
  });

  it('should answer 404 outside the API', async () => {
    expect((await gateway.call('GET', '/elsewhere')).status).toBe(404);
  });

  it('should not let another origin read an answer', async () => {
    const response = await gateway.call('GET', '/api/v1/me', {
      headers: { Origin: 'https://sbx-abcd1234.example.com' },
    });

    expect(response.headers.get('access-control-allow-origin')).toBeNull();
    expect(response.headers.get('x-powered-by')).toBeNull();
  });
});
