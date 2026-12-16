export interface DeploymentLogPartDTO {
  sequence: number;
  text: string;
}

export interface DeploymentLogDTO {
  deployment_id: string;
  parts: DeploymentLogPartDTO[];
}

export interface AppendedLogDTO {
  sandbox_id: string;
  owner_id: string;
  is_public: boolean;
  deployment_id: string;
  sequence: number;
  text: string;
}
