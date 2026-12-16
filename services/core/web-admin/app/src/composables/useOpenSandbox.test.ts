import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { answerWith, sent } from '@/test-support/api';
import { useNotify } from './useNotify';
import { useOpenSandbox } from './useOpenSandbox';

const add = vi.hoisted(() => vi.fn());
vi.mock('primevue/usetoast', () => ({ useToast: () => ({ add }) }));

const url = 'https://sbx-1.sandboxes.test/__sandbox/enter?ticket=a';

function aTab() {
  return { opener: {}, document: { title: '' }, location: { replace: vi.fn() }, close: vi.fn() };
}

beforeEach(() => {
  setActivePinia(createPinia());
  add.mockClear();
});

describe('useOpenSandbox', () => {
  it('opens the tab during the click, cuts it off, then sends it to the ticket address', async () => {
    const tab = aTab();
    const open = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
    answerWith(() => ({ data: { url } }));
    const { opening, openSandbox } = useOpenSandbox();

    const done = openSandbox('1');
    expect(open).toHaveBeenCalledWith('about:blank', '_blank');
    expect(tab.opener).toBeNull();
    expect(opening.value).toBe(true);
    await done;

    expect(tab.location.replace).toHaveBeenCalledWith(url);
    expect(opening.value).toBe(false);
  });

  it.each([
    [{ status: 409, data: { message: 'The sandbox is not running' } }, 'The sandbox is not running'],
    [{ data: { url: 'javascript:alert(1)' } }, 'The server gave an address that cannot be opened.'],
  ])('closes the tab and explains', async (answer, detail) => {
    const tab = aTab();
    vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
    answerWith(() => answer);

    await useOpenSandbox().openSandbox('1');

    expect(tab.close).toHaveBeenCalled();
    expect(tab.location.replace).not.toHaveBeenCalled();
    expect(add).toHaveBeenCalledWith(expect.objectContaining({ severity: 'error', detail }));
  });

  it('asks to allow pop-ups when the browser blocked the tab, and spends no ticket', async () => {
    vi.spyOn(window, 'open').mockReturnValue(null);
    answerWith(() => ({ data: { url } }));

    await useOpenSandbox().openSandbox('1');

    expect(sent).toHaveLength(0);
    expect(add).toHaveBeenCalledWith(expect.objectContaining({ detail: expect.stringContaining('Allow pop-ups') }));
  });
});

describe('useNotify', () => {
  it('shows a success without details', () => {
    useNotify().notifySuccess('Dana can now sign in');

    expect(add).toHaveBeenCalledWith(expect.objectContaining({ severity: 'success', summary: 'Dana can now sign in' }));
  });
});
