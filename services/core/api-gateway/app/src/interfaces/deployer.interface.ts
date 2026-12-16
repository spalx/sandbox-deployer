export interface Branches {
  default_branch: string;
  branches: { name: string; commit: string }[];
}

export interface DataSets {
  data_sets: { name: string; title: string; description: string }[];
}

export interface CreateSandboxInput {
  owner: { id: string; name: string };
  branch?: string;
  is_public: boolean;
  data_set?: string | null;
}

export interface DeploySandboxInput {
  branch?: string;
  // Left out to keep the sandbox's own, and null for an empty start.
  data_set?: string | null;
}

export interface DeploymentLog {
  deployment_id: string;
  parts: { sequence: number; text: string }[];
}

export interface SandboxAccess {
  allowed: boolean;
  sandbox_id: string | null;
}
