import type { MenuPassThroughOptions } from 'primevue/menu';

const menu: MenuPassThroughOptions = {
  root: { class: 'min-w-56 rounded-md border border-line bg-panel p-1 text-ink shadow-lg' },
  list: { class: 'outline-none' },
  separator: { class: 'my-1 border-t border-line' },
  itemContent: ({ context }) => ({ class: ['rounded-sm', { 'bg-accent-soft': context.focused }] }),
  itemLink: { class: 'flex min-h-10 cursor-pointer items-center gap-3 px-3 py-2' },
  itemIcon: { class: 'text-ink-soft' },
  transition: { enterFromClass: 'opacity-0', enterActiveClass: 'transition-opacity duration-100' },
};

export default menu;
