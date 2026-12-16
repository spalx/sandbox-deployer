import type { ToastPassThroughOptions } from 'primevue/toast';

const toast: ToastPassThroughOptions = {
  root: { class: 'w-96 max-w-[calc(100vw-2rem)]' },
  message: { class: 'mb-3 rounded-md border border-line bg-panel text-ink shadow-lg' },
  messageContent: { class: 'flex items-start gap-3 p-3 pl-4' },
  messageIcon: ({ props }) => ({
    class: ['mt-1 size-4 shrink-0', props.message?.severity === 'error' ? 'text-bad' : 'text-good'],
  }),
  messageText: { class: 'min-w-0 flex-1 wrap-anywhere' },
  summary: { class: 'font-semibold' },
  detail: { class: 'mt-0.5 text-ink-soft' },
  closeButton: {
    class: 'flex size-8 cursor-pointer items-center justify-center rounded-md text-ink-soft hover:bg-accent-soft',
  },
  transition: {
    enterFromClass: 'opacity-0 translate-y-2',
    enterActiveClass: 'transition duration-200',
    leaveActiveClass: 'transition duration-150',
    leaveToClass: 'opacity-0',
  },
};

export default toast;
