import { commandEnvironment } from './command.config';

describe('commandEnvironment', () => {
  const before = { ...process.env };

  afterEach(() => {
    process.env = { ...before };
  });

  it('should pass on what the programs need, and the given variables', () => {
    process.env.PATH = '/usr/bin';
    process.env.DOCKER_HOST = 'unix:///run/docker.sock';

    expect(commandEnvironment({ GIT_TERMINAL_PROMPT: '0' })).toMatchObject({
      PATH: '/usr/bin',
      DOCKER_HOST: 'unix:///run/docker.sock',
      GIT_TERMINAL_PROMPT: '0',
    });
  });

  it("should not pass on the service's own secrets", () => {
    const environment = commandEnvironment();

    expect(environment).not.toHaveProperty('DB_PASSWORD');
    expect(environment).not.toHaveProperty('TRANSPORT_PRIVATE_KEY');
    expect(environment).not.toHaveProperty('KAFKA_PASSWORD');
  });
});
