import { CorrelatedMessage } from '@spalx/transport-pkg';

import BaseCommand from '@/commands/base.command';
import sandboxController from '@/controllers/sandbox.controller';
import { SandboxDTO } from '@/dto/sandbox.dto';

export default class GetSandboxesCommand extends BaseCommand {
  async execute(req: CorrelatedMessage): Promise<{ results: SandboxDTO[] }> {
    return await sandboxController.getSandboxes(req);
  }
}
