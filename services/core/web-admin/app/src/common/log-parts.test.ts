import { describe, expect, it } from 'vitest';

import { mergeParts } from './log-parts';

const part = (sequence: number, text = `part ${sequence}`) => ({ sequence, text });

describe('mergeParts', () => {
  it('orders parts by sequence, whatever order they arrive in', () => {
    const merged = mergeParts([part(2), part(5)], [part(4), part(1), part(3)]);

    expect(merged.map(({ sequence }) => sequence)).toEqual([1, 2, 3, 4, 5]);
  });

  it('keeps the first of two parts with one sequence, also within one answer', () => {
    const merged = mergeParts([part(1, 'first')], [part(1, 'again'), part(2, 'second'), part(2, 'again')]);

    expect(merged).toEqual([part(1, 'first'), part(2, 'second')]);
  });

  it('returns the same array when nothing is new', () => {
    const current = [part(1), part(2)];

    expect(mergeParts(current, [part(2)])).toBe(current);
  });
});
