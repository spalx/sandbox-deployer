export interface BranchDTO {
  name: string;
  commit: string;
}

export interface BranchesDTO {
  default_branch: string;
  branches: BranchDTO[];
}
