import { auditLogService as auditLogClient } from '@spalx/audit-log-pkg';
import { logger } from '@spalx/common-loggers-pkg';

import { AuditAction } from '@/common/constants/audit.constants';
import { buildUser } from '../../../test/support/factories';
import auditLogService from './audit-log.service';

const entry = { action: AuditAction.CreateSandbox, author: buildUser(), targetId: 'sandbox-1' };

describe('AuditLogService - record', () => {
  it('should write who did what, and nothing more about them', () => {
    const createLog = jest.spyOn(auditLogClient, 'createLog').mockResolvedValue(undefined);

    auditLogService.record({ ...entry, details: { branch: 'main' } });
    auditLogService.record(entry);

    const written = {
      action: 'sandbox.create',
      author: { id: entry.author.id, name: entry.author.name },
      target_id: 'sandbox-1',
    };
    expect(createLog).toHaveBeenNthCalledWith(1, { ...written, meta: { branch: 'main' } });
    expect(createLog).toHaveBeenNthCalledWith(2, written);
  });

  it.each([new Error('down'), 'down'])('should only log a failed write (%p)', async (failure) => {
    jest.spyOn(auditLogClient, 'createLog').mockRejectedValue(failure);

    auditLogService.record(entry);
    await new Promise(setImmediate);

    expect(logger.error).toHaveBeenCalledWith(expect.any(String), {
      action: 'sandbox.create',
      targetId: 'sandbox-1',
      error: 'down',
    });
  });
});
