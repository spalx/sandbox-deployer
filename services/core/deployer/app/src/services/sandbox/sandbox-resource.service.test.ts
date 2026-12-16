import dockerEngine from '@/services/docker/docker-engine.service';
import sandboxImageService from '@/services/docker/sandbox-image.service';
import reverseProxyService from '@/services/proxy/reverse-proxy.service';
import { buildSandbox, SANDBOX_ID } from '../../../test/factories/sandbox.factory';
import sandboxResourceService from './sandbox-resource.service';

jest.mock('@/services/docker/docker-engine.service');
jest.mock('@/services/proxy/reverse-proxy.service');
jest.mock('@/services/docker/sandbox-image.service', () => ({ __esModule: true, default: { ensure: jest.fn() } }));

const engine = jest.mocked(dockerEngine);
const NAME = 'sbx-abcd1234';
const { signal } = new AbortController();

function order(...mocks: jest.Mock[]): number[] {
  return mocks.map((mock) => mock.mock.invocationCallOrder[0]);
}

describe('SandboxResourceService', () => {
  beforeEach(() => {
    engine.getNetworkContainers.mockResolvedValue([]);
  });

  describe('create', () => {
    it('should replace the container, keep its network and volume, start it and connect the proxy', async () => {
      await sandboxResourceService.create(buildSandbox(), signal);

      expect(engine.createContainer).toHaveBeenCalledWith(
        {
          name: NAME,
          sandboxId: SANDBOX_ID,
          image: 'sandbox:test',
          runtime: 'sysbox-runc',
          privileged: false,
          cpus: 2,
          memoryMb: 4_096,
          recipeDir: '/srv/recipe',
        },
        signal
      );
      expect(reverseProxyService.connect).toHaveBeenCalledWith([buildSandbox()]);
      expect(engine.removeVolume).not.toHaveBeenCalled();
      const steps = order(
        sandboxImageService.ensure as jest.Mock,
        engine.removeContainer,
        engine.createNetwork,
        engine.createVolume,
        engine.createContainer,
        engine.startContainer,
        reverseProxyService.connect as jest.Mock
      );
      expect(steps).toEqual([...steps].sort((a, b) => a - b));
    });
  });

  it('should stop the container', async () => {
    await sandboxResourceService.stop(buildSandbox());

    expect(engine.stopContainer).toHaveBeenCalledWith(NAME);
  });

  it('should remove the container, then every connection to the network, the network and the volume', async () => {
    engine.getNetworkContainers.mockResolvedValue(['proxy', 'other']);

    await sandboxResourceService.remove(buildSandbox());

    expect(engine.disconnectNetwork.mock.calls).toEqual([
      [NAME, 'proxy'],
      [NAME, 'other'],
    ]);
    const steps = order(engine.removeContainer, engine.disconnectNetwork, engine.removeNetwork, engine.removeVolume);
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
  });
});
