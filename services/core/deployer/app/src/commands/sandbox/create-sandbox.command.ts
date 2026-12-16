import { CorrelatedMessage } from '@spalx/transport-pkg';

import BaseCommand from '@/commands/base.command';
import sandboxController from '@/controllers/sandbox.controller';
import { SandboxDTO } from '@/dto/sandbox.dto';

export default class CreateSandboxCommand extends BaseCommand {
  async execute(req: CorrelatedMessage): Promise<SandboxDTO> {
    return await sandboxController.createSandbox(req);
  }
}
