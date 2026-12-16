import { answerInSteps } from './answer-in-steps';

const STEP_MS = 50;

async function timed(task: () => Promise<unknown>): Promise<number> {
  const startedAt = performance.now();
  await task().catch(() => undefined);
  return performance.now() - startedAt;
}

describe('answerInSteps', () => {
  it('should give the answer of the task', async () => {
    await expect(answerInSteps(async () => 'done', STEP_MS)).resolves.toBe('done');
  });

  it('should take a whole step for a quick success and a quick failure', async () => {
    const success = await timed(() => answerInSteps(async () => 'done', STEP_MS));
    const failure = await timed(() => answerInSteps(() => Promise.reject(new Error('no')), STEP_MS));

    expect(success).toBeGreaterThanOrEqual(STEP_MS - 2);
    expect(failure).toBeGreaterThanOrEqual(STEP_MS - 2);
  });

  it('should take two steps for a task longer than one', async () => {
    const slow = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, STEP_MS + 10));

    expect(await timed(() => answerInSteps(slow, STEP_MS))).toBeGreaterThanOrEqual(2 * STEP_MS - 2);
  });
});
