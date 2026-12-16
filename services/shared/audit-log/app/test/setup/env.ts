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
  PORT: '3050',
  HOST: 'audit-log',
  DB_HOST: 'localhost',
  DB_USER: 'test',
  DB_PASSWORD: 'test',
  DB_NAME: 'audit-log-test',
  BULL_DB_HOST: 'bull-db.invalid',
  BULL_DB_PORT: '6379',
  COLUMN_ENCRYPTION_KEY: '00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff',
  COLUMN_LOOKUP_KEY: 'ffeeddccbbaa99887766554433221100ffeeddccbbaa99887766554433221100',
  TRANSPORT_PRIVATE_KEY: transportKey.privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64'),
  TRANSPORT_TRUSTED_KEYS: `api-gateway:${transportPublicKey}`,
};

for (const [name, value] of Object.entries(TEST_ENV)) {
  process.env[name] ??= value;
}
