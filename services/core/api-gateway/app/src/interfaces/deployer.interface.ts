export interface Branches {
  default_branch: string;
  branches: { name: string; commit: string }[];
}

export interface DataSets {
  data_sets: { name: string; title: string; description: string; requires: string[] }[];
}

export interface CreateSandboxInput {
  owner: { id: string; name: string };
  branch?: string;
  is_public: boolean;
  data_sets?: string[];
}

export interface DeploySandboxInput {
  branch?: string;
  // Left out to keep the sandbox's own.
  data_sets?: string[];
}

export interface DeploymentLog {
  deployment_id: string;
  parts: { sequence: number; text: string }[];
}

export interface SandboxAccess {
  allowed: boolean;
  sandbox_id: string | null;
}
