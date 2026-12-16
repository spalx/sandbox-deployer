import { DeregisterServiceDTO } from '@spalx/service-discovery-pkg';
import { ActionContext, CorrelatedMessage } from '@spalx/transport-pkg';

import BaseCommand from '@/commands/base.command';
import serviceDiscoveryController from '@/controllers/service-discovery.controller';

export default class DeregisterServiceCommand extends BaseCommand {
  async execute(req: CorrelatedMessage<DeregisterServiceDTO>, context?: ActionContext): Promise<void> {
    await serviceDiscoveryController.deregisterService(req, context?.caller);
  }
}
