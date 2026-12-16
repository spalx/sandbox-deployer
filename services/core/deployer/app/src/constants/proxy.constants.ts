// nginx then starts new workers, and the old ones close every connection they still hold.
export const PROXY_RELOAD_SIGNAL = 'HUP';
export const PROXY_RELOAD_ATTEMPTS = 2;
export const PROXY_RELOAD_RETRY_DELAY_MS = 1_000;
