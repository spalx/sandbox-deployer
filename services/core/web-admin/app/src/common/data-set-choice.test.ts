import { describe, expect, it } from 'vitest';

import { isSameChoice, withDataSet, withoutDataSet } from './data-set-choice';
import type { IDataSet } from '@/types/sandbox';

function dataSet(name: string, requires: string[] = []): IDataSet {
  return { name, title: name, description: name, requires };
}

const dataSets = [
  dataSet('products'),
  dataSet('orders', ['products']),
  dataSet('refunds', ['orders']),
  dataSet('egg', ['hen']),
  dataSet('hen', ['egg']),
];

describe('choosing data sets', () => {
  it.each([
    ['one that needs nothing', [], 'products', ['products']],
    ['one with all it needs', [], 'refunds', ['refunds', 'orders', 'products']],
    ['one whose needs are chosen', ['products'], 'orders', ['products', 'orders']],
    ['one that is chosen', ['products'], 'products', ['products']],
    ['two that need each other', [], 'egg', ['egg', 'hen']],
  ])('adds %s', (_name, chosen, name, expected) => {
    expect(withDataSet(chosen, name, dataSets)).toEqual(expected);
  });

  it.each([
    ['one that nothing needs', ['products', 'orders'], 'orders', ['products']],
    ['one with all that needs it', ['products', 'orders', 'refunds'], 'products', []],
    ['one that was removed from the server', ['products', 'old'], 'old', ['products']],
    ['two that need each other', ['egg', 'hen', 'products'], 'egg', ['products']],
  ])('removes %s', (_name, chosen, name, expected) => {
    expect(withoutDataSet(chosen, name, dataSets)).toEqual(expected);
  });

  it('compares choices in any order', () => {
    expect(isSameChoice(['a', 'b'], ['b', 'a'])).toBe(true);
    expect(isSameChoice([], [])).toBe(true);
    expect(isSameChoice(['a'], ['a', 'b'])).toBe(false);
    expect(isSameChoice(['a', 'b'], ['a', 'c'])).toBe(false);
  });
});
