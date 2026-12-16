import { AuditAction } from '@/common/constants/audit.constants';
import { SANDBOX_ENTER_PATH } from '@/common/constants/sandbox-access.constants';
import { ConflictError } from '@/common/errors/conflict.error';
import { toSandboxView } from '@/common/sandbox-view';
import { CreateSandboxDTO, DeploySandboxDTO } from '@/dto/sandbox.dto';
import { Branches, DataSets, DeploymentLog } from '@/interfaces/deployer.interface';
import { Capacity, Sandbox, SandboxView } from '@/interfaces/sandbox.interface';
import { User } from '@/interfaces/user.interface';
import auditLogService from '@/services/audit-log/audit-log.service';
import deployerService from '@/services/deployer/deployer.service';
import sandboxAccessService from '@/services/sandbox/sandbox-access.service';
import sandboxTicketService from '@/services/sandbox/sandbox-ticket.service';
import visibleSandboxesService from '@/services/sandbox/visible-sandboxes.service';

// Who may do what with a sandbox is the deployer's decision; its refusals pass through with their status.
class SandboxService {
  getCapacity(): Promise<Capacity> {
    return deployerService.getCapacity();
  }

  getBranches(): Promise<Branches> {
    return deployerService.getBranches();
  }

  getDataSets(): Promise<DataSets> {
    return deployerService.getDataSets();
  }

  async list(user: User): Promise<SandboxView[]> {
    const sandboxes = await deployerService.getSandboxes(user.id);
    visibleSandboxesService.note(...sandboxes);
    return sandboxes.map((sandbox) => toSandboxView(sandbox, user.id));
  }

  async get(id: string, user: User): Promise<SandboxView> {
    return this.show(await deployerService.getSandbox(id, user.id), user);
  }

  getLog(id: string, user: User, after?: number): Promise<DeploymentLog> {
    return deployerService.getDeploymentLog(id, user.id, after);
  }

  async create({ branch, is_public, data_sets }: CreateSandboxDTO, user: User): Promise<SandboxView> {
    const sandbox = await deployerService.createSandbox({
      owner: { id: user.id, name: user.name },
      branch,
      is_public,
      data_sets,
    });
    this.audit(AuditAction.CreateSandbox, sandbox, user, { branch: sandbox.branch, is_public: sandbox.is_public });
    return this.show(sandbox, user);
  }

  async deploy(id: string, user: User, data: DeploySandboxDTO): Promise<SandboxView> {
    const sandbox = await deployerService.deploySandbox(id, user.id, data);
    sandboxAccessService.forget(sandbox);
    this.audit(AuditAction.SwitchSandbox, sandbox, user, { branch: sandbox.branch });
    return this.show(sandbox, user);
  }

  async changeVisibility(id: string, user: User, isPublic: boolean): Promise<SandboxView> {
    if (!isPublic) {
      // Noted while it is still visible, so others are told it is gone even right after this gateway restarted.
      visibleSandboxesService.note(await deployerService.getSandbox(id, user.id));
    }
    const sandbox = await deployerService.updateSandbox(id, user.id, isPublic);
    sandboxAccessService.forget(sandbox);
    this.audit(AuditAction.ShareSandbox, sandbox, user, { is_public: sandbox.is_public });
    return this.show(sandbox, user);
  }

  async destroy(id: string, user: User): Promise<SandboxView> {
    const sandbox = await deployerService.destroySandbox(id, user.id);
    sandboxAccessService.forget(sandbox);
    this.audit(AuditAction.DestroySandbox, sandbox, user);
    return this.show(sandbox, user);
  }

  // The address that lets this user in, once and for a short time.
  async open(id: string, user: User): Promise<string> {
    const sandbox = await deployerService.getSandbox(id, user.id);
    if (sandbox.status !== 'running') {
      throw new ConflictError('The sandbox is not running');
    }

    const url = new URL(SANDBOX_ENTER_PATH, sandbox.url);
    const ticket = await sandboxTicketService.issue({
      userId: user.id,
      slug: sandbox.slug,
      isHttps: url.protocol === 'https:',
    });
    url.searchParams.set('ticket', ticket);

    this.audit(AuditAction.OpenSandbox, sandbox, user);
    return url.toString();
  }

  private show(sandbox: Sandbox, user: User): SandboxView {
    visibleSandboxesService.note(sandbox);
    return toSandboxView(sandbox, user.id);
  }

  private audit(action: AuditAction, sandbox: Sandbox, user: User, details?: Record<string, unknown>): void {
    auditLogService.record({ action, author: user, targetId: sandbox.id, details });
  }
}

export default new SandboxService();
