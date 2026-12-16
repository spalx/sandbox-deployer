export default async function stopTestDatabase(): Promise<void> {
  await globalThis.__POSTGRES_CONTAINER__?.stop();
}
