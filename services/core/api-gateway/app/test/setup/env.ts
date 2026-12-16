import { generateKeyPairSync } from 'crypto';

// A key made for each run: none is ever committed.
const transportKey = generateKeyPairSync('ed25519').privateKey;

// Runs before any module loads, because the config reads process.env on import. Values already set are kept, so the
// integration global setup can name the real Redis.
const TEST_ENV: Record<string, string> = {
  NODE_ENV: 'test',
  PORT: '39205',
  DASHBOARD_URL: 'https://sandboxes.example.com',
  REDIS_HOST: '127.0.0.1',
  REDIS_PORT: '6379',
  EMAIL_FROM: 'noreply@example.com',
  DEFAULT_ADMIN_EMAIL: 'admin@example.com',
  DEFAULT_ADMIN_NAME: 'Administrator',
  REFRESH_TOKEN_EXPIRES_IN: '604800',
  SANDBOX_PASS_SECRET: 'test-sandbox-pass-secret-of-enough-length',
  KAFKA_PASSWORD: 'test-kafka-password',
  TRANSPORT_PRIVATE_KEY: transportKey.export({ format: 'der', type: 'pkcs8' }).toString('base64'),
};

for (const [name, value] of Object.entries(TEST_ENV)) {
  process.env[name] ??= value;
}
