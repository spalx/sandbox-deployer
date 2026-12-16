import { beforeEach, describe, expect, it, vi } from 'vitest';

let systemChanges: (event: { matches: boolean }) => void;

async function load(systemIsDark: boolean) {
  vi.resetModules();
  vi.stubGlobal('matchMedia', () => ({
    matches: systemIsDark,
    addEventListener: (_event: string, listener: typeof systemChanges) => (systemChanges = listener),
  }));
  const theme = await import('./theme');
  theme.applyTheme();
  return theme;
}

const shown = () => document.documentElement.dataset.theme;

describe('theme', () => {
  beforeEach(() => localStorage.clear());

  it('follows the system until the user chooses', async () => {
    const { toggleTheme } = await load(true);
    expect(shown()).toBe('dark');

    systemChanges({ matches: false });
    expect(shown()).toBe('light');

    toggleTheme();
    expect(shown()).toBe('dark');
    systemChanges({ matches: false });
    expect(shown()).toBe('dark');
  });

  it('remembers the choice', async () => {
    (await load(false)).toggleTheme();
    expect(shown()).toBe('dark');

    await load(false);
    expect(shown()).toBe('dark');
  });

  it('starts light on a light system', async () => {
    await load(false);

    expect(shown()).toBe('light');
  });
});
