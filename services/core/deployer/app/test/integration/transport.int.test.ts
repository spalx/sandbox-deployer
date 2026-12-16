import { generateKeyPairSync, randomUUID } from 'crypto';
import { HTTPTransportAdapter } from '@spalx/http-transport-adapter';
import { CorrelatedMessage, ErrorCorrelatedMessage, TransportAdapterName } from '@spalx/transport-pkg';

import app from '@/app';
import sandboxRepository from '@/repositories/sandbox.repository';
import capacityService from '@/services/capacity/capacity.service';
import gitService from '@/services/git/git.service';
import deploymentQueue from '@/queues/queues/deployment.queue';
import { COMMIT } from '../factories/sandbox.factory';

const ADDRESS = { host: '127.0.0.1', port: 3080 };
const OWNER = { id: 'owner-1', name: 'Example Owner' };

// The test settings trust one key as api-gateway's: this process's own.
function callerNamed(serviceName: string, privateKey = process.env.TRANSPORT_PRIVATE_KEY ?? ''): HTTPTransportAdapter {
  return new HTTPTransportAdapter(0, { serviceName, privateKey, trustedKeys: '' });
}

async function call(action: string, data: object, caller = callerNamed('api-gateway')): Promise<CorrelatedMessage> {
  const message = CorrelatedMessage.create(randomUUID(), `deployer.${action}`, TransportAdapterName.HTTP, data);
  return await caller.send(message, ADDRESS);
}

async function statusOf(action: string, data: object): Promise<number | undefined> {
  const answer = await call(action, data);
  return answer.isError() ? (answer as ErrorCorrelatedMessage).code : undefined;
}

describe('signed calls', () => {
  const [, adapter] = app.getDependencies();

  beforeAll(async () => {
    await adapter.init?.();
  });

  afterAll(async () => {
    await adapter.shutdown?.();
  });

  beforeEach(() => {
    deploymentQueue.initialize();
    jest.spyOn(gitService, 'resolveBranch').mockResolvedValue({ name: 'main', commit: COMMIT });
    jest.spyOn(capacityService, 'getSpots').mockResolvedValue({ total: 1, limited_by: 'maximum' });
    jest.spyOn(capacityService, 'getCapacity').mockResolvedValue({} as never);
  });

  it('should answer the gateway', async () => {
    const created = (await call('createSandbox', { owner: OWNER, is_public: false })).data as { id: string };

    const { data } = await call('getSandboxes', { viewer_id: OWNER.id });

    expect(data).toMatchObject({
      results: [{ id: created.id, status: 'queued', owner: OWNER, commit: COMMIT, data_sets: [] }],
    });
  });

  it('should answer that there are no data sets without the setting', async () => {
    await expect(call('getDataSets', {})).resolves.toMatchObject({ data: { data_sets: [] } });
  });

  it('should refuse a call without a signature', async () => {
    await expect(call('getCapacity', {}, new HTTPTransportAdapter())).rejects.toMatchObject({ code: 403 });
  });

  it('should refuse a service that is not trusted, and the gateway with a wrong key', async () => {
    const { privateKey } = generateKeyPairSync('ed25519');
    const otherKey = privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64');

    await expect(call('getCapacity', {}, callerNamed('web-admin'))).rejects.toMatchObject({ code: 403 });
    await expect(call('getCapacity', {}, callerNamed('api-gateway', otherKey))).rejects.toMatchObject({ code: 403 });
  });

  it('should keep the status of each error of the contract', async () => {
    const { data } = await call('createSandbox', { owner: OWNER, is_public: true });
    const { id } = data as { id: string };

    await expect(statusOf('getSandbox', { id: 'x', viewer_id: 'a' })).resolves.toBe(400);
    await expect(statusOf('createSandbox', { owner: OWNER, data_sets: ['unknown'] })).resolves.toBe(400);
    await expect(statusOf('destroySandbox', { id, viewer_id: 'other-1' })).resolves.toBe(403);
    await expect(statusOf('getSandbox', { id: randomUUID(), viewer_id: OWNER.id })).resolves.toBe(404);
    await expect(statusOf('createSandbox', { owner: OWNER, is_public: false })).resolves.toBe(409);
    await expect(statusOf('deploySandbox', { id, viewer_id: OWNER.id })).resolves.toBe(409);
    await expect(sandboxRepository.count()).resolves.toBe(1);
  });
});
