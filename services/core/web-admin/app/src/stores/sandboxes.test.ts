import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';

import { answerWith, type IAnswer } from '@/test-support/api';
import { aCapacity, aSandbox } from '@/test-support/sandbox';
import { useCapacityStore } from './capacity';
import { useSandboxesStore } from './sandboxes';

const at = (minute: number) => `2030-01-01T10:${String(minute).padStart(2, '0')}:00.000Z`;
const list = (...results: ReturnType<typeof aSandbox>[]) => ({ data: { results } });

beforeEach(() => setActivePinia(createPinia()));

describe('sandboxes store', () => {
  it('separates own from shared, newest first', async () => {
    answerWith(() =>
      list(
        aSandbox({ id: 'a', created_at: at(1) }),
        aSandbox({ id: 'b', created_at: at(2) }),
        aSandbox({ id: 'c', is_owner: false, created_at: at(1) }),
        aSandbox({ id: 'd', is_owner: false, created_at: at(3) })
      )
    );
    const store = useSandboxesStore();

    await store.fetch();

    expect(store.own.map(({ id }) => id)).toEqual(['b', 'a']);
    expect(store.shared.map(({ id }) => id)).toEqual(['d', 'c']);
    expect(store.loaded).toBe(true);
  });

  it('keeps what it has and says why after a failed fetch', async () => {
    const store = useSandboxesStore();
    store.applyChange(aSandbox());
    answerWith(() => ({ status: 500 }));

    await store.fetch();

    expect(store.own).toHaveLength(1);
    expect(store.error).not.toBe('');
    expect(store.loaded).toBe(false);
  });

  it('drops what a later list no longer has', async () => {
    const store = useSandboxesStore();
    store.applyChange(aSandbox({ id: 'gone' }));
    answerWith(() => list(aSandbox({ id: 'a' })));

    await store.fetch();

    expect(store.own.map(({ id }) => id)).toEqual(['a']);
  });

  it('trusts live updates over a list that was on its way', async () => {
    const store = useSandboxesStore();
    let answer!: (value: IAnswer) => void;
    answerWith(() => new Promise((resolve) => (answer = resolve)));
    const fetching = store.fetch();
    await new Promise((resolve) => setTimeout(resolve));

    store.applyChange(aSandbox({ id: 'new' }));
    store.applyRemoval('removed');
    store.applyChange(aSandbox({ id: 'a', branch: 'newer', updated_at: at(5) }));
    answer(list(aSandbox({ id: 'a', branch: 'older', updated_at: at(1) }), aSandbox({ id: 'removed' })));
    await fetching;

    expect(Object.keys(store.byId).sort()).toEqual(['a', 'new']);
    expect(store.byId.a.branch).toBe('newer');
  });

  it('does not bring back a sandbox that was removed before its answer arrived', async () => {
    const store = useSandboxesStore();
    store.applyChange(aSandbox());
    answerWith(() => {
      store.applyRemoval('sandbox-1');
      return { status: 202, data: aSandbox({ status: 'destroying' }) };
    });

    await store.destroy('sandbox-1');

    expect(store.own).toEqual([]);
  });

  it('remembers when a deployment started, across its states', () => {
    const store = useSandboxesStore();
    store.applyChange(aSandbox({ updated_at: at(1) }));
    expect(store.startedAt).toEqual({});

    store.applyChange(aSandbox({ status: 'queued', updated_at: at(2) }));
    store.applyChange(aSandbox({ status: 'deploying', updated_at: at(3) }));
    expect(store.startedAt['sandbox-1']).toBe(at(2));

    store.applyChange(aSandbox({ status: 'running', updated_at: at(9) }));
    expect(store.startedAt).toEqual({});
  });

  it('keeps the answer of each change', async () => {
    const store = useSandboxesStore();
    answerWith(({ method }) => ({ data: aSandbox({ branch: method }) }));

    await store.create({ branch: 'x' });
    expect(store.byId['sandbox-1'].branch).toBe('post');
    await store.setPublic('sandbox-1', true);
    expect(store.byId['sandbox-1'].branch).toBe('put');
    await store.deploy('sandbox-1', { branch: 'y' });
    expect(store.byId['sandbox-1'].branch).toBe('post');
    await store.fetchOne('sandbox-1');
    expect(store.byId['sandbox-1'].branch).toBe('get');
  });

  it('drops a sandbox that can no longer be seen, and leaves it after another failure', async () => {
    const store = useSandboxesStore();
    store.applyChange(aSandbox());

    answerWith(() => ({ status: 503 }));
    await store.fetchOne('sandbox-1');
    expect(store.own).toHaveLength(1);

    answerWith(() => ({ status: 404, data: { message: 'The sandbox does not exist' } }));
    await store.fetchOne('sandbox-1');
    expect(store.own).toHaveLength(0);
  });
});

describe('capacity store', () => {
  it('knows when every spot is used', async () => {
    const store = useCapacityStore();
    expect(store.isFull).toBe(false);

    answerWith(() => ({ data: aCapacity({ used: 3, free: 0 }) }));
    await store.fetch();
    expect(store.isFull).toBe(true);

    store.apply(aCapacity());
    expect(store.isFull).toBe(false);
  });

  it('keeps the last known capacity after a failure', async () => {
    const store = useCapacityStore();
    store.apply(aCapacity());
    answerWith(() => ({ status: 500 }));

    await store.fetch();

    expect(store.capacity?.total).toBe(3);
    expect(store.error).not.toBe('');
  });
});
