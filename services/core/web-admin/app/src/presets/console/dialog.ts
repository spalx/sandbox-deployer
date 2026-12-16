import type { DialogPassThroughOptions } from 'primevue/dialog';

const dialog: DialogPassThroughOptions = {
  mask: { class: 'bg-scrim p-4' },
  root: {
    class: 'flex max-h-full w-full max-w-lg flex-col rounded-lg border border-line bg-panel text-ink shadow-xl',
  },
  header: { class: 'flex items-center justify-between gap-4 py-3 pr-3 pl-5' },
  title: { class: 'text-lg font-semibold' },
  pcCloseButton: {
    root: {
      class:
        'flex size-10 cursor-pointer items-center justify-center rounded-md text-ink-soft hover:bg-accent-soft hover:text-ink',
    },
  },
  content: { class: 'overflow-y-auto px-5 pb-5' },
  // Appears at once: the dialog takes the focus when its entrance ends, also from a field already being typed in.
  transition: {
    leaveActiveClass: 'transition duration-100 ease-in',
    leaveToClass: 'opacity-0',
  },
};

export default dialog;
