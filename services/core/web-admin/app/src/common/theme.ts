import { ref } from 'vue';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'theme';

const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)');
const stored = localStorage.getItem(STORAGE_KEY);

export const theme = ref<Theme>('light');

function show(value: Theme): void {
  theme.value = value;
  document.documentElement.dataset.theme = value;
}

export function applyTheme(): void {
  const chosen = stored === 'light' || stored === 'dark' ? stored : null;
  show(chosen ?? (systemPrefersDark.matches ? 'dark' : 'light'));
  systemPrefersDark.addEventListener('change', ({ matches }) => {
    if (!localStorage.getItem(STORAGE_KEY)) show(matches ? 'dark' : 'light');
  });
}

export function toggleTheme(): void {
  show(theme.value === 'dark' ? 'light' : 'dark');
  localStorage.setItem(STORAGE_KEY, theme.value);
}
