import { setTimeout as sleep } from 'timers/promises';
import { logger } from '@spalx/common-loggers-pkg';

import { errorMessage } from '@/common/error-message';
import { sandboxName } from '@/common/sandbox-address';
import sandboxConfig from '@/config/sandbox.config';
import { PROXY_RELOAD_ATTEMPTS, PROXY_RELOAD_RETRY_DELAY_MS, PROXY_RELOAD_SIGNAL } from '@/constants/proxy.constants';
import SandboxEntity from '@/entities/sandbox.entity';
import dockerEngine from '@/services/docker/docker-engine.service';

class ReverseProxyService {
  // The proxy loses its sandbox networks whenever its container is recreated.
  async connect(sandboxes: SandboxEntity[]): Promise<void> {
    if (!sandboxes.length) {
      return;
    }

    const proxies = await dockerEngine.findContainers(sandboxConfig.proxy_container_label);
    if (!proxies.length) {
      logger.warn('No reverse proxy is running, so no sandbox can be opened', {
        label: sandboxConfig.proxy_container_label,
      });
    }
    for (const proxy of proxies) {
      const connected = await dockerEngine.getContainerNetworks(proxy);
      const missing = sandboxes.map(({ slug }) => sandboxName(slug)).filter((name) => !connected.includes(name));
      for (const name of missing) {
        await dockerEngine.connectNetwork(name, proxy);
      }
    }
  }

  // The proxy checks a visitor only when a connection opens, so a web socket outlives a withdrawn access until it is
  // closed. Never throws: the withdrawal itself has already taken effect for every new connection.
  async closeConnections(): Promise<void> {
    for (let attempt = 1; attempt <= PROXY_RELOAD_ATTEMPTS; attempt += 1) {
      try {
        const proxies = await dockerEngine.findContainers(sandboxConfig.proxy_container_label);
        await Promise.all(proxies.map((proxy) => dockerEngine.signalContainer(proxy, PROXY_RELOAD_SIGNAL)));
        return;
      } catch (error) {
        logger.error("The reverse proxy's open connections could not be closed", {
          attempt: `${attempt} of ${PROXY_RELOAD_ATTEMPTS}`,
          error: errorMessage(error),
        });
      }
      if (attempt < PROXY_RELOAD_ATTEMPTS) {
        await sleep(PROXY_RELOAD_RETRY_DELAY_MS);
      }
    }
  }
}

export default new ReverseProxyService();
