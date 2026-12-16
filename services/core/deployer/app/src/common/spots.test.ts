import { loadSandboxSettings } from '@/config/sandbox-settings';
import { SandboxSettings } from '@/interfaces/sandbox-settings.interface';
import { calculateSpots } from './spots';

// 2 CPUs twice over, 4096 MB and 20 GB for each of at most 3; 1 CPU, 2048 MB and 10 GB kept back.
const settings = loadSandboxSettings();
const LARGE = { cpus: 16, memory_mb: 65_536, disk_gb: 500 };

describe('calculateSpots', () => {
  it('should give the maximum when the server could hold more', () => {
    expect(calculateSpots(settings, LARGE)).toEqual({ total: 3, limited_by: 'maximum' });
  });

  it.each([
    ['cpu', { ...LARGE, cpus: 3 }, 2],
    ['memory', { ...LARGE, memory_mb: 2_048 + 2 * 4_096 - 1 }, 1],
    ['disk', { ...LARGE, disk_gb: 50 }, 2],
  ])('should give fewer when %s is short', (resource, server, total) => {
    expect(calculateSpots(settings, server)).toEqual({ total, limited_by: resource });
  });

  it('should name the maximum when a resource allows exactly as many', () => {
    expect(calculateSpots(settings, { ...LARGE, memory_mb: 2_048 + 3 * 4_096 })).toEqual({
      total: 3,
      limited_by: 'maximum',
    });
  });

  it('should give none when the reserve takes more than the server has', () => {
    expect(calculateSpots(settings, { ...LARGE, memory_mb: 1_024 })).toEqual({ total: 0, limited_by: 'memory' });
  });

  it('should give none when one sandbox needs more CPUs than the server has', () => {
    const generous: SandboxSettings = { ...settings, cpus: 4, cpu_overcommit: 8 };

    expect(calculateSpots(generous, { ...LARGE, cpus: 2 })).toEqual({ total: 0, limited_by: 'cpu' });
  });

  it('should not lose a spot to floating-point rounding', () => {
    const fractional: SandboxSettings = { ...settings, cpus: 0.1, cpu_overcommit: 1, reserved_cpus: 0.7 };

    expect(calculateSpots(fractional, { ...LARGE, cpus: 1 })).toEqual({ total: 3, limited_by: 'maximum' });
  });
});
