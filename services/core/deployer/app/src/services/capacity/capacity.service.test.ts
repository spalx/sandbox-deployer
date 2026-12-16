import { statfs } from 'fs/promises';

import sandboxRepository from '@/repositories/sandbox.repository';
import dockerEngine from '@/services/docker/docker-engine.service';
import capacityService from './capacity.service';

jest.mock('fs/promises', () => ({ statfs: jest.fn() }));
jest.mock('@/repositories/sandbox.repository', () => ({ __esModule: true, default: { count: jest.fn() } }));
jest.mock('@/services/docker/docker-engine.service', () => ({ __esModule: true, default: { getInfo: jest.fn() } }));

const GB = 1_024 ** 3;

describe('CapacityService - getCapacity', () => {
  beforeEach(() => {
    jest.mocked(dockerEngine.getInfo).mockResolvedValue({ cpus: 16, memory_bytes: 64 * GB, runtimes: [] });
    jest.mocked(statfs).mockResolvedValue({ blocks: 500, bsize: GB, bfree: 1, bavail: 1 } as never);
    jest.mocked(sandboxRepository.count).mockResolvedValue(1);
  });

  it('should count the spots, the used ones and what each gets', async () => {
    await expect(capacityService.getCapacity()).resolves.toEqual({
      total: 3,
      used: 1,
      free: 2,
      maximum: 3,
      limited_by: 'maximum',
      per_sandbox: { cpus: 2, memory_mb: 4_096, disk_gb: 20 },
    });
  });

  it('should measure the whole disk, so what existing sandboxes use is not counted twice', async () => {
    jest.mocked(statfs).mockResolvedValue({ blocks: 50, bsize: GB, bfree: 5, bavail: 5 } as never);

    await expect(capacityService.getCapacity()).resolves.toMatchObject({ total: 2, limited_by: 'disk' });
    expect(statfs).toHaveBeenCalledWith('/disk-probe');
  });

  it('should have no free spot, rather than a negative number, when the server got smaller', async () => {
    jest.mocked(dockerEngine.getInfo).mockResolvedValue({ cpus: 16, memory_bytes: 6 * GB, runtimes: [] });
    jest.mocked(sandboxRepository.count).mockResolvedValue(3);

    await expect(capacityService.getCapacity()).resolves.toMatchObject({
      total: 1,
      used: 3,
      free: 0,
      limited_by: 'memory',
    });
  });
});
