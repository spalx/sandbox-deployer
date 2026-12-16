import { AuditLogAction } from '@spalx/audit-log-pkg';
import { GetAllRestQueryParams } from '@spalx/rest-pkg';
import { CorrelatedMessage, TransportAdapterName } from '@spalx/transport-pkg';

import auditLogController from '@/controllers/audit-log.controller';
import GetLogsCommand from './get-logs.command';

jest.mock('@/controllers/audit-log.controller', () => ({
  __esModule: true,
  default: { createLog: jest.fn(), getLogs: jest.fn() },
}));

function buildRequest(): CorrelatedMessage<GetAllRestQueryParams> {
  return CorrelatedMessage.create(
    'c0ffee00-0000-4000-8000-000000000001',
    AuditLogAction.GetLogs,
    TransportAdapterName.HTTP,
    { page: 1, limit: 10, fields: [], filters: [], sort: [] }
  );
}

describe('GetLogsCommand - execute', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should pass the request to the controller and return the page of logs', async () => {
    // Arrange
    const req = buildRequest();
    const page = { results: [{ author: { id: 'u1', name: 'Dana' }, action: 'a1', meta: {} }], count: 1 };
    jest.mocked(auditLogController.getLogs).mockResolvedValueOnce(page);

    // Act
    const result = await new GetLogsCommand().execute(req);

    // Assert
    expect(result).toBe(page);
    expect(jest.mocked(auditLogController.getLogs).mock.calls).toEqual([[req]]);
    expect(auditLogController.createLog).not.toHaveBeenCalled();
  });

  it('should pass a controller error through', async () => {
    const error = new Error('page must be greater than 0');
    jest.mocked(auditLogController.getLogs).mockRejectedValueOnce(error);

    await expect(new GetLogsCommand().execute(buildRequest())).rejects.toBe(error);
  });
});
