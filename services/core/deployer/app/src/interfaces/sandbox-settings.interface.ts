import { RepositoryCredentialKind } from '@/constants/repository.constants';

export interface SandboxSettings {
  repository_url: string;
  repository_credential: RepositoryCredentialKind | null;
  recipe_dir: string;
  data_dir: string | null;
  domain: string;
  url_scheme: 'http' | 'https';
  url_port: number | null;
  max_count: number;
  cpus: number;
  memory_mb: number;
  disk_gb: number;
  cpu_overcommit: number;
  reserved_cpus: number;
  reserved_memory_mb: number;
  reserved_disk_gb: number;
  deploy_timeout_minutes: number;
  deploy_concurrency: number;
  container_runtime: string;
  allow_privileged: boolean;
  image: string;
  proxy_container_label: string;
}
