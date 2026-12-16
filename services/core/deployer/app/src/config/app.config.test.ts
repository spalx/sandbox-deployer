import { IAppConfig } from '@/interfaces/app-config.interface';

async function load(env: Record<string, string | undefined> = {}): Promise<IAppConfig> {
  const before = { ...process.env };
  Object.assign(process.env, env);
  for (const [name, value] of Object.entries(env)) {
    if (value === undefined) {
      Reflect.deleteProperty(process.env, name);
    }
  }
  try {
    let config: IAppConfig | undefined;
    await jest.isolateModulesAsync(async () => {
      config = (await import('./app.config')).default;
    });
    return config as IAppConfig;
  } finally {
    process.env = before;
  }
}

describe('appConfig', () => {
  it('should read the service, database, queue and Kafka settings', async () => {
    await expect(load()).resolves.toEqual({
      app: { port: 3080, host: 'deployer' },
      bullDb: { host: 'bull-db.invalid', port: 6379 },
      db: { user: 'test', password: 'test', host: 'localhost', name: 'deployer-test' },
      kafka: { password: 'example-kafka-password' },
    });
  });

  it('should fall back to the compose names of the service and its queue', async () => {
    const config = await load({
      HOST: undefined,
      BULL_DB_HOST: undefined,
      DB_USER: undefined,
      DB_PASSWORD: undefined,
      DB_HOST: undefined,
      DB_NAME: undefined,
      KAFKA_PASSWORD: undefined,
    });

    expect(config.app.host).toBe('deployer');
    expect(config.bullDb.host).toBe('deployer-bull-db');
    expect(config.db).toEqual({ user: '', password: '', host: '', name: '' });
    expect(config.kafka.password).toBe('');
  });
});
