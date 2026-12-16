import { AuditLogAction } from '@spalx/audit-log-pkg';
import { GetAllRestQueryParams, RestFilterField, RestFilterFieldOperator } from '@spalx/rest-pkg';
import { CorrelatedMessage, TransportAdapterName } from '@spalx/transport-pkg';

import appDataSource from '@/common/db/app-data-source';
import { isEncryptedValue } from '@/common/crypto/column-encryption';
import auditLogController from '@/controllers/audit-log.controller';
import { EncryptAuditLogs1779990000000 } from '@/migrations/1779990000000-EncryptAuditLogs';

async function run(direction: 'up' | 'down'): Promise<void> {
  const queryRunner = appDataSource.createQueryRunner();
  try {
    await queryRunner.startTransaction();
    try {
      await new EncryptAuditLogs1779990000000()[direction](queryRunner);
      await queryRunner.commitTransaction();
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    }
  } finally {
    await queryRunner.release();
  }
}

async function columnsOf(table: string): Promise<string[]> {
  const rows: { column_name: string }[] = await appDataSource.query(
    `SELECT column_name FROM information_schema.columns WHERE table_name = $1`,
    [table]
  );
  return rows.map((row) => row.column_name);
}

async function indexesOf(table: string): Promise<string[]> {
  const rows: { indexname: string }[] = await appDataSource.query(
    `SELECT indexname FROM pg_indexes WHERE tablename = $1`,
    [table]
  );
  return rows.map((row) => row.indexname);
}

// A log as it was stored before the migration, written while the schema is reverted.
async function seedPlainLog(author: unknown, meta: unknown, tokens: string[]): Promise<string> {
  const [log]: { id: string }[] = await appDataSource.query(
    `INSERT INTO audit_logs (author, action, meta) VALUES ($1::jsonb, 'customer.update', $2::jsonb) RETURNING id`,
    [JSON.stringify(author), meta === null ? null : JSON.stringify(meta)]
  );
  for (const token of tokens) {
    await appDataSource.query(`INSERT INTO audit_logs_tokens (log_id, token_value) VALUES ($1, $2)`, [log.id, token]);
  }
  return log.id;
}

function list(filters: RestFilterField[]) {
  return auditLogController.getLogs(
    CorrelatedMessage.create<GetAllRestQueryParams>(
      'c0ffee00-0000-4000-8000-000000000001',
      AuditLogAction.GetLogs,
      TransportAdapterName.HTTP,
      { page: 1, limit: 50, fields: [], filters, sort: [] }
    )
  );
}

describe('EncryptAuditLogs migration', () => {
  beforeEach(async () => {
    await run('down');
  });

  afterEach(async () => {
    if (!(await columnsOf('audit_logs')).includes('author_id')) {
      await appDataSource.query(`TRUNCATE audit_logs, audit_logs_tokens CASCADE`);
      await run('up');
    }
  });

  it('should_encrypt_existing_entries_so_they_read_back_unchanged_and_an_exact_search_still_finds_them', async () => {
    // Arrange
    const id = await seedPlainLog({ id: 'u1', name: 'Dana Levi' }, { phone: '0541234567', nested: { a: 1 } }, [
      '0541234567',
      'dana levi',
    ]);
    await seedPlainLog({ id: 'u2', name: 'Noa' }, null, []);

    // Act
    await run('up');

    // Assert
    const [raw]: { author_id: string; author_name: string; meta: string }[] = await appDataSource.query(
      `SELECT author_id, author_name, meta FROM audit_logs WHERE id = $1`,
      [id]
    );
    expect(raw.author_id).toBe('u1');
    expect(isEncryptedValue(raw.author_name)).toBe(true);
    expect(isEncryptedValue(raw.meta)).toBe(true);
    expect(JSON.stringify(await appDataSource.query(`SELECT * FROM audit_logs_tokens`))).not.toContain('0541234567');
    const { results } = await list([{ name: 'meta', operator: RestFilterFieldOperator.Equal, values: ['0541234567'] }]);
    expect(results).toEqual([
      {
        author: { id: 'u1', name: 'Dana Levi' },
        action: 'customer.update',
        target_id: null,
        date: expect.any(Date),
        meta: { phone: '0541234567', nested: { a: 1 } },
      },
    ]);
    const byAuthor = await list([{ name: 'author_id', operator: RestFilterFieldOperator.Equal, values: ['u2'] }]);
    expect(byAuthor.results.map((log) => log.author)).toEqual([{ id: 'u2', name: 'Noa' }]);
  });

  it('should_drop_tokens_that_hold_no_value_and_merge_tokens_that_differ_only_in_case', async () => {
    // Arrange
    const id = await seedPlainLog({ id: 'u1', name: 'Dana' }, {}, ['[object object]', 'Dana', 'dana', '  ']);

    // Act
    await run('up');

    // Assert
    const tokens: unknown[] = await appDataSource.query(`SELECT token_value FROM audit_logs_tokens WHERE log_id = $1`, [
      id,
    ]);
    expect(tokens).toHaveLength(1);
    const { results } = await list([{ name: 'meta', operator: RestFilterFieldOperator.Equal, values: ['DANA'] }]);
    expect(results).toHaveLength(1);
  });

  it('should_replace_the_trigram_index_with_an_exact_match_index', async () => {
    // Act
    await run('up');

    // Assert
    const indexes = await indexesOf('audit_logs_tokens');
    expect(indexes).not.toContain('idx_tokens_value_trgm');
    expect(indexes).toContain('idx_audit_logs_tokens_value');
    expect(await indexesOf('audit_logs')).toContain('idx_audit_logs_author_id');
  });

  it('should_fail_naming_the_entry_and_change_nothing_when_an_author_cannot_be_read', async () => {
    // Arrange
    await seedPlainLog({ id: 'u1', name: 'Dana' }, { a: 1 }, ['dana']);
    const broken = await seedPlainLog('not an author', null, []);

    // Act
    const act = run('up');

    // Assert
    await expect(act).rejects.toThrow(`audit_logs ${broken}`);
    expect(await columnsOf('audit_logs')).not.toContain('author_id');
    const tokens: { token_value: string }[] = await appDataSource.query(`SELECT token_value FROM audit_logs_tokens`);
    expect(tokens).toEqual([{ token_value: 'dana' }]);
  });

  it('should_restore_the_previous_shape_and_readable_values_when_reverted', async () => {
    // Arrange
    const id = await seedPlainLog({ id: 'u1', name: 'Dana' }, { plan: '200GB' }, ['dana']);
    await run('up');

    // Act
    await run('down');

    // Assert
    const [row]: { author: unknown; meta: unknown }[] = await appDataSource.query(
      `SELECT author, meta FROM audit_logs WHERE id = $1`,
      [id]
    );
    expect(row).toEqual({ author: { id: 'u1', name: 'Dana' }, meta: { plan: '200GB' } });
    expect(await indexesOf('audit_logs_tokens')).toContain('idx_tokens_value_trgm');
  });
});
