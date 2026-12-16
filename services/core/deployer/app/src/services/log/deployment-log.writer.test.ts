import { logger } from '@spalx/common-loggers-pkg';

import deploymentLogRepository from '@/repositories/deployment-log.repository';
import sandboxRepository from '@/repositories/sandbox.repository';
import eventBroadcaster from '@/services/events/event-broadcaster.service';
import { buildSandbox, DEPLOYMENT_ID, SANDBOX_ID } from '../../../test/factories/sandbox.factory';
import DeploymentLogWriter from './deployment-log.writer';

jest.mock('@/repositories/deployment-log.repository', () => ({
  __esModule: true,
  default: { append: jest.fn(), trim: jest.fn() },
}));
jest.mock('@/repositories/sandbox.repository', () => ({ __esModule: true, default: { findById: jest.fn() } }));
jest.mock('@/services/events/event-broadcaster.service', () => ({
  __esModule: true,
  default: { didAppendLog: jest.fn() },
}));

const append = jest.mocked(deploymentLogRepository.append);

describe('DeploymentLogWriter', () => {
  let log: DeploymentLogWriter;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.mocked(sandboxRepository.findById).mockResolvedValue(buildSandbox({ is_public: true }));
    append.mockReset().mockResolvedValue(undefined);
    log = new DeploymentLogWriter({
      deploymentId: DEPLOYMENT_ID,
      sandboxId: SANDBOX_ID,
      secrets: ['example-token-value'],
    });
  });

  afterEach(async () => {
    await log.close();
    jest.useRealTimers();
  });

  it('should store and announce what was written about once a second', async () => {
    log.writeLine('Creating the sandbox');
    log.writeLine('Fetching the branch main');
    expect(append).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(1_000);

    const part = { sequence: 1, text: 'Creating the sandbox\nFetching the branch main\n' };
    expect(append.mock.calls).toEqual([[DEPLOYMENT_ID, [part]]]);
    expect(jest.mocked(eventBroadcaster.didAppendLog).mock.calls).toEqual([
      [{ sandbox_id: SANDBOX_ID, owner_id: 'owner-1', is_public: true, deployment_id: DEPLOYMENT_ID, ...part }],
    ]);
  });

  it('should store nothing while nothing is written', async () => {
    await jest.advanceTimersByTimeAsync(5_000);

    expect(append).not.toHaveBeenCalled();
  });

  it('should store the rest when it is closed, and nothing after', async () => {
    log.writeLine('a');
    await jest.advanceTimersByTimeAsync(1_000);
    log.writeLine('b');

    await log.close();
    await jest.advanceTimersByTimeAsync(5_000);

    expect(append.mock.calls.map(([, parts]) => parts)).toEqual([
      [{ sequence: 1, text: 'a\n' }],
      [{ sequence: 2, text: 'b\n' }],
    ]);
  });

  it('should mask the output of a command, also when the command fails', async () => {
    const failure = new Error('status 3');
    const run = log.capture(async (onOutput) => {
      onOutput(Buffer.from('token: example-tok'));
      onOutput(Buffer.from('en-value, then example-'));
      throw failure;
    });
    await expect(run).rejects.toBe(failure);
    log.writeLine('Failed: example-token-value');

    await log.close();

    expect(append.mock.calls[0][1]).toEqual([
      { sequence: 1, text: 'token: [secret], then example-\nFailed: [secret]\n' },
    ]);
  });

  it('should split a long output into parts', async () => {
    await log.capture(async (onOutput) => onOutput(Buffer.from('x'.repeat(130_000))));

    await log.close();

    expect(append.mock.calls[0][1].map(({ sequence, text }) => [sequence, text.length])).toEqual([
      [1, 64_000],
      [2, 64_000],
      [3, 2_000],
    ]);
  });

  it('should drop the oldest parts once the log is too long', async () => {
    for (let round = 0; round < 3; round += 1) {
      await log.capture(async (onOutput) => onOutput(Buffer.from('x'.repeat(960_000))));
      await jest.advanceTimersByTimeAsync(1_000);
    }

    // 45 parts of 64,000 were written, of which 31 fit into 2,000,000.
    expect(jest.mocked(deploymentLogRepository.trim).mock.calls).toEqual([[DEPLOYMENT_ID, 14]]);
  });

  it('should go on after a part that could not be stored', async () => {
    append.mockRejectedValueOnce(new Error('connection lost'));
    log.writeLine('lost');
    await jest.advanceTimersByTimeAsync(1_000);
    log.writeLine('kept');

    await log.close();

    expect(logger.error).toHaveBeenCalledWith('A part of a deployment log could not be stored', {
      deployment_id: DEPLOYMENT_ID,
      error: 'connection lost',
    });
    expect(append).toHaveBeenLastCalledWith(DEPLOYMENT_ID, [{ sequence: 2, text: 'kept\n' }]);
  });

  it('should announce nothing for a sandbox that is gone', async () => {
    jest.mocked(sandboxRepository.findById).mockResolvedValue(null);
    log.writeLine('a');

    await log.close();

    expect(eventBroadcaster.didAppendLog).not.toHaveBeenCalled();
  });
});
