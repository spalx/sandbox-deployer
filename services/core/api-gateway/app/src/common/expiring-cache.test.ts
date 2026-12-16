import { ExpiringCache } from './expiring-cache';

const TTL_MS = 1_000;

describe('ExpiringCache', () => {
  let cache: ExpiringCache<string>;

  beforeEach(() => {
    jest.useFakeTimers();
    cache = new ExpiringCache(TTL_MS);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('should ask once for callers at the same moment and for the time it keeps an answer', async () => {
    const ask = jest.fn().mockResolvedValue('yes');

    const answers = await Promise.all([cache.get('a', ask), cache.get('a', ask)]);
    jest.advanceTimersByTime(TTL_MS - 1);
    await cache.get('a', ask);

    expect(answers).toEqual(['yes', 'yes']);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('should ask again once the time has passed, counted from the question', async () => {
    const slow = new Promise<string>((resolve) => setTimeout(() => resolve('old'), TTL_MS - 1));
    const first = cache.get('a', () => slow);
    await jest.advanceTimersByTimeAsync(TTL_MS);

    expect(await first).toBe('old');
    expect(await cache.get('a', async () => 'new')).toBe('new');
  });

  it('should not keep a failure', async () => {
    await expect(cache.get('a', () => Promise.reject(new Error('down')))).rejects.toThrow('down');

    expect(await cache.get('a', async () => 'up')).toBe('up');
  });

  it('should forget one key, and the ones that match', async () => {
    const ask = jest.fn().mockResolvedValue('again');
    await cache.get('a', async () => 'one');
    await cache.get('b', async () => 'two');
    await cache.get('c', async () => 'three');

    cache.forget('a');
    cache.forgetWhere((_key, value) => value === 'two');
    await Promise.all(['a', 'b', 'c'].map((key) => cache.get(key, ask)));

    expect(ask).toHaveBeenCalledTimes(2);
  });

  it('should not bring back an answer forgotten while it was on the way', async () => {
    let answer: (value: string) => void = () => undefined;
    const first = cache.get('a', () => new Promise((resolve) => (answer = resolve)));

    cache.forgetWhere((_key, value) => value === undefined);
    answer('stale');
    await first;

    expect(await cache.get('a', async () => 'fresh')).toBe('fresh');
  });

  it('should keep a newer answer when an older question fails late', async () => {
    let fail: (error: Error) => void = () => undefined;
    const first = cache.get('a', () => new Promise((_resolve, reject) => (fail = reject)));
    cache.forget('a');
    await cache.get('a', async () => 'newer');

    fail(new Error('late'));
    await expect(first).rejects.toThrow('late');

    expect(await cache.get('a', async () => 'asked again')).toBe('newer');
  });
});
