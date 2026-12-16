export enum AuditAction {
  SignIn = 'user.signIn',
  CreateUser = 'user.create',
  DeleteUser = 'user.delete',
  CreateSandbox = 'sandbox.create',
  SwitchSandbox = 'sandbox.switch',
  ShareSandbox = 'sandbox.share',
  OpenSandbox = 'sandbox.open',
  DestroySandbox = 'sandbox.destroy',
}
