import { IAppPkg, AppRunPriority } from '@spalx/app-life-cycle-pkg';
import { transportService, TransportAdapterName, CorrelatedMessage, ActionContext } from '@spalx/transport-pkg';
import { HTTPTransportAdapter } from '@spalx/http-transport-adapter';
import { ServiceDiscoveryAction } from '@spalx/service-discovery-pkg';

import appConfig from '@/config/app.config';
import { ACTION_CALLERS, transportSigningOptions } from '@/config/transport.config';
import BaseCommand from '@/commands/base.command';
import {
  GetServiceCommand,
  RegisterServiceCommand,
  DeregisterServiceCommand,
  ServiceHeartbeatCommand,
} from '@/commands/service-discovery';

const SERVICE_DISCOVERY_NAME = 'service-discovery';

class App implements IAppPkg {
  private httpTransportAdapter: HTTPTransportAdapter;

  constructor() {
    this.httpTransportAdapter = new HTTPTransportAdapter(
      appConfig.app.port,
      transportSigningOptions(SERVICE_DISCOVERY_NAME)
    );

    transportService.registerTransport(TransportAdapterName.HTTP, this.httpTransportAdapter);

    this.setActionHandlers();
  }

  getPriority(): number {
    return AppRunPriority.High;
  }

  getName(): string {
    return 'service-discovery';
  }

  getDependencies(): IAppPkg[] {
    return [transportService, this.httpTransportAdapter];
  }

  private setActionHandlers() {
    this.setActionHandler(ServiceDiscoveryAction.GetService, new GetServiceCommand());
    this.setActionHandler(ServiceDiscoveryAction.RegisterService, new RegisterServiceCommand(), false);
    this.setActionHandler(ServiceDiscoveryAction.DeregisterService, new DeregisterServiceCommand(), false);
    this.setActionHandler(ServiceDiscoveryAction.ServiceHeartbeat, new ServiceHeartbeatCommand(), false);
  }

  private setActionHandler(action: string, cmd: BaseCommand, returns = true): void {
    transportService.setActionHandler(
      action,
      async (req: CorrelatedMessage, context?: ActionContext) => {
        const res = await cmd.execute(req, context);
        return returns ? (res as object) : {};
      },
      ACTION_CALLERS
    );
  }
}

export default new App();
