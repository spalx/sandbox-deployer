import { generateKeyPairSync } from 'crypto';

// A key pair made for each run: a test that starts the app needs a valid key, and none is ever committed.
const transportKey = generateKeyPairSync('ed25519');
const transportPublicKey = transportKey.publicKey
  .export({ format: 'der', type: 'spki' })
  .subarray(12)
  .toString('base64');

// Runs before any module loads, because the config files read process.env on import. Values already
// set are kept, so the integration global setup can supply the real database connection.
const TEST_ENV: Record<string, string> = {
  NODE_ENV: 'test',
  TZ: 'America/New_York',
  PORT: '3080',
  HOST: 'deployer',
  DB_HOST: 'localhost',
  DB_USER: 'test',
  DB_PASSWORD: 'test',
  DB_NAME: 'deployer-test',
  BULL_DB_HOST: 'bull-db.invalid',
  BULL_DB_PORT: '6379',
  KAFKA_PASSWORD: 'example-kafka-password',
  SANDBOX_REPO_URL: 'https://git.example.com/team/shop.git',
  SANDBOX_RECIPE_DIR: '/srv/recipe',
  SANDBOX_DOMAIN: 'sandboxes.example.com',
  SANDBOX_URL_SCHEME: 'https',
  SANDBOX_MAX_COUNT: '3',
  SANDBOX_CPUS: '2',
  SANDBOX_MEMORY_MB: '4096',
  SANDBOX_DISK_GB: '20',
  SANDBOX_CPU_OVERCOMMIT: '2',
  SANDBOX_RESERVED_CPUS: '1',
  SANDBOX_RESERVED_MEMORY_MB: '2048',
  SANDBOX_RESERVED_DISK_GB: '10',
  SANDBOX_DEPLOY_TIMEOUT_MINUTES: '60',
  SANDBOX_CONTAINER_RUNTIME: 'sysbox-runc',
  SANDBOX_IMAGE: 'sandbox:test',
  SANDBOX_PROXY_CONTAINER_LABEL: 'role=proxy',
  TRANSPORT_PRIVATE_KEY: transportKey.privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64'),
  TRANSPORT_TRUSTED_KEYS: `api-gateway:${transportPublicKey}`,
};

for (const [name, value] of Object.entries(TEST_ENV)) {
  process.env[name] ??= value;
}
