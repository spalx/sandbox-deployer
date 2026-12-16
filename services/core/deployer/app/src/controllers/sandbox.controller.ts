import { CorrelatedMessage } from '@spalx/transport-pkg';

import { DeploymentLogDTO } from '@/dto/deployment-log.dto';
import { SandboxAccessDTO, SandboxDTO } from '@/dto/sandbox.dto';
import sandboxService from '@/services/sandbox/sandbox.service';
import {
  checkAccessSchema,
  createSandboxSchema,
  deploySandboxSchema,
  destroyUserSandboxesSchema,
  getDeploymentLogSchema,
  sandboxSchema,
  updateSandboxSchema,
  viewerSchema,
} from '@/validators/sandbox-request.schema';

class SandboxController {
  async getSandboxes(req: CorrelatedMessage): Promise<{ results: SandboxDTO[] }> {
    return { results: await sandboxService.list(viewerSchema.parse(req.data).viewer_id) };
  }

  async getSandbox(req: CorrelatedMessage): Promise<SandboxDTO> {
    return await sandboxService.get(sandboxSchema.parse(req.data));
  }

  async createSandbox(req: CorrelatedMessage): Promise<SandboxDTO> {
    return await sandboxService.create(createSandboxSchema.parse(req.data));
  }

  async deploySandbox(req: CorrelatedMessage): Promise<SandboxDTO> {
    return await sandboxService.deploy(deploySandboxSchema.parse(req.data));
  }

  async updateSandbox(req: CorrelatedMessage): Promise<SandboxDTO> {
    return await sandboxService.update(updateSandboxSchema.parse(req.data));
  }

  async destroySandbox(req: CorrelatedMessage): Promise<SandboxDTO> {
    return await sandboxService.destroy(sandboxSchema.parse(req.data));
  }

  async destroyUserSandboxes(req: CorrelatedMessage): Promise<{ count: number }> {
    return { count: await sandboxService.destroyAllOf(destroyUserSandboxesSchema.parse(req.data).owner_id) };
  }

  async getDeploymentLog(req: CorrelatedMessage): Promise<DeploymentLogDTO> {
    return await sandboxService.getLog(getDeploymentLogSchema.parse(req.data));
  }

  async checkAccess(req: CorrelatedMessage): Promise<SandboxAccessDTO> {
    const { slug, viewer_id: viewerId } = checkAccessSchema.parse(req.data);
    return await sandboxService.checkAccess(slug, viewerId);
  }
}

export default new SandboxController();
