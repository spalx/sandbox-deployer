import type { InputTextPassThroughOptions } from 'primevue/inputtext';

const inputtext: InputTextPassThroughOptions = {
  root: ({ props }) => ({
    class: [
      'h-11 w-full rounded-md border bg-panel px-3 text-ink placeholder:text-ink-soft',
      'transition-colors duration-150 disabled:opacity-50',
      props.invalid ? 'border-bad' : 'border-edge hover:border-ink-soft',
    ],
  }),
};

export default inputtext;
