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
  DidChangeSandbox = 'deployer.didChangeSandbox',
  DidRemoveSandbox = 'deployer.didRemoveSandbox',
  DidChangeCapacity = 'deployer.didChangeCapacity',
  DidAppendLog = 'deployer.didAppendLog',
}

// The transport refuses to broadcast any action missing from this list.
export const BROADCAST_ACTIONS: DeployerAction[] = [
  DeployerAction.DidChangeSandbox,
  DeployerAction.DidRemoveSandbox,
  DeployerAction.DidChangeCapacity,
  DeployerAction.DidAppendLog,
];
