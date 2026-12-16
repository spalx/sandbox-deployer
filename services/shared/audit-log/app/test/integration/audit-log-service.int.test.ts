import appDataSource from '@/common/db/app-data-source';
import AuditLogEntity from '@/entities/audit-log/audit-log.entity';
import AuditLogTokenEntity from '@/entities/audit-log-token/audit-log-token.entity';
import auditLogService from '@/services/audit-log/audit-log.service';
import * as tokenHashModule from '@/common/token-hash';
import { AuditLogAction } from '@spalx/audit-log-pkg';
import { CorrelatedMessage, TransportAdapterName } from '@spalx/transport-pkg';
import auditLogController from '@/controllers/audit-log.controller';
import { tokenHash } from '@/common/token-hash';
import { countRows } from '../factories/audit-log.factory';

async function tokensOf(logId: string): Promise<string[]> {
  const rows = await appDataSource.getRepository(AuditLogTokenEntity).find({ where: { logId } });
  return rows.map((row) => row.tokenValue).sort();
}

describe('AuditLogService against the database', () => {
  it('should_store_the_author_name_and_meta_encrypted_and_list_them_unchanged', async () => {
    // Act
    await auditLogService.createLog({
      author: { id: 'u1', name: 'Dana Levi' },
      action: 'customer.update',
      meta: { passport: 'AB123456' },
      tokens: ['AB123456'],
    });

    // Assert
    const raw = JSON.stringify(await appDataSource.query(`SELECT * FROM audit_logs`));
    const rawTokens = JSON.stringify(await appDataSource.query(`SELECT * FROM audit_logs_tokens`));
    expect(raw).not.toContain('Dana Levi');
    expect(raw).not.toContain('AB123456');
    expect(rawTokens).not.toMatch(/ab123456/i);
    const { results } = await auditLogController.getLogs(
      CorrelatedMessage.create(
        'c0ffee00-0000-4000-8000-000000000001',
        AuditLogAction.GetLogs,
        TransportAdapterName.HTTP,
        {
          page: 1,
          limit: 10,
          fields: [],
          filters: [],
          sort: [],
        }
      )
    );
    expect(results).toEqual([
      {
        author: { id: 'u1', name: 'Dana Levi' },
        action: 'customer.update',
        target_id: null,
        date: expect.any(Date),
        meta: { passport: 'AB123456' },
      },
    ]);
  });

  it('should save a log with every field, meta as JSON, and its tokens as rows', async () => {
    // Act
    await auditLogService.createLog({
      author: { id: 'user-7', name: 'Dana' },
      action: 'customer.update',
      target_id: 'customer-42',
      date: new Date('2026-10-19T10:00:00.000Z'),
      meta: { plan: '200GB', price: 49.9, previous: { plan: '50GB' } },
      tokens: ['dana', '0501234567'],
    });

    // Assert
    const [log] = await appDataSource.getRepository(AuditLogEntity).find();
    expect(log).toMatchObject({
      author_id: 'user-7',
      author_name: 'Dana',
      action: 'customer.update',
      target_id: 'customer-42',
      meta: { plan: '200GB', price: 49.9, previous: { plan: '50GB' } },
    });
    expect(log.date).toBeInstanceOf(Date);
    expect(await tokensOf(log.id)).toEqual([tokenHash('0501234567'), tokenHash('dana')].sort());
  });

  it('should save a log without tokens, target or meta', async () => {
    await auditLogService.createLog({ author: { id: 'user-7', name: 'Dana' }, action: 'login' });

    const [log] = await appDataSource.getRepository(AuditLogEntity).find();
    expect(log).toMatchObject({ action: 'login', target_id: null, meta: null });
    expect(log.date).toBeInstanceOf(Date);
    expect(await countRows('audit_logs_tokens')).toBe(0);
  });

  it('should save a token repeated in one log once', async () => {
    await auditLogService.createLog({
      author: { id: 'user-7', name: 'Dana' },
      action: 'customer.update',
      tokens: ['dana', 'dana', '0501234567'],
    });

    const [log] = await appDataSource.getRepository(AuditLogEntity).find();
    expect(await tokensOf(log.id)).toEqual([tokenHash('0501234567'), tokenHash('dana')].sort());
  });

  it('should_store_a_token_longer_than_the_column_as_its_hash', async () => {
    // Act
    await auditLogService.createLog({
      author: { id: 'user-7', name: 'Dana' },
      action: 'customer.update',
      tokens: ['x'.repeat(300)],
    });

    // Assert
    const [log] = await appDataSource.getRepository(AuditLogEntity).find();
    expect(await tokensOf(log.id)).toEqual([tokenHash('x'.repeat(300))]);
  });

  it('should leave no half-saved log when a token cannot be saved', async () => {
    // Arrange
    jest.spyOn(tokenHashModule, 'tokenHash').mockImplementationOnce(() => {
      throw new Error('token could not be hashed');
    });

    // Act
    const act = auditLogService.createLog({
      author: { id: 'user-7', name: 'Dana' },
      action: 'customer.update',
      tokens: ['dana'],
    });

    // Assert
    await expect(act).rejects.toThrow('token could not be hashed');

    expect(await countRows('audit_logs')).toBe(0);
    expect(await countRows('audit_logs_tokens')).toBe(0);
  });

  describe('isolation', () => {
    it('should see only the logs it saved (first)', async () => {
      await auditLogService.createLog({ author: { id: 'u1', name: 'Dana' }, action: 'first' });

      expect(await countRows('audit_logs')).toBe(1);
    });

    it('should see only the logs it saved (second)', async () => {
      await auditLogService.createLog({ author: { id: 'u1', name: 'Dana' }, action: 'second' });

      const logs = await appDataSource.getRepository(AuditLogEntity).find();
      expect(logs.map((log) => log.action)).toEqual(['second']);
    });
  });
});
