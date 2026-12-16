import { describe, expect, it } from 'vitest';

import { fullReason, limitText, splitSpots } from './capacity';
import { aCapacity } from '@/test-support/sandbox';

describe('splitSpots', () => {
  it('tells the own sandboxes from those of others', () => {
    expect(splitSpots(aCapacity({ total: 4, used: 3, free: 1 }), 1)).toEqual({ yours: 1, others: 2, free: 1 });
  });

  it('never counts more own sandboxes than used spots, nor fewer than no free ones', () => {
    expect(splitSpots(aCapacity({ total: 1, used: 1, free: -1 }), 2)).toEqual({ yours: 1, others: 0, free: 0 });
  });
});

describe('limitText', () => {
  it('is silent when the configured maximum is the limit', () => {
    expect(limitText(aCapacity())).toBe('');
  });

  it.each([
    ['cpu', 'CPU is what limits this server: each sandbox needs 4 cores.'],
    ['memory', 'Memory is what limits this server: each sandbox needs 8 GB.'],
    ['disk', 'Disk space is what limits this server: each sandbox needs 40 GB.'],
  ] as const)('names %s', (limited_by, text) => {
    expect(limitText(aCapacity({ limited_by, maximum: 5 }))).toBe(`${text} The configured maximum is 5 sandboxes.`);
  });
});

describe('fullReason', () => {
  it('is empty while a spot is free', () => {
    expect(fullReason(aCapacity(), 1)).toBe('');
  });

  it('depends on whether the user can free a spot', () => {
    const full = aCapacity({ used: 3, free: 0 });

    expect(fullReason(full, 1)).toContain('Destroy a sandbox of yours');
    expect(fullReason(full, 0)).toContain('when its owner destroys a sandbox');
    expect(fullReason(aCapacity({ total: 0, used: 0, free: 0 }), 0)).toContain('no room');
  });
});
