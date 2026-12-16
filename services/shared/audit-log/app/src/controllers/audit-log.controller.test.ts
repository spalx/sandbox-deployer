import { AuditLogAction, LogDTO } from '@spalx/audit-log-pkg';
import { GetAllRestQueryParams } from '@spalx/rest-pkg';
import { CorrelatedMessage, TransportAdapterName } from '@spalx/transport-pkg';

import auditLogService from '@/services/audit-log/audit-log.service';
import AuditLogsDatasource from '@/datasources/audit-logs.datasource';
import AuditLogEntity from '@/entities/audit-log/audit-log.entity';
import auditLogController from './audit-log.controller';

jest.mock('@/services/audit-log/audit-log.service', () => ({
  __esModule: true,
  default: { createLog: jest.fn() },
}));

jest.mock('@/datasources/audit-logs.datasource', () => ({ __esModule: true, default: jest.fn() }));

const datasource = { output: jest.fn() };

function buildRequest<T extends object>(action: string, data: T): CorrelatedMessage<T> {
  return CorrelatedMessage.create('c0ffee00-0000-4000-8000-000000000001', action, TransportAdapterName.HTTP, data);
}

function buildLog(overrides: Record<string, unknown> = {}): LogDTO {
  return { author: { id: 'user-7', name: 'Dana' }, action: 'customer.update', ...overrides } as LogDTO;
}

const QUERY: GetAllRestQueryParams = { page: 1, limit: 10, fields: [], filters: [], sort: [] };

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(AuditLogsDatasource).mockImplementation(() => datasource as unknown as AuditLogsDatasource);
});

describe('AuditLogController - createLog', () => {
  it('should save a valid log through the service', async () => {
    // Arrange
    const log = buildLog({ target_id: 'customer-42', date: '2026-10-19', meta: { plan: '200GB' }, tokens: ['dana'] });

    // Act
    await auditLogController.createLog(buildRequest(AuditLogAction.CreateLog, log));

    // Assert
    expect(jest.mocked(auditLogService.createLog).mock.calls).toEqual([[log]]);
  });

  it.each<[string, Record<string, unknown>, string]>([
    ['an author without a name', { author: { id: 'user-7', name: '' } }, 'name cannot be empty'],
    ['an empty action', { action: '' }, 'action cannot be empty'],
    ['a date that is not a date', { date: '19/10/2026' }, 'date must be a date'],
    ['a meta that is not an object', { meta: 'plan' }, 'meta must be an object with string keys'],
    ['tokens that are not strings', { tokens: [1] }, 'expected string'],
  ])('should refuse %s before saving anything', async (_label, overrides, message) => {
    await expect(
      auditLogController.createLog(buildRequest(AuditLogAction.CreateLog, buildLog(overrides)))
    ).rejects.toMatchObject({ name: 'ZodError', message: expect.stringContaining(message) });
    expect(auditLogService.createLog).not.toHaveBeenCalled();
  });

  it('should pass a service error through', async () => {
    const error = new Error('could not serialize access');
    jest.mocked(auditLogService.createLog).mockRejectedValueOnce(error);

    await expect(auditLogController.createLog(buildRequest(AuditLogAction.CreateLog, buildLog()))).rejects.toBe(error);
  });
});

describe('AuditLogController - getLogs', () => {
  it('should list each log as its output, with the total count', async () => {
    // Arrange
    const logs = [
      Object.assign(new AuditLogEntity(), { author: { id: 'u1', name: 'Dana' }, action: 'a1', meta: null }),
      Object.assign(new AuditLogEntity(), { author: { id: 'u2', name: 'Noa' }, action: 'a2', meta: { x: 1 } }),
    ];
    datasource.output.mockResolvedValueOnce([logs, 12]);

    // Act
    const result = await auditLogController.getLogs(buildRequest(AuditLogAction.GetLogs, QUERY));

    // Assert
    expect(AuditLogsDatasource).toHaveBeenCalledWith(QUERY);
    expect(result).toEqual({ results: logs.map((log) => log.output()), count: 12 });
  });

  it.each<[string, Record<string, unknown>, string]>([
    ['a page below 1', { page: 0 }, 'page must be greater than 0'],
    ['a limit that is not a number', { limit: 'ten' }, 'limit must be an integer'],
    [
      'an unknown filter operator',
      { filters: [{ name: 'action', operator: 'Like', values: ['a'] }] },
      'Invalid option',
    ],
  ])('should refuse %s before querying', async (_label, overrides, message) => {
    const query = { ...QUERY, ...overrides } as GetAllRestQueryParams;

    await expect(auditLogController.getLogs(buildRequest(AuditLogAction.GetLogs, query))).rejects.toMatchObject({
      name: 'ZodError',
      message: expect.stringContaining(message),
    });
    expect(AuditLogsDatasource).not.toHaveBeenCalled();
  });

  it('should pass a database error through', async () => {
    const error = new Error('relation "audit_logs" does not exist');
    datasource.output.mockRejectedValueOnce(error);

    await expect(auditLogController.getLogs(buildRequest(AuditLogAction.GetLogs, QUERY))).rejects.toBe(error);
  });
});
