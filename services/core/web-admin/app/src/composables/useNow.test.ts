import { describe, expect, it, vi } from 'vitest';

import { mountComposable } from '@/test-support/mount-composable';
import { useNow } from './useNow';

describe('useNow', () => {
  it('ticks while its component is on the page', () => {
    vi.useFakeTimers({ now: 0 });
    const { result, unmount } = mountComposable(() => useNow(1000));

    vi.advanceTimersByTime(2000);
    expect(result.value).toBe(2000);

    unmount();
    vi.advanceTimersByTime(2000);
    expect(result.value).toBe(2000);
    vi.useRealTimers();
  });
});
