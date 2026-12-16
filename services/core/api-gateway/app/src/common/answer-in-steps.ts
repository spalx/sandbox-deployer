import { setTimeout as wait } from 'timers/promises';

// Settles with the task, but only at a multiple of stepMs, so how long the task took is not visible from outside.
export async function answerInSteps<T>(task: () => Promise<T>, stepMs: number): Promise<T> {
  const startedAt = performance.now();
  try {
    return await task();
  } finally {
    const elapsed = performance.now() - startedAt;
    await wait(Math.ceil(elapsed / stepMs) * stepMs - elapsed);
  }
}
