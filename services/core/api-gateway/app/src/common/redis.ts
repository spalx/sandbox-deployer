import Redis from 'ioredis';
import { logger } from '@spalx/common-loggers-pkg';

import appConfig from '@/config/app.config';

const redis = new Redis({
  host: appConfig.redis.host,
  port: appConfig.redis.port,
  lazyConnect: true,
  commandTimeout: 2_000,
  maxRetriesPerRequest: 1,
});

redis.on('error', (error: Error) => {
  logger.error('Redis connection failed', { error: error.message });
});

export default redis;
