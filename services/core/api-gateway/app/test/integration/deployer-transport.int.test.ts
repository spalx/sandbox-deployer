import { generateKeyPairSync, KeyObject } from 'crypto';
import { createServer } from 'http';
import { AddressInfo } from 'net';
import { HTTPTransportAdapter } from '@spalx/http-transport-adapter';
import { serviceDiscoveryService } from '@spalx/service-discovery-pkg';
import { transportService } from '@spalx/transport-pkg';

import { DeployerAction } from '@/common/constants/deployer.constants';
import { ConflictError } from '@/common/errors/conflict.error';
import { DeployerService } from '@/services/deployer/deployer.service';
import { buildCapacity, OWNER_ID } from '../support/factories';

const encode = (key: KeyObject): string => key.export({ format: 'der', type: 'pkcs8' }).toString('base64');
const publicPart = ({ publicKey }: { publicKey: KeyObject }): string =>
  publicKey.export({ format: 'der', type: 'spki' }).subarray(-32).toString('base64');

const gatewayKeys = generateKeyPairSync('ed25519');
const deployerKeys = generateKeyPairSync('ed25519');

async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

// The deployer's side of the real, signed transport.
describe('Deployer client over the signed transport', () => {
  let receiver: HTTPTransportAdapter;
  let client: DeployerService;
  let port: number;

  beforeAll(async () => {
    port = await freePort();
    transportService.setActionHandler(DeployerAction.GetCapacity, async () => buildCapacity(), ['api-gateway']);
    transportService.setActionHandler(
      DeployerAction.CreateSandbox,
      async () => Promise.reject(new ConflictError('No spot is free')),
      ['api-gateway']
    );
    receiver = new HTTPTransportAdapter(port, {
      serviceName: 'deployer',
      privateKey: encode(deployerKeys.privateKey),
      trustedKeys: `api-gateway:${publicPart(gatewayKeys)}`,
    });
    await receiver.init();
  });

  beforeEach(async () => {
    jest
      .spyOn(serviceDiscoveryService, 'getService')
      .mockResolvedValue({ service_name: 'deployer', host: '127.0.0.1', port });
    client = new DeployerService(
      new HTTPTransportAdapter(0, { serviceName: 'api-gateway', privateKey: encode(gatewayKeys.privateKey) })
    );
    await client.init();
  });

  afterAll(() => receiver.shutdown());

  it('should read an answer', async () => {
    await expect(client.getCapacity()).resolves.toEqual(buildCapacity());
  });

  it('should keep the status and message of a refusal', async () => {
    const creating = client.createSandbox({ owner: { id: OWNER_ID, name: 'Olive' }, is_public: false });

    await expect(creating).rejects.toMatchObject({ code: 409, message: 'No spot is free' });
  });

  it('should be unavailable when the deployer does not trust its key', async () => {
    const stranger = new DeployerService(
      new HTTPTransportAdapter(0, { serviceName: 'api-gateway', privateKey: encode(deployerKeys.privateKey) })
    );
    await stranger.init();

    await expect(stranger.getCapacity()).rejects.toMatchObject({ code: 503 });
  });
});
