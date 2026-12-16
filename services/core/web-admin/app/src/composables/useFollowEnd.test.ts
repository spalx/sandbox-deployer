import { flushPromises } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, shallowRef } from 'vue';

import { mountComposable } from '@/test-support/mount-composable';
import { useFollowEnd } from './useFollowEnd';

let resized: () => void;
const observed: Element[] = [];

beforeEach(() => {
  observed.length = 0;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe(element: Element) {
        observed.push(element);
      }
      disconnect() {
        observed.length = 0;
      }
    }
  );
});

async function setup() {
  const el = document.createElement('div');
  el.append(document.createElement('pre'));
  let height = 1000;
  Object.defineProperties(el, { scrollHeight: { get: () => height }, clientHeight: { value: 200 } });
  const element = shallowRef<HTMLElement | null>(null);
  const content = shallowRef(0);
  const { result, unmount } = mountComposable(() => useFollowEnd(element, content));
  element.value = el;
  await nextTick();

  const scrollTo = (top: number) => {
    el.scrollTop = top;
    result.handleScroll();
  };
  const grow = async () => {
    height += 500;
    content.value += 1;
    await flushPromises();
  };
  return { ...result, el, unmount, scrollTo, grow };
}

describe('useFollowEnd', () => {
  it('stays at the end as the content grows', async () => {
    const { el, grow } = await setup();

    await grow();

    expect(el.scrollTop).toBe(1500);
  });

  it('stops once the reader scrolls up, and goes on at the end', async () => {
    const { el, following, scrollTo, grow } = await setup();
    scrollTo(800);
    scrollTo(300);
    expect(following.value).toBe(false);

    await grow();
    expect(el.scrollTop).toBe(300);

    scrollTo(1300);
    expect(following.value).toBe(true);
  });

  it('jumps to the end on request', async () => {
    const { el, following, scrollTo, jumpToEnd } = await setup();
    scrollTo(800);
    scrollTo(100);

    jumpToEnd();

    expect(el.scrollTop).toBe(1000);
    expect(following.value).toBe(true);
  });

  it('keeps following when only its size changed', async () => {
    const { el, following, unmount } = await setup();
    expect(observed).toEqual([el, el.firstElementChild]);

    resized();
    expect(el.scrollTop).toBe(1000);
    expect(following.value).toBe(true);

    unmount();
    expect(observed).toEqual([]);
  });

  it('does nothing without an element', () => {
    const { result } = mountComposable(() => useFollowEnd(shallowRef(null), shallowRef(0)));

    result.handleScroll();
    result.jumpToEnd();

    expect(result.following.value).toBe(true);
  });
});
