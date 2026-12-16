import type { CheckboxPassThroughOptions } from 'primevue/checkbox';

const checkbox: CheckboxPassThroughOptions = {
  root: { class: 'relative inline-flex size-5 shrink-0' },
  input: { class: 'peer absolute inset-0 z-10 size-full cursor-pointer opacity-0' },
  box: ({ context }) => ({
    class: [
      'flex size-5 items-center justify-center rounded-sm border transition-colors duration-150',
      'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-busy',
      context.checked ? 'border-accent bg-accent' : 'border-edge bg-panel',
    ],
  }),
  icon: { class: 'size-3 text-on-accent' },
};

export default checkbox;
