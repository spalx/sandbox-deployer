import { generateKeyPairSync } from 'crypto';

// A key pair made for each run: a test that starts the app needs a valid key, and none is ever committed.
const transportKey = generateKeyPairSync('ed25519');
const transportPublicKey = transportKey.publicKey
  .export({ format: 'der', type: 'spki' })
  .subarray(12)
  .toString('base64');

// Runs before any module loads, because the config files read process.env on import. Values already
// set are kept.
const TEST_ENV: Record<string, string> = {
  NODE_ENV: 'test',
  PORT: '3099',
  HOST: 'service-discovery',
  REDIS_HOST: 'redis.invalid',
  REDIS_PORT: '6379',
  SERVICE_EXPIRATION_TTL: '35',
  TRANSPORT_PRIVATE_KEY: transportKey.privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64'),
  TRANSPORT_TRUSTED_KEYS: `api-gateway:${transportPublicKey}`,
};

for (const [name, value] of Object.entries(TEST_ENV)) {
  process.env[name] ??= value;
}
