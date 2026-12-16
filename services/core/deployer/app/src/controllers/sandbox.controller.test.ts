import { CorrelatedMessage, TransportAdapterName } from '@spalx/transport-pkg';
import { ZodError } from 'zod';

import sandboxService from '@/services/sandbox/sandbox.service';
import { buildSandbox, SANDBOX_ID } from '../../test/factories/sandbox.factory';
import sandboxController from './sandbox.controller';

jest.mock('@/services/sandbox/sandbox.service');

const service = jest.mocked(sandboxService);
const REQUEST = { id: SANDBOX_ID, viewer_id: 'user-1' };
const OWNER = { id: 'user-1', name: 'Example User' };
const SANDBOX = buildSandbox().output();

function message(data: object): CorrelatedMessage {
  return CorrelatedMessage.create('c0ffee00-0000-4000-8000-000000000001', 'action', TransportAdapterName.HTTP, data);
}

describe('SandboxController', () => {
  it('should list the sandboxes of a viewer', async () => {
    service.list.mockResolvedValue([SANDBOX]);

    await expect(sandboxController.getSandboxes(message({ viewer_id: 'user-1' }))).resolves.toEqual({
      results: [SANDBOX],
    });
    expect(service.list).toHaveBeenCalledWith('user-1');
  });

  it.each([
    ['getSandbox', 'get', REQUEST],
    ['createSandbox', 'create', { owner: OWNER, branch: 'main', is_public: true, data_sets: ['large-shop'] }],
    ['deploySandbox', 'deploy', { ...REQUEST, branch: 'feature/$(id)' }],
    ['deploySandbox', 'deploy', { ...REQUEST, data_sets: ['large-shop'] }],
    ['deploySandbox', 'deploy', { ...REQUEST, data_sets: [] }],
    ['updateSandbox', 'update', { ...REQUEST, is_public: false }],
    ['destroySandbox', 'destroy', REQUEST],
  ] as const)('%s should pass the checked request on, without unknown fields', async (action, method, data) => {
    service[method].mockResolvedValue(SANDBOX);

    await expect(sandboxController[action](message({ ...data, status: 'running' }))).resolves.toBe(SANDBOX);
    expect(service[method]).toHaveBeenCalledWith(data);
  });

  it('should make a sandbox private and empty unless told otherwise', async () => {
    await sandboxController.createSandbox(message({ owner: OWNER }));

    expect(service.create).toHaveBeenCalledWith({ owner: OWNER, is_public: false, data_sets: [] });
  });

  it("should count a removed user's sandboxes", async () => {
    service.destroyAllOf.mockResolvedValue(2);

    await expect(sandboxController.destroyUserSandboxes(message({ owner_id: 'user-1' }))).resolves.toEqual({
      count: 2,
    });
    expect(service.destroyAllOf).toHaveBeenCalledWith('user-1');
  });

  it('should read the log after a part', async () => {
    const log = { deployment_id: 'd', parts: [] };
    service.getLog.mockResolvedValue(log);

    await expect(sandboxController.getDeploymentLog(message({ ...REQUEST, after: 4 }))).resolves.toBe(log);
    expect(service.getLog).toHaveBeenCalledWith({ ...REQUEST, after: 4 });
  });

  it('should check the access of a viewer', async () => {
    service.checkAccess.mockResolvedValue({ allowed: true, sandbox_id: SANDBOX_ID });

    await expect(sandboxController.checkAccess(message({ slug: 'abcd1234', viewer_id: 'user-1' }))).resolves.toEqual({
      allowed: true,
      sandbox_id: SANDBOX_ID,
    });
    expect(service.checkAccess).toHaveBeenCalledWith('abcd1234', 'user-1');
  });

  it.each([
    ['getSandboxes', {}],
    ['getSandboxes', { viewer_id: '' }],
    ['getSandbox', { id: '1 OR 1=1', viewer_id: 'user-1' }],
    ['getSandbox', { id: SANDBOX_ID }],
    ['createSandbox', { is_public: true }],
    ['createSandbox', { owner: { id: 'user-1', name: '' } }],
    ['createSandbox', { owner: OWNER, branch: '--upload-pack=id' }],
    ['createSandbox', { owner: OWNER, branch: '' }],
    ['createSandbox', { owner: OWNER, branch: 'x'.repeat(256) }],
    ['createSandbox', { owner: OWNER, is_public: 'yes' }],
    ['createSandbox', { owner: OWNER, data_sets: ['../recipe'] }],
    ['createSandbox', { owner: OWNER, data_sets: 'large-shop' }],
    ['createSandbox', { owner: OWNER, data_sets: ['large-shop', 'large-shop'] }],
    ['createSandbox', { owner: OWNER, data_sets: null }],
    ['deploySandbox', { ...REQUEST, branch: 5 }],
    ['deploySandbox', { ...REQUEST, data_sets: ['x'.repeat(51)] }],
    ['updateSandbox', REQUEST],
    ['destroySandbox', { viewer_id: 'user-1' }],
    ['destroyUserSandboxes', {}],
    ['getDeploymentLog', { ...REQUEST, after: -1 }],
    ['checkAccess', { slug: 'short', viewer_id: 'user-1' }],
  ] as const)('%s should refuse %j', async (action, data) => {
    await expect(sandboxController[action](message(data))).rejects.toBeInstanceOf(ZodError);
  });
});
