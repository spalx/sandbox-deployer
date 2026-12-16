export default async function stopTestRedis(): Promise<void> {
  await globalThis.redisContainer?.stop();
}
