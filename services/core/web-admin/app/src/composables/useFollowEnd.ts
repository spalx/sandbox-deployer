import { nextTick, onUnmounted, ref, watch, type Ref } from 'vue';

const NEAR_END_PX = 32;

// Keeps a scrolled element at its end as `content` grows or the element changes size, until the reader scrolls up.
export function useFollowEnd(element: Ref<HTMLElement | null>, content: Ref<unknown>) {
  const following = ref(true);
  let lastTop = 0;

  function toEnd(): void {
    if (element.value && following.value) element.value.scrollTop = element.value.scrollHeight;
  }

  function handleScroll(): void {
    const el = element.value;
    if (!el) return;
    const isNearEnd = el.scrollHeight - el.scrollTop - el.clientHeight <= NEAR_END_PX;
    if (isNearEnd) following.value = true;
    else if (el.scrollTop < lastTop) following.value = false;
    lastTop = el.scrollTop;
  }

  function jumpToEnd(): void {
    following.value = true;
    toEnd();
  }

  watch(content, () => void nextTick(toEnd));

  const sizes = new ResizeObserver(toEnd);
  watch(element, (el) => {
    sizes.disconnect();
    if (el) [el, ...el.children].forEach((observed) => sizes.observe(observed));
  });
  onUnmounted(() => sizes.disconnect());

  return { following, handleScroll, jumpToEnd };
}
