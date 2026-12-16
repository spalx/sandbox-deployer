import { SandboxStatus } from '@/constants/sandbox.constants';

export interface SandboxDTO {
  id: string;
  slug: string;
  url: string;
  owner: { id: string; name: string };
  branch: string;
  commit: string | null;
  is_public: boolean;
  data_set: string | null;
  status: SandboxStatus;
  status_reason: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface RemovedSandboxDTO {
  id: string;
  owner_id: string;
  is_public: boolean;
}

export interface SandboxAccessDTO {
  allowed: boolean;
  sandbox_id: string | null;
}
