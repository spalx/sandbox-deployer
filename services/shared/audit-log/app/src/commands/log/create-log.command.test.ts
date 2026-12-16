import { AuditLogAction, LogDTO } from '@spalx/audit-log-pkg';
import { CorrelatedMessage, TransportAdapterName } from '@spalx/transport-pkg';

import auditLogQueue from '@/queues/queues/audit-log.queue';
import CreateLogCommand from './create-log.command';

jest.mock('@/queues/queues/audit-log.queue', () => ({
  __esModule: true,
  default: { add: jest.fn() },
}));

function buildRequest(): CorrelatedMessage<LogDTO> {
  return CorrelatedMessage.create(
    'c0ffee00-0000-4000-8000-000000000001',
    AuditLogAction.CreateLog,
    TransportAdapterName.HTTP,
    { author: { id: 'user-7', name: 'Dana' }, action: 'customer.update' }
  );
}

describe('CreateLogCommand - execute', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should queue the whole request as a CreateLog job under its id at critical priority', async () => {
    // Arrange
    const req = buildRequest();

    // Act
    await new CreateLogCommand().execute(req);

    // Assert
    expect(jest.mocked(auditLogQueue.add).mock.calls).toEqual([['CreateLog', req, { jobId: req.id, priority: 1 }]]);
  });

  it('should resolve with nothing', async () => {
    await expect(new CreateLogCommand().execute(buildRequest())).resolves.toBeUndefined();
  });

  it('should pass a queue error through', async () => {
    const error = new Error('Queue "AuditLog" has not been initialized yet.');
    jest.mocked(auditLogQueue.add).mockRejectedValueOnce(error);

    await expect(new CreateLogCommand().execute(buildRequest())).rejects.toBe(error);
  });
});
