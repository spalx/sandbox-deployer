import { loadAppConfig } from './app.config';

const SECRET = 's'.repeat(32);

function environment(overrides: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  return {
    PORT: '3005',
    DASHBOARD_URL: 'https://sandboxes.example.com/app',
    REDIS_HOST: 'redis',
    REDIS_PORT: '6379',
    EMAIL_FROM: 'noreply@example.com',
    DEFAULT_ADMIN_EMAIL: ' Admin@Example.com ',
    DEFAULT_ADMIN_NAME: 'Administrator',
    REFRESH_TOKEN_EXPIRES_IN: '60',
    SANDBOX_PASS_SECRET: SECRET,
    KAFKA_PASSWORD: 'kafka',
    TRANSPORT_PRIVATE_KEY: 'key',
    ...overrides,
  };
}

describe('loadAppConfig', () => {
  it('should read every setting', () => {
    expect(loadAppConfig(environment())).toEqual({
      port: 3005,
      dashboard: { url: 'https://sandboxes.example.com/app', origin: 'https://sandboxes.example.com', isHttps: true },
      redis: { host: 'redis', port: 6379 },
      email: { from: 'noreply@example.com' },
      defaultAdmin: { email: 'admin@example.com', name: 'Administrator' },
      refreshTokenExpiresIn: 60,
      sandboxPassSecret: SECRET,
      kafkaPassword: 'kafka',
      transportPrivateKey: 'key',
    });
  });

  it('should know a dashboard served over http', () => {
    expect(loadAppConfig(environment({ DASHBOARD_URL: 'http://localhost:8080' })).dashboard.isHttps).toBe(false);
  });

  it.each(Object.keys(environment()))('should refuse to start without %s, naming it', (name) => {
    expect(() => loadAppConfig(environment({ [name]: undefined }))).toThrow(
      `Settings are missing or not valid: ${name}`
    );
  });

  it.each([
    ['SANDBOX_PASS_SECRET', 'short'],
    ['SANDBOX_PASS_SECRET', 'replace-with-a-long-random-secret'],
    ['DASHBOARD_URL', 'javascript:alert(1)'],
    ['PORT', 'abc'],
  ])('should refuse %s=%s without printing it', (name, value) => {
    expect(() => loadAppConfig(environment({ [name]: value }))).toThrow(
      new Error(`Settings are missing or not valid: ${name}`)
    );
  });
});
