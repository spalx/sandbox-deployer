import type { MessagePassThroughOptions } from 'primevue/message';

const COLOURS: Record<string, string> = {
  error: 'border-bad/40 bg-bad-soft',
  warn: 'border-warn/40 bg-warn-soft',
};

const ICON_COLOURS: Record<string, string> = { error: 'text-bad', warn: 'text-warn' };

const message: MessagePassThroughOptions = {
  root: ({ props }) => ({
    class: ['rounded-md border', COLOURS[props.severity ?? ''] ?? 'border-line bg-accent-soft'],
  }),
  content: { class: 'flex items-start gap-3 px-4 py-3' },
  icon: ({ props }) => ({ class: ['mt-1 shrink-0', ICON_COLOURS[props.severity ?? ''] ?? 'text-accent'] }),
  text: { class: 'min-w-0 flex-1 wrap-anywhere' },
};

export default message;
