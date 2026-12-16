import { ConflictError } from '@/common/errors/conflict.error';
import { serviceDiscoveryService } from '@spalx/service-discovery-pkg';
import { CorrelatedMessage, TransportAdapter, TransportAdapterName } from '@spalx/transport-pkg';

import { buildSandbox, OWNER_ID } from '../../../test/support/factories';
import { DeployerService } from './deployer.service';

describe('DeployerService', () => {
  const send = jest.fn<Promise<CorrelatedMessage>, [CorrelatedMessage, Record<string, unknown>]>();
  let service: DeployerService;

  const answerWith = (data?: object, error?: unknown): void => {
    send.mockImplementation(async ({ correlation_id, action, transport }) =>
      CorrelatedMessage.create(correlation_id, action, transport, data, error)
    );
  };

  beforeEach(async () => {
    jest
      .spyOn(serviceDiscoveryService, 'getService')
      .mockResolvedValue({ service_name: 'deployer', host: 'deployer', port: 3080 });
    service = new DeployerService({ send } as unknown as TransportAdapter);
    await service.init();
    answerWith({ ok: true });
  });

  it.each<[string, (client: DeployerService) => Promise<unknown>, object]>([
    ['getCapacity', (client) => client.getCapacity(), {}],
    ['getBranches', (client) => client.getBranches(), {}],
    ['getDataSets', (client) => client.getDataSets(), {}],
    ['getSandbox', (client) => client.getSandbox('1', 'v'), { id: '1', viewer_id: 'v' }],
    [
      'deploySandbox',
      (client) => client.deploySandbox('1', 'v', { branch: 'b', data_sets: [] }),
      { id: '1', viewer_id: 'v', branch: 'b', data_sets: [] },
    ],
    ['updateSandbox', (client) => client.updateSandbox('1', 'v', true), { id: '1', viewer_id: 'v', is_public: true }],
    ['destroySandbox', (client) => client.destroySandbox('1', 'v'), { id: '1', viewer_id: 'v' }],
    ['destroyUserSandboxes', (client) => client.destroyUserSandboxes('o'), { owner_id: 'o' }],
    ['getDeploymentLog', (client) => client.getDeploymentLog('1', 'v', 3), { id: '1', viewer_id: 'v', after: 3 }],
    ['checkAccess', (client) => client.checkAccess('slug', 'v'), { slug: 'slug', viewer_id: 'v' }],
  ])('should send deployer.%s as the contract has it', async (action, call, data) => {
    expect(await call(service)).toEqual({ ok: true });

    const [message, options] = send.mock.calls[0];
    expect(message).toMatchObject({ action: `deployer.${action}`, transport: TransportAdapterName.HTTP, data });
    expect(options).toEqual({ host: 'deployer', port: 3080 });
  });

  it('should send the owner with a new sandbox, and unwrap a list', async () => {
    const data = { owner: { id: OWNER_ID, name: 'Olive' }, is_public: false, data_sets: ['large-shop'] };
    await service.createSandbox(data);
    expect(send.mock.calls[0][0].data).toEqual(data);

    answerWith({ results: [buildSandbox()] });
    expect(await service.getSandboxes(OWNER_ID)).toEqual([buildSandbox()]);
  });

  it('should keep the status of a refusal', async () => {
    answerWith(undefined, new ConflictError('No spot is free'));

    await expect(service.getCapacity()).rejects.toMatchObject({ code: 409, message: 'No spot is free' });
  });

  it('should report a failure of the deployer as one', async () => {
    answerWith(undefined, new Error('relation is missing'));

    await expect(service.getCapacity()).rejects.toMatchObject({ code: 500 });
  });

  it('should be unavailable when there is no answer or no address yet', async () => {
    send.mockRejectedValue(new Error('connect ECONNREFUSED'));
    await expect(service.getCapacity()).rejects.toMatchObject({ code: 503 });

    const early = new DeployerService({ send } as unknown as TransportAdapter);
    await expect(early.getCapacity()).rejects.toMatchObject({ code: 503 });
  });

  it('should start after the transport and service discovery', () => {
    expect(service.getName()).toBe('deployer');
    expect(service.getDependencies()).toHaveLength(2);
    expect(service.getPriority()).toBeGreaterThan(0);
  });
});
