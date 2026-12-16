import redis from '@/common/redis';

afterAll(() => redis.disconnect());
