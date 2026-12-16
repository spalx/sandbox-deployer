import { CorrelatedMessage, transportService } from '@spalx/transport-pkg';
import { logger } from '@spalx/common-loggers-pkg';

import { buildSandbox } from '../../../test/factories/sandbox.factory';
import eventBroadcaster from './event-broadcaster.service';

const CAPACITY = {
  total: 3,
  used: 1,
  free: 2,
  maximum: 3,
  limited_by: 'maximum' as const,
  per_sandbox: { cpus: 2, memory_mb: 4_096, disk_gb: 20 },
};
const LOG = { sandbox_id: 's', owner_id: 'o', is_public: false, deployment_id: 'd', sequence: 1, text: 'a' };

describe('EventBroadcaster', () => {
  let sent: CorrelatedMessage[];
  let broadcast: jest.SpyInstance;

  beforeEach(() => {
    sent = [];
    broadcast = jest.spyOn(transportService, 'broadcast').mockImplementation(async (message) => {
      sent.push(message);
    });
  });

  it('should send each event over Kafka with its data', async () => {
    const sandbox = buildSandbox().output();

    await eventBroadcaster.didChangeSandbox(sandbox);
    await eventBroadcaster.didRemoveSandbox({ id: 's', owner_id: 'o', is_public: true });
    await eventBroadcaster.didChangeCapacity(CAPACITY);
    await eventBroadcaster.didAppendLog(LOG);

    expect(sent.map(({ transport }) => transport)).toEqual(['Kafka', 'Kafka', 'Kafka', 'Kafka']);
    expect(sent.map(({ action, data }) => [action, data])).toEqual([
      ['deployer.didChangeSandbox', { sandbox }],
      ['deployer.didRemoveSandbox', { id: 's', owner_id: 'o', is_public: true }],
      ['deployer.didChangeCapacity', CAPACITY],
      ['deployer.didAppendLog', LOG],
    ]);
  });

  it('should keep the order when an earlier event takes longer', async () => {
    const finished: number[] = [];
    broadcast.mockImplementation(async ({ data }: CorrelatedMessage<typeof LOG>) => {
      await new Promise((resolve) => setTimeout(resolve, data.sequence === 1 ? 20 : 0));
      finished.push(data.sequence);
    });

    await Promise.all([1, 2, 3].map((sequence) => eventBroadcaster.didAppendLog({ ...LOG, sequence })));

    expect(finished).toEqual([1, 2, 3]);
  });

  it('should tell when everything given so far was sent', async () => {
    void eventBroadcaster.didAppendLog(LOG);
    void eventBroadcaster.didAppendLog({ ...LOG, sequence: 2 });

    await eventBroadcaster.sent();

    expect(sent).toHaveLength(2);
  });

  it('should log a failed event and go on with the next', async () => {
    broadcast.mockRejectedValueOnce(new Error('broker unavailable'));

    await eventBroadcaster.didAppendLog(LOG);
    await eventBroadcaster.didAppendLog({ ...LOG, sequence: 2 });

    expect(logger.error).toHaveBeenCalledWith('An event could not be sent', {
      action: 'deployer.didAppendLog',
      error: 'broker unavailable',
    });
    expect(sent).toHaveLength(1);
  });
});
