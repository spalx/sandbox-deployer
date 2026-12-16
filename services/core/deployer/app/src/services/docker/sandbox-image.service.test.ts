import { createHash } from 'crypto';
import { readdir, readFile } from 'fs/promises';

import dockerEngine from '@/services/docker/docker-engine.service';
import sandboxImageService from './sandbox-image.service';

jest.mock('fs/promises', () => ({ readdir: jest.fn(), readFile: jest.fn() }));
jest.mock('@/services/docker/docker-engine.service', () => ({
  __esModule: true,
  default: { getImageLabel: jest.fn(), buildImage: jest.fn() },
}));

const HASH = createHash('sha256').update('Dockerfile').update('FROM docker').digest('hex');

describe('SandboxImageService - ensure', () => {
  beforeEach(() => {
    jest.mocked(readdir).mockResolvedValue(['Dockerfile'] as never);
    jest.mocked(readFile).mockResolvedValue(Buffer.from('FROM docker'));
  });

  it.each([
    ['the server does not have the image', null],
    ['it was built from other files', 'another-hash'],
  ])('should build when %s', async (_name, label) => {
    jest.mocked(dockerEngine.getImageLabel).mockResolvedValueOnce(label);

    await sandboxImageService.ensure();

    expect(dockerEngine.buildImage).toHaveBeenCalledWith(
      '/app/sandbox-image',
      'sandbox:test',
      `sandbox-deployer.image-hash=${HASH}`,
      30 * 60_000
    );
  });

  it.each([
    ['it was built from the same files', HASH],
    ['someone else built it', ''],
  ])('should build nothing when %s', async (_name, label) => {
    jest.mocked(dockerEngine.getImageLabel).mockResolvedValueOnce(label);

    await sandboxImageService.ensure();

    expect(dockerEngine.buildImage).not.toHaveBeenCalled();
  });

  it('should build once for callers that ask at the same time', async () => {
    jest.mocked(dockerEngine.getImageLabel).mockResolvedValue(null);

    await Promise.all([sandboxImageService.ensure(), sandboxImageService.ensure()]);

    expect(dockerEngine.buildImage).toHaveBeenCalledTimes(1);
  });

  it('should try again after a failure', async () => {
    jest.mocked(dockerEngine.getImageLabel).mockResolvedValue(null);
    jest.mocked(dockerEngine.buildImage).mockRejectedValueOnce(new Error('no network'));

    await expect(sandboxImageService.ensure()).rejects.toThrow('no network');
    await expect(sandboxImageService.ensure()).resolves.toBeUndefined();
  });
});
