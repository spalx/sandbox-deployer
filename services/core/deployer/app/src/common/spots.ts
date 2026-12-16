import { CapacityDTO } from '@/dto/capacity.dto';
import { ServerResources } from '@/interfaces/capacity.interface';
import { SandboxSettings } from '@/interfaces/sandbox-settings.interface';

// Keeps a quotient such as 2.9999999999999996 from losing a spot to floating-point rounding.
const ROUNDING_ALLOWANCE = 1e-9;

function fit(available: number, perSandbox: number): number {
  return Math.max(0, Math.floor(available / perSandbox + ROUNDING_ALLOWANCE));
}

export function calculateSpots(
  settings: SandboxSettings,
  server: ServerResources
): Pick<CapacityDTO, 'total' | 'limited_by'> {
  const cpus = (server.cpus - settings.reserved_cpus) * settings.cpu_overcommit;
  const limits: [CapacityDTO['limited_by'], number][] = [
    ['maximum', settings.max_count],
    // Docker refuses a container more CPUs than the server has, however many overcommitting adds.
    ['cpu', settings.cpus > server.cpus ? 0 : fit(cpus, settings.cpus)],
    ['memory', fit(server.memory_mb - settings.reserved_memory_mb, settings.memory_mb)],
    ['disk', fit(server.disk_gb - settings.reserved_disk_gb, settings.disk_gb)],
  ];
  const [limitedBy, total] = limits.reduce((lowest, limit) => (limit[1] < lowest[1] ? limit : lowest));
  return { total, limited_by: limitedBy };
}
