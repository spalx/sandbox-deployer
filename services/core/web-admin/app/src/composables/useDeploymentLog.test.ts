import { flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { answerWith, sent, type IAnswer } from '@/test-support/api';
import { mountComposable } from '@/test-support/mount-composable';
import type { ILogEvent } from '@/types/sandbox';

type Handler = (payload?: Partial<ILogEvent>) => void;

const handlers = vi.hoisted(() => new Map<string, Handler>());
vi.mock('@/plugins/socket', () => ({
  socket: {
    on: (event: string, handler: Handler) => handlers.set(event, handler),
    off: (event: string) => handlers.delete(event),
  },
}));

const { useDeploymentLog } = await import('./useDeploymentLog');

const parts = (...sequences: number[]) => sequences.map((sequence) => ({ sequence, text: `${sequence};` }));
const log = (deployment_id: string, ...sequences: number[]): IAnswer => ({
  data: { deployment_id, parts: parts(...sequences) },
});
const receive = (sequence: number, overrides: Partial<ILogEvent> = {}) =>
  handlers.get('sandbox.log')?.({
    sandbox_id: 'sandbox-1',
    deployment_id: 'd1',
    ...parts(sequence)[0],
    ...overrides,
  });
const askedAfter = () => sent.map(({ params }) => (params as { after?: number }).after);

async function open(answer: IAnswer) {
  answerWith(() => answer);
  const { result, unmount } = mountComposable(() => useDeploymentLog('sandbox-1'));
  await flushPromises();
  return { ...result, unmount, shown: () => result.parts.value.map(({ sequence }) => sequence) };
}

beforeEach(() => {
  setActivePinia(createPinia());
  handlers.clear();
});

describe('useDeploymentLog', () => {
  it('fills from the server and continues live, without asking again', async () => {
    const view = await open(log('d1', 1, 2));
    expect(view.loading.value).toBe(false);

    receive(3);
    receive(3);
    receive(4);
    await flushPromises();

    expect(view.shown()).toEqual([1, 2, 3, 4]);
    expect(askedAfter()).toEqual([undefined]);
  });

  it('asks for the parts missing before a later one', async () => {
    const view = await open(log('d1', 1, 2));
    answerWith(() => log('d1', 3, 4, 5));

    receive(5);
    await flushPromises();

    expect(askedAfter()).toEqual([2]);
    expect(view.shown()).toEqual([1, 2, 3, 4, 5]);
  });

  it('asks once for parts the server no longer has', async () => {
    const view = await open(log('d1', 1, 2));
    answerWith(() => log('d1', 8, 9));

    receive(9);
    await flushPromises();
    receive(10);
    await flushPromises();

    expect(view.shown()).toEqual([1, 2, 8, 9, 10]);
    expect(sent).toHaveLength(1);
  });

  it('puts a part that arrives before the first answer after the fetched ones', async () => {
    let answer!: (value: IAnswer) => void;
    answerWith(() => new Promise((resolve) => (answer = resolve)));
    const { result } = mountComposable(() => useDeploymentLog('sandbox-1'));
    receive(3);
    await flushPromises();
    answerWith(() => log('d1'));
    answer(log('d1', 1, 2, 3));
    await flushPromises();

    expect(result.parts.value.map(({ sequence }) => sequence)).toEqual([1, 2, 3]);
  });

  it('starts over with a new deployment, and ignores what is left of the old one', async () => {
    const view = await open(log('d1', 1, 2, 3));
    answerWith(() => log('d2', 1, 2));

    receive(2, { deployment_id: 'd2' });
    await flushPromises();
    receive(4);

    expect(view.shown()).toEqual([1, 2]);
    expect(askedAfter()).toEqual([undefined]);
  });

  it('fetches a new deployment from its start when only the server knows of it', async () => {
    const view = await open(log('d1', 1, 2, 3));
    answerWith(({ params }) => ((params as { after?: number }).after === 3 ? log('d2', 4) : log('d2', 1, 2, 3, 4)));

    await view.sync();

    expect(askedAfter()).toEqual([3, undefined]);
    expect(view.shown()).toEqual([1, 2, 3, 4]);
  });

  it('asks for what it missed after a reconnection', async () => {
    await open(log('d1', 1, 2));
    answerWith(() => log('d1', 3));

    handlers.get('connect')?.();
    await flushPromises();

    expect(askedAfter()).toEqual([2]);
  });

  it('says why the log was not loaded', async () => {
    const view = await open({ status: 500 });

    expect(view.error.value).toContain('Something went wrong');
    expect(view.loading.value).toBe(false);
  });

  it('ignores other sandboxes, and stops listening with its page', async () => {
    const view = await open(log('d1', 1));
    receive(2, { sandbox_id: 'sandbox-2' });
    expect(view.shown()).toEqual([1]);

    view.unmount();
    expect(handlers.size).toBe(0);
  });
});
