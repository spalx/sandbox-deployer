import { describe, expect, it } from 'vitest';

import { canDestroy, canRedeploy, isInProgress, shortCommit } from './sandbox';
import { aSandbox } from '@/test-support/sandbox';
import type { SandboxStatus } from '@/types/sandbox';

describe('what an owner may do', () => {
  it.each<[SandboxStatus, boolean, boolean, boolean]>([
    ['queued', true, false, true],
    ['deploying', true, false, true],
    ['running', false, true, true],
    ['failed', false, true, true],
    ['destroying', false, false, false],
  ])('in state %s', (status, inProgress, redeploy, destroy) => {
    const sandbox = aSandbox({ status });

    expect(isInProgress(status)).toBe(inProgress);
    expect(canRedeploy(sandbox)).toBe(redeploy);
    expect(canDestroy(sandbox)).toBe(destroy);
  });

  it('is nothing for another user', () => {
    const sandbox = aSandbox({ is_owner: false });

    expect(canRedeploy(sandbox)).toBe(false);
    expect(canDestroy(sandbox)).toBe(false);
  });
});

describe('shortCommit', () => {
  it('keeps seven characters, and is empty before a commit is known', () => {
    expect(shortCommit('a1b2c3d4e5f6')).toBe('a1b2c3d');
    expect(shortCommit(null)).toBe('');
  });
});
