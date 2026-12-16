import { GenericContainer, StartedTestContainer, Wait } from 'testcontainers';

// The image compose.yml runs.
const REDIS_IMAGE = 'redis:8.10.3';
const REDIS_PORT = 6379;

declare global {
  var redisContainer: StartedTestContainer | undefined;
}

export default async function startTestRedis(): Promise<void> {
  const container = await new GenericContainer(REDIS_IMAGE)
    .withExposedPorts(REDIS_PORT)
    .withWaitStrategy(Wait.forLogMessage('Ready to accept connections'))
    .start();

  globalThis.redisContainer = container;
  process.env.REDIS_HOST = container.getHost();
  process.env.REDIS_PORT = String(container.getMappedPort(REDIS_PORT));
}
