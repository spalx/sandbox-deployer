import { statfs } from 'fs/promises';

import { calculateSpots } from '@/common/spots';
import sandboxConfig from '@/config/sandbox.config';
import { DISK_PROBE_DIR } from '@/constants/container-path.constants';
import { CapacityDTO } from '@/dto/capacity.dto';
import { ServerResources } from '@/interfaces/capacity.interface';
import sandboxRepository from '@/repositories/sandbox.repository';
import dockerEngine from '@/services/docker/docker-engine.service';

const BYTES_PER_MB = 1_024 ** 2;
const BYTES_PER_GB = 1_024 ** 3;

class CapacityService {
  async getCapacity(): Promise<CapacityDTO> {
    const [spots, used] = await Promise.all([this.getSpots(), sandboxRepository.count()]);
    return {
      total: spots.total,
      used,
      free: Math.max(0, spots.total - used),
      maximum: sandboxConfig.max_count,
      limited_by: spots.limited_by,
      per_sandbox: {
        cpus: sandboxConfig.cpus,
        memory_mb: sandboxConfig.memory_mb,
        disk_gb: sandboxConfig.disk_gb,
      },
    };
  }

  async getSpots(): Promise<Pick<CapacityDTO, 'total' | 'limited_by'>> {
    return calculateSpots(sandboxConfig, await this.measureServer());
  }

  // The disk's whole size, not its free space: that already lacks what existing sandboxes use.
  private async measureServer(): Promise<ServerResources> {
    const [engine, disk] = await Promise.all([dockerEngine.getInfo(), statfs(DISK_PROBE_DIR)]);
    return {
      cpus: engine.cpus,
      memory_mb: engine.memory_bytes / BYTES_PER_MB,
      disk_gb: (disk.blocks * disk.bsize) / BYTES_PER_GB,
    };
  }
}

export default new CapacityService();
