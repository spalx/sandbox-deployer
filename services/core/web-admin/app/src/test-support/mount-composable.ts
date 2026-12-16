import { mount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';

export function mountComposable<T>(setup: () => T) {
  let result!: T;
  const wrapper = mount(
    defineComponent({
      setup() {
        result = setup();
        return () => h('div');
      },
    })
  );
  return { result, unmount: () => wrapper.unmount() };
}
