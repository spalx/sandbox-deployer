export const DEPLOYER_SERVICE_NAME = 'deployer';

export enum DeployerAction {
  GetCapacity = 'deployer.getCapacity',
  GetBranches = 'deployer.getBranches',
  GetDataSets = 'deployer.getDataSets',
  GetSandboxes = 'deployer.getSandboxes',
  GetSandbox = 'deployer.getSandbox',
  CreateSandbox = 'deployer.createSandbox',
  DeploySandbox = 'deployer.deploySandbox',
  UpdateSandbox = 'deployer.updateSandbox',
  DestroySandbox = 'deployer.destroySandbox',
  DestroyUserSandboxes = 'deployer.destroyUserSandboxes',
  GetDeploymentLog = 'deployer.getDeploymentLog',
  CheckAccess = 'deployer.checkAccess',
}

export enum DeployerEvent {
  DidChangeSandbox = 'deployer.didChangeSandbox',
  DidRemoveSandbox = 'deployer.didRemoveSandbox',
  DidChangeCapacity = 'deployer.didChangeCapacity',
  DidAppendLog = 'deployer.didAppendLog',
}

// Some actions ask the repository's host, which takes seconds.
export const DEPLOYER_TIMEOUT_MS = 30_000;
// A visitor's page waits for this one.
export const DEPLOYER_ACCESS_TIMEOUT_MS = 5_000;
