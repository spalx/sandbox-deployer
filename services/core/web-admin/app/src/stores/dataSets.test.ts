import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';

import { answerWith } from '@/test-support/api';
import { useDataSetsStore } from './dataSets';

const LARGE_SHOP = { name: 'large-shop', title: 'Large shop', description: 'A year of orders', requires: [] };

describe('data sets store', () => {
  beforeEach(() => setActivePinia(createPinia()));

  it('gives the titles of data sets, and the name of one it does not know', async () => {
    const store = useDataSetsStore();
    answerWith(() => ({ data: { data_sets: [LARGE_SHOP] } }));
    await store.fetch();

    expect(store.dataSets).toEqual([LARGE_SHOP]);
    expect(store.titlesOf(['large-shop'])).toBe('Large shop');
    expect(store.titlesOf(['large-shop', 'removed'])).toBe('Large shop and removed');
  });

  it('keeps what it has when loading again fails, with the reason', async () => {
    const store = useDataSetsStore();
    answerWith(() => ({ data: { data_sets: [LARGE_SHOP] } }));
    await store.fetch();

    answerWith(() => ({ status: 400, data: { message: 'Not now' } }));
    await store.fetch();
    expect(store.error).toBe('Not now');
    expect(store.dataSets).toEqual([LARGE_SHOP]);

    answerWith(() => ({ data: { data_sets: [] } }));
    await store.fetch();
    expect(store.error).toBe('');
    expect(store.dataSets).toEqual([]);
  });
});
