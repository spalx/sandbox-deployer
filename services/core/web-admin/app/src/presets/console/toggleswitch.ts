import type { ToggleSwitchPassThroughOptions } from 'primevue/toggleswitch';

const toggleswitch: ToggleSwitchPassThroughOptions = {
  root: ({ props }) => ({ class: ['relative inline-flex h-5 w-9 shrink-0', { 'opacity-50': props.disabled }] }),
  input: { class: 'peer absolute inset-0 z-10 size-full cursor-pointer opacity-0 disabled:cursor-wait' },
  slider: ({ context }) => ({
    class: [
      'flex w-full items-center rounded-full border px-0.5 transition-colors duration-150',
      'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-busy',
      context.checked ? 'border-accent bg-accent' : 'border-edge bg-panel',
    ],
  }),
  handle: ({ context }) => ({
    class: [
      'size-3.5 rounded-full transition-transform duration-150',
      context.checked ? 'translate-x-4 bg-on-accent' : 'bg-edge',
    ],
  }),
};

export default toggleswitch;
