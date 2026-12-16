import { IAppConfig } from '@/interfaces/app-config.interface';

const CONFIG_VARIABLES = [
  'PORT',
  'HOST',
  'BULL_DB_HOST',
  'BULL_DB_PORT',
  'DB_USER',
  'DB_PASSWORD',
  'DB_HOST',
  'DB_NAME',
  'COLUMN_ENCRYPTION_KEY',
  'COLUMN_LOOKUP_KEY',
] as const;

type ConfigEnv = Partial<Record<(typeof CONFIG_VARIABLES)[number], string>>;

function setConfigEnv(env: ConfigEnv): void {
  for (const name of CONFIG_VARIABLES) {
    Reflect.deleteProperty(process.env, name);
  }
  Object.assign(process.env, env);
}

// Loads a fresh copy of the config with exactly these variables set, since it reads process.env on import.
async function loadConfig(env: ConfigEnv): Promise<IAppConfig> {
  setConfigEnv(env);

  let config: IAppConfig | undefined;
  await jest.isolateModulesAsync(async () => {
    config = (await import('./app.config')).default;
  });
  if (!config) {
    throw new Error('app.config did not load');
  }
  return config;
}

describe('appConfig', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    setConfigEnv(originalEnv);
  });

  describe('should_read_every_value_from_the_environment_when_it_is_set', () => {
    it('should take each value from its variable, with numbers converted', async () => {
      // Arrange
      const env: ConfigEnv = {
        PORT: '4050',
        HOST: 'audit',
        BULL_DB_HOST: 'audit-bull-db',
        BULL_DB_PORT: '6380',
        DB_USER: 'audit-user',
        DB_PASSWORD: 'audit-secret',
        DB_HOST: 'audit-db',
        DB_NAME: 'audit',
        COLUMN_ENCRYPTION_KEY: 'enc-key',
        COLUMN_LOOKUP_KEY: 'lookup-key',
      };

      // Act
      const config = await loadConfig(env);

      // Assert
      expect(config).toEqual({
        app: { port: 4050, host: 'audit' },
        bullDb: { host: 'audit-bull-db', port: 6380 },
        db: {
          user: 'audit-user',
          password: 'audit-secret',
          host: 'audit-db',
          name: 'audit',
          column_encryption_key: 'enc-key',
          column_lookup_key: 'lookup-key',
        },
      });
    });
  });

  describe('should_fall_back_to_the_defaults_when_values_are_not_set', () => {
    it('should use the default hosts and empty database values when unset', async () => {
      const config = await loadConfig({});

      expect(config.app.host).toBe('audit-log');
      expect(config.bullDb.host).toBe('audit-log-bull-db');
      expect(config.db).toEqual({
        user: '',
        password: '',
        host: '',
        name: '',
        column_encryption_key: '',
        column_lookup_key: '',
      });
    });

    it('should use the default hosts when the variables are empty', async () => {
      const config = await loadConfig({ HOST: '', BULL_DB_HOST: '' });

      expect(config.app.host).toBe('audit-log');
      expect(config.bullDb.host).toBe('audit-log-bull-db');
    });

    it('should have no default for the ports', async () => {
      const config = await loadConfig({});

      expect(config.app.port).toBeNaN();
      expect(config.bullDb.port).toBeNaN();
    });
  });

  it('should be frozen', async () => {
    const config = await loadConfig({});

    expect(Object.isFrozen(config)).toBe(true);
  });
});
