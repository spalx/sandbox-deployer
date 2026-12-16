import { Job } from 'bullmq';
import { logger } from '@spalx/common-loggers-pkg';

import auditLogController from '@/controllers/audit-log.controller';
import { Worker as FakeWorker } from '../../../test/mocks/bullmq';
import auditLogWorker from './audit-log.worker';

jest.mock('@/controllers/audit-log.controller', () => ({
  __esModule: true,
  default: { createLog: jest.fn(), getLogs: jest.fn() },
}));

describe('AuditLogWorker', () => {
  let built: FakeWorker;

  beforeAll(() => {
    const before = FakeWorker.instances.length;
    auditLogWorker.initialize();
    built = FakeWorker.instances[before];
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should work the AuditLog queue four jobs at a time', () => {
    expect(built.name).toBe('AuditLog');
    expect(built.opts).toEqual({ connection: { host: 'bull-db.invalid', port: 6379 }, concurrency: 4 });
  });

  it('should hand a CreateLog job data to the controller', async () => {
    // Arrange
    const data = { correlation_id: 'c0ffee00', data: { action: 'customer.update' } };

    // Act
    await built.processor({ name: 'CreateLog', id: 'job-1', data } as Job);

    // Assert
    expect(jest.mocked(auditLogController.createLog).mock.calls).toEqual([[data]]);
  });

  it('should fail the job when the controller fails', async () => {
    const error = new Error('Kafka producer is disconnected');
    jest.mocked(auditLogController.createLog).mockRejectedValueOnce(error);

    await expect(built.processor({ name: 'CreateLog', id: 'job-1', data: {} } as Job)).rejects.toBe(error);
  });

  it('should log a job it has no handler for', async () => {
    await built.processor({ name: 'DeleteLog', id: 'job-2', data: {} } as Job);

    expect(auditLogController.createLog).not.toHaveBeenCalled();
    expect(jest.mocked(logger.error).mock.calls).toEqual([['No handler found for job: DeleteLog in queue: AuditLog']]);
  });
});
