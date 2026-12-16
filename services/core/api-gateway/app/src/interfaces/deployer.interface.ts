export interface Branches {
  default_branch: string;
  branches: { name: string; commit: string }[];
}

export interface CreateSandboxInput {
  owner: { id: string; name: string };
  branch?: string;
  is_public: boolean;
}

export interface DeploymentLog {
  deployment_id: string;
  parts: { sequence: number; text: string }[];
}

export interface SandboxAccess {
  allowed: boolean;
  sandbox_id: string | null;
}
