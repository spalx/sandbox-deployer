import { CorrelatedMessage } from '@spalx/transport-pkg';

import BaseCommand from '@/commands/base.command';
import sandboxController from '@/controllers/sandbox.controller';

export default class DestroyUserSandboxesCommand extends BaseCommand {
  async execute(req: CorrelatedMessage): Promise<{ count: number }> {
    return await sandboxController.destroyUserSandboxes(req);
  }
}
