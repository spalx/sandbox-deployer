import { AppRunPriority, IAppPkg } from '@spalx/app-life-cycle-pkg';
import { logger } from '@spalx/common-loggers-pkg';
import { serviceDiscoveryService } from '@spalx/service-discovery-pkg';
import { transportService } from '@spalx/transport-pkg';

import { DEPENDENCY_RETRY_MS } from '@/common/constants/dependency.constants';
import { DependencyClientState } from '@/interfaces/dependency-connector.interface';

// Starts the clients of the services the gateway calls. Each looks its service up once, in its init(), and that fails
// while the service is not registered. Such a client is tried again in the background, and the gateway serves meanwhile.
export class DependencyConnector implements IAppPkg {
  private readonly states = new Map<IAppPkg, DependencyClientState>();
  private stopped = false;

  constructor(private readonly clients: IAppPkg[]) {
    for (const client of clients) {
      const { promise, resolve }: PromiseWithResolvers<void> = Promise.withResolvers();
      this.states.set(client, { whenConnected: promise, markConnected: resolve, retry: null });
    }
  }

  async init(): Promise<void> {
    await Promise.all(this.clients.map((client) => this.connect(client, true)));
  }

  async shutdown(): Promise<void> {
    this.stopped = true;
    for (const state of this.states.values()) {
      if (state.retry) {
        clearTimeout(state.retry);
        state.retry = null;
      }
    }
  }

  // Resolves once the client has connected, at once if it already has.
  whenConnected(client: IAppPkg): Promise<void> {
    return this.state(client).whenConnected;
  }

  getName(): string {
    return 'service-dependencies';
  }

  getPriority(): number {
    return AppRunPriority.Medium;
  }

  getDependencies(): IAppPkg[] {
    return [transportService, serviceDiscoveryService];
  }

  private state(client: IAppPkg): DependencyClientState {
    const state = this.states.get(client);
    if (!state) {
      throw new Error(`${client.getName()} is not a dependency of this connector`);
    }
    return state;
  }

  private async connect(client: IAppPkg, atStart: boolean): Promise<void> {
    const state = this.state(client);
    state.retry = null;

    try {
      await client.init?.();
    } catch (error) {
      if (atStart) {
        logger.warn('Not connected to a service; connecting in the background', {
          service: client.getName(),
          error: error instanceof Error ? error.message : String(error),
        });
      }
      if (!this.stopped) {
        state.retry = setTimeout(() => void this.connect(client, false), DEPENDENCY_RETRY_MS);
      }
      return;
    }

    state.markConnected();
    if (!atStart) {
      logger.info('Connected to a service', { service: client.getName() });
    }
  }
}
