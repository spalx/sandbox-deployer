import { auditLogService as auditLogClient } from '@spalx/audit-log-pkg';
import { logger } from '@spalx/common-loggers-pkg';

import { AuditEntry } from '@/interfaces/audit.interface';

class AuditLogService {
  // Never awaited by the action it records, and never fails it.
  record(entry: AuditEntry): void {
    void this.write(entry);
  }

  private async write({ action, author, targetId, details }: AuditEntry): Promise<void> {
    try {
      await auditLogClient.createLog({
        action,
        author: { id: author.id, name: author.name },
        target_id: targetId,
        ...(details ? { meta: details } : {}),
      });
    } catch (error) {
      logger.error('Could not write an audit entry', {
        action,
        targetId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}

export default new AuditLogService();
