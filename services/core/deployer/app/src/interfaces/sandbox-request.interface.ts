export interface SandboxOwner {
  id: string;
  name: string;
}

export interface CreateSandboxInput {
  owner: SandboxOwner;
  branch?: string;
  is_public: boolean;
}

export interface NewSandbox {
  owner: SandboxOwner;
  branch: string;
  commit: string;
  is_public: boolean;
}

export interface SandboxRequest {
  id: string;
  viewer_id: string;
}

export interface DeploySandboxInput extends SandboxRequest {
  branch?: string;
}

export interface UpdateSandboxInput extends SandboxRequest {
  is_public: boolean;
}

export interface GetDeploymentLogInput extends SandboxRequest {
  after?: number;
}
