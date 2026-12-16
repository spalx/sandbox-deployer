import { CorrelatedMessage } from '@spalx/transport-pkg';

import BaseCommand from '@/commands/base.command';
import sandboxController from '@/controllers/sandbox.controller';
import { SandboxAccessDTO } from '@/dto/sandbox.dto';

export default class CheckAccessCommand extends BaseCommand {
  async execute(req: CorrelatedMessage): Promise<SandboxAccessDTO> {
    return await sandboxController.checkAccess(req);
  }
}
