export interface SandboxOwner {
  id: string;
  name: string;
}

export interface CreateSandboxInput {
  owner: SandboxOwner;
  branch?: string;
  is_public: boolean;
  data_set: string | null;
}

export interface NewSandbox {
  owner: SandboxOwner;
  branch: string;
  commit: string;
  is_public: boolean;
  data_set: string | null;
}

export interface SandboxRequest {
  id: string;
  viewer_id: string;
}

export interface DeploySandboxInput extends SandboxRequest {
  branch?: string;
  // Left out to keep the sandbox's own, and null for an empty start.
  data_set?: string | null;
}

export interface UpdateSandboxInput extends SandboxRequest {
  is_public: boolean;
}

export interface GetDeploymentLogInput extends SandboxRequest {
  after?: number;
}
