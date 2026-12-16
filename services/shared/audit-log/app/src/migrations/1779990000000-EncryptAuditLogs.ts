import { MigrationInterface, QueryRunner } from 'typeorm';

import { columnKeys } from '@/common/crypto/column-keys';
import { decryptColumnValue, encryptColumnValue, isEncryptedValue } from '@/common/crypto/column-encryption';
import { tokenHash } from '@/common/token-hash';

const BATCH_SIZE = 500;

interface PlainLog {
  id: string;
  author: unknown;
  meta: string | null;
}

interface PlainToken {
  log_id: string;
  token_value: string;
}

function authorOf(log: PlainLog): { id: string; name: string | null } {
  const author = log.author as { id?: unknown; name?: unknown } | null;
  if (!author || typeof author !== 'object' || typeof author.id !== 'string') {
    throw new Error(`audit_logs ${log.id}: the author has no id`);
  }

  return { id: author.id, name: typeof author.name === 'string' ? author.name : null };
}

// Stores entry details and author names encrypted and search tokens as keyed hashes. Everything runs in the one
// migration transaction, so a value that cannot be converted leaves every row as it was.
export class EncryptAuditLogs1779990000000 implements MigrationInterface {
  name = 'EncryptAuditLogs1779990000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const key = columnKeys().encryption;

    await queryRunner.query(`ALTER TABLE "audit_logs" ADD COLUMN "author_id" varchar, ADD COLUMN "author_name" text`);
    await queryRunner.query(`ALTER TABLE "audit_logs" ALTER COLUMN "meta" TYPE text USING "meta"::text`);

    let lastId = '00000000-0000-0000-0000-000000000000';
    for (;;) {
      const logs: PlainLog[] = await queryRunner.query(
        `SELECT id, author, meta FROM "audit_logs" WHERE id > $1 ORDER BY id LIMIT ${BATCH_SIZE}`,
        [lastId]
      );
      if (!logs.length) break;

      for (const log of logs) {
        const author = authorOf(log);
        const meta = log.meta === null || isEncryptedValue(log.meta) ? log.meta : encryptColumnValue(log.meta, key);
        await queryRunner.query(`UPDATE "audit_logs" SET author_id = $2, author_name = $3, meta = $4 WHERE id = $1`, [
          log.id,
          author.id,
          encryptColumnValue(author.name, key),
          meta,
        ]);
      }
      lastId = logs[logs.length - 1].id;
    }

    await queryRunner.query(`ALTER TABLE "audit_logs" ALTER COLUMN "author_id" SET NOT NULL, DROP COLUMN "author"`);
    await queryRunner.query(`CREATE INDEX "idx_audit_logs_author_id" ON "audit_logs" ("author_id")`);

    await this.hashTokens(queryRunner);
  }

  // Tokens move to a new table, because two plain tokens that differ only in case share one hash and the
  // primary key would refuse the second.
  private async hashTokens(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_tokens_value_trgm"`);
    await queryRunner.query(`ALTER TABLE "audit_logs_tokens" RENAME TO "audit_logs_tokens_plain"`);
    await queryRunner.query(
      `ALTER TABLE "audit_logs_tokens_plain" RENAME CONSTRAINT "PK_audit_logs_tokens" TO "PK_audit_logs_tokens_plain"`
    );
    await queryRunner.query(
      `ALTER TABLE "audit_logs_tokens_plain" RENAME CONSTRAINT "FK_audit_logs_tokens_log" TO "FK_audit_logs_tokens_plain_log"`
    );
    await queryRunner.query(`
      CREATE TABLE "audit_logs_tokens" (
        "log_id" uuid NOT NULL,
        "token_value" varchar(255) NOT NULL,
        CONSTRAINT "PK_audit_logs_tokens" PRIMARY KEY ("log_id", "token_value"),
        CONSTRAINT "FK_audit_logs_tokens_log" FOREIGN KEY ("log_id") REFERENCES "audit_logs" ("id") ON DELETE CASCADE
      )
    `);

    let last: PlainToken = { log_id: '00000000-0000-0000-0000-000000000000', token_value: '' };
    for (;;) {
      const tokens: PlainToken[] = await queryRunner.query(
        `SELECT log_id, token_value FROM "audit_logs_tokens_plain"
          WHERE (log_id, token_value) > ($1, $2) ORDER BY log_id, token_value LIMIT ${BATCH_SIZE}`,
        [last.log_id, last.token_value]
      );
      if (!tokens.length) break;

      const rows = tokens
        .map((token) => ({ log_id: token.log_id, hash: tokenHash(token.token_value) }))
        .filter((row) => row.hash !== null);
      if (rows.length) {
        await queryRunner.query(
          `INSERT INTO "audit_logs_tokens" (log_id, token_value)
           SELECT * FROM unnest($1::uuid[], $2::varchar[]) ON CONFLICT DO NOTHING`,
          [rows.map((row) => row.log_id), rows.map((row) => row.hash)]
        );
      }
      last = tokens[tokens.length - 1];
    }

    await queryRunner.query(`DROP TABLE "audit_logs_tokens_plain"`);
    await queryRunner.query(`CREATE INDEX "idx_audit_logs_tokens_value" ON "audit_logs_tokens" ("token_value")`);
  }

  // Restores the previous shape with readable details and authors. A hash cannot be turned back into its token,
  // so the reverted entries have no tokens and the details search finds them no more.
  public async down(queryRunner: QueryRunner): Promise<void> {
    const key = columnKeys().encryption;

    await queryRunner.query(`DROP INDEX IF EXISTS "idx_audit_logs_tokens_value"`);
    await queryRunner.query(`DELETE FROM "audit_logs_tokens"`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_tokens_value_trgm" ON "audit_logs_tokens" USING gin ("token_value" gin_trgm_ops)`
    );

    await queryRunner.query(`ALTER TABLE "audit_logs" ADD COLUMN "author" jsonb`);
    let lastId = '00000000-0000-0000-0000-000000000000';
    for (;;) {
      const logs: { id: string; author_id: string; author_name: string | null; meta: string | null }[] =
        await queryRunner.query(
          `SELECT id, author_id, author_name, meta FROM "audit_logs" WHERE id > $1 ORDER BY id LIMIT ${BATCH_SIZE}`,
          [lastId]
        );
      if (!logs.length) break;

      for (const log of logs) {
        const author = { id: log.author_id, name: decryptColumnValue(log.author_name, key) ?? '' };
        const meta = isEncryptedValue(log.meta) ? decryptColumnValue(log.meta, key) : log.meta;
        await queryRunner.query(`UPDATE "audit_logs" SET author = $2, meta = $3 WHERE id = $1`, [
          log.id,
          JSON.stringify(author),
          meta,
        ]);
      }
      lastId = logs[logs.length - 1].id;
    }

    await queryRunner.query(`DROP INDEX IF EXISTS "idx_audit_logs_author_id"`);
    await queryRunner.query(
      `ALTER TABLE "audit_logs" ALTER COLUMN "author" SET NOT NULL, DROP COLUMN "author_id", DROP COLUMN "author_name"`
    );
    await queryRunner.query(`ALTER TABLE "audit_logs" ALTER COLUMN "meta" TYPE jsonb USING "meta"::jsonb`);
  }
}
