export type SandboxStatus = 'queued' | 'deploying' | 'running' | 'failed' | 'destroying';

export interface ISandbox {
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
  is_owner: boolean;
}

export interface IBranch {
  name: string;
  commit: string;
}

export interface IBranches {
  default_branch: string;
  branches: IBranch[];
}

export interface IDataSet {
  name: string;
  title: string;
  description: string;
}

export interface ICreateSandbox {
  branch?: string;
  is_public?: boolean;
  data_set?: string | null;
}

export interface IDeploySandbox {
  // Without one, the current branch is deployed at its latest commit.
  branch?: string;
  // Without one, the sandbox keeps its own. null is an empty start.
  data_set?: string | null;
}

export interface ILogPart {
  sequence: number;
  text: string;
}

export interface IDeploymentLog {
  deployment_id: string;
  parts: ILogPart[];
}

export interface ILogEvent extends ILogPart {
  sandbox_id: string;
  deployment_id: string;
}
