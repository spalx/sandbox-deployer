import { CachedAnswer } from '@/interfaces/cache.interface';

// Keeps each answer for a fixed time, counted from when it was asked for. Callers asking at the same moment share one
// question, and a failed one is not kept.
export class ExpiringCache<T> {
  private readonly entries = new Map<string, CachedAnswer<T>>();

  constructor(private readonly ttlMs: number) {}

  get(key: string, ask: () => Promise<T>): Promise<T> {
    const known = this.entries.get(key);
    if (known && known.expiresAt > Date.now()) {
      return known.answer;
    }

    this.forgetExpired();
    const entry: CachedAnswer<T> = { answer: ask(), expiresAt: Date.now() + this.ttlMs };
    this.entries.set(key, entry);
    void this.settle(key, entry);
    return entry.answer;
  }

  forget(key: string): void {
    this.entries.delete(key);
  }

  // The value is undefined while its answer is still on the way.
  forgetWhere(matches: (key: string, value: T | undefined) => boolean): void {
    for (const [key, entry] of this.entries) {
      if (matches(key, entry.value)) {
        this.entries.delete(key);
      }
    }
  }

  private async settle(key: string, entry: CachedAnswer<T>): Promise<void> {
    try {
      entry.value = await entry.answer;
    } catch {
      // The caller gets the error itself; here it only means there is nothing to keep.
      if (this.entries.get(key) === entry) {
        this.entries.delete(key);
      }
    }
  }

  private forgetExpired(): void {
    const now = Date.now();
    for (const [key, entry] of this.entries) {
      if (entry.expiresAt <= now) {
        this.entries.delete(key);
      }
    }
  }
}
