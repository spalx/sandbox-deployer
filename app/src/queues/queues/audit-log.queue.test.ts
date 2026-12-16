import { Queue as FakeQueue } from '../../../test/mocks/bullmq';
import auditLogQueue from './audit-log.queue';

describe('AuditLogQueue - initialize', () => {
  it('should build the AuditLog queue with the default job options', () => {
    // Act
    auditLogQueue.initialize();

    // Assert
    const built = auditLogQueue.queue as unknown as FakeQueue;
    expect(built.name).toBe('AuditLog');
    expect(built.opts).toEqual({
      connection: { host: 'bull-db.invalid', port: 6379 },
      defaultJobOptions: { removeOnComplete: true, removeOnFail: true },
    });
  });
});
