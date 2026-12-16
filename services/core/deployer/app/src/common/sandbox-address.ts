import sandboxConfig from '@/config/sandbox.config';
import { SANDBOX_NAME_PREFIX } from '@/constants/sandbox.constants';

// The name of the sandbox's container, network, network interface and volume, and the first label of its address.
export function sandboxName(slug: string): string {
  return `${SANDBOX_NAME_PREFIX}${slug}`;
}

export function sandboxHost(slug: string): string {
  return `${sandboxName(slug)}.${sandboxConfig.domain}`;
}

export function sandboxUrl(slug: string): string {
  const port = sandboxConfig.url_port === null ? '' : `:${sandboxConfig.url_port}`;
  return `${sandboxConfig.url_scheme}://${sandboxHost(slug)}${port}`;
}
