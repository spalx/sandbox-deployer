import appDataSource from '@/common/db/app-data-source';
import AuditLogEntity from '@/entities/audit-log/audit-log.entity';
import AuditLogTokenEntity from '@/entities/audit-log-token/audit-log-token.entity';
import { tokenHash } from '@/common/token-hash';

export interface AuditLogData {
  author?: { id: string; name: string };
  action?: string;
  target_id?: string;
  date?: Date;
  meta?: Record<string, unknown> | null;
  // Stored hashed, as the service stores them.
  tokens?: string[];
}

// Logs are saved directly rather than through the service, so each test can set every field and date.
export async function createAuditLog(data: AuditLogData = {}): Promise<AuditLogEntity> {
  const { author = { id: 'user-7', name: 'Dana' }, tokens, ...fields } = data;
  const log = await appDataSource.getRepository(AuditLogEntity).save(
    Object.assign(new AuditLogEntity(), {
      author_id: author.id,
      author_name: author.name,
      action: 'customer.update',
      date: new Date('2026-10-18T08:00:00.000Z'),
      meta: null,
      ...fields,
    })
  );

  if (tokens?.length) {
    await appDataSource
      .getRepository(AuditLogTokenEntity)
      .insert(tokens.map((token) => ({ logId: log.id, tokenValue: tokenHash(token) as string })));
  }

  return log;
}

export async function countRows(table: 'audit_logs' | 'audit_logs_tokens'): Promise<number> {
  const [row] = await appDataSource.query<{ count: string }[]>(`SELECT COUNT(*) AS count FROM ${table}`);
  return Number(row.count);
}
