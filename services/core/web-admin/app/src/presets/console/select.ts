import type { SelectPassThroughOptions } from 'primevue/select';

const select: SelectPassThroughOptions = {
  root: ({ state, props }) => ({
    class: [
      'flex h-11 w-full cursor-pointer items-center rounded-md border border-edge bg-panel select-none',
      'transition-colors duration-150 hover:border-ink-soft',
      { 'outline-2 outline-offset-2 outline-busy': state.focused, 'pointer-events-none opacity-50': props.disabled },
    ],
  }),
  label: { class: 'min-w-0 flex-1 truncate px-3 outline-none' },
  dropdown: { class: 'flex w-10 shrink-0 items-center justify-center text-ink-soft' },
  loadingIcon: { class: 'animate-spin' },
  overlay: { class: 'rounded-md border border-line bg-panel text-ink shadow-lg' },
  header: { class: 'border-b border-line p-2' },
  pcFilterContainer: { root: { class: 'relative' } },
  pcFilterIconContainer: { root: { class: 'absolute top-1/2 right-3 -translate-y-1/2 text-ink-soft' } },
  listContainer: { class: 'overflow-auto' },
  list: { class: 'p-1' },
  option: ({ context }) => ({
    class: [
      'flex min-h-10 cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5',
      { 'bg-accent-soft': context.focused, 'font-bold': context.selected },
    ],
  }),
  emptyMessage: { class: 'px-2 py-3 text-ink-soft' },
  transition: { enterFromClass: 'opacity-0', enterActiveClass: 'transition-opacity duration-100' },
};

export default select;
