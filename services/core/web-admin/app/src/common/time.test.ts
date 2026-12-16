import { describe, expect, it } from 'vitest';

import { duration, fullTime, timeAgo } from './time';

const start = '2030-01-01T00:00:00.000Z';
const after = (ms: number) => Date.parse(start) + ms;

describe('timeAgo', () => {
  it.each([
    [20_000, 'just now'],
    [60_000, '1 minute ago'],
    [3 * 3_600_000, '3 hours ago'],
    [26 * 3_600_000, 'yesterday'],
    [-5000, 'just now'],
  ])('says how long ago %i ms was', (elapsed, text) => {
    expect(timeAgo(start, after(elapsed))).toBe(text);
  });
});

describe('duration', () => {
  it.each([
    [0, '0:00'],
    [65_000, '1:05'],
    [3_725_000, '1:02:05'],
    [-1000, '0:00'],
  ])('writes %i ms as a clock', (elapsed, text) => {
    expect(duration(start, after(elapsed))).toBe(text);
  });
});

describe('fullTime', () => {
  it('names the date', () => {
    expect(fullTime('2030-06-15T12:00:00.000Z')).toContain('2030');
  });
});
