import { constants } from 'fs';
import { access } from 'fs/promises';

import dockerEngine from '@/services/docker/docker-engine.service';
import repositoryCredentialService from '@/services/git/repository-credential.service';
import startupCheckService from './startup-check.service';

jest.mock('fs/promises', () => ({ access: jest.fn() }));
jest.mock('@/services/docker/docker-engine.service');
jest.mock('@/services/git/repository-credential.service');

describe('StartupCheckService - run', () => {
  beforeEach(() => {
    jest
      .mocked(dockerEngine.getInfo)
      .mockResolvedValue({ cpus: 4, memory_bytes: 1, runtimes: ['runc', 'sysbox-runc'] });
  });

  it('should accept an executable recipe, a readable credential and an installed runtime', async () => {
    await expect(startupCheckService.run()).resolves.toBeUndefined();
    expect(access).toHaveBeenCalledWith('/recipe/deploy.sh', constants.X_OK);
  });

  it('should refuse a missing recipe and name its setting', async () => {
    jest.mocked(access).mockRejectedValueOnce(new Error('ENOENT'));

    await expect(startupCheckService.run()).rejects.toThrow('SANDBOX_RECIPE_DIR has no executable deploy.sh');
  });

  it('should refuse a credential it cannot read', async () => {
    jest.mocked(repositoryCredentialService.read).mockRejectedValueOnce(new Error('is empty'));

    await expect(startupCheckService.run()).rejects.toThrow('is empty');
  });

  it('should refuse a runtime the server does not have', async () => {
    jest.mocked(dockerEngine.getInfo).mockResolvedValue({ cpus: 4, memory_bytes: 1, runtimes: ['runc'] });

    await expect(startupCheckService.run()).rejects.toThrow(
      'SANDBOX_CONTAINER_RUNTIME is sysbox-runc, which this server does not have. It has: runc'
    );
  });
});
