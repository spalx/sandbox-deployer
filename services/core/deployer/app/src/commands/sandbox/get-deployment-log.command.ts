import { CorrelatedMessage } from '@spalx/transport-pkg';

import BaseCommand from '@/commands/base.command';
import sandboxController from '@/controllers/sandbox.controller';
import { DeploymentLogDTO } from '@/dto/deployment-log.dto';

export default class GetDeploymentLogCommand extends BaseCommand {
  async execute(req: CorrelatedMessage): Promise<DeploymentLogDTO> {
    return await sandboxController.getDeploymentLog(req);
  }
}
