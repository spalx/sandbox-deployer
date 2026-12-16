export interface CapacityDTO {
  total: number;
  used: number;
  free: number;
  maximum: number;
  limited_by: 'maximum' | 'cpu' | 'memory' | 'disk';
  per_sandbox: { cpus: number; memory_mb: number; disk_gb: number };
}
