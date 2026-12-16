import { Repository } from 'typeorm';
import { BadRequestError, GetAllRestQueryParams, RestFilterField, RestFilterFieldOperator } from '@spalx/rest-pkg';

import { hashFilterValues } from '@/common/crypto/column-encryption';
import { tokenHash } from '@/common/token-hash';

import { Datasource } from './datasource';
import AuditLogEntity from '@/entities/audit-log/audit-log.entity';
import appDataSource from '@/common/db/app-data-source';

const AUTHOR_ID_OPERATORS: RestFilterFieldOperator[] = [
  RestFilterFieldOperator.Equal,
  RestFilterFieldOperator.In,
  RestFilterFieldOperator.NotIn,
];

class AuditLogsDatasource extends Datasource<AuditLogEntity> {
  protected override encryptedSortFields = ['author', 'meta'];

  protected fieldMap: Record<string, string> = {
    id: 'audit_log.id',
    action: 'audit_log.action',
    author_id: 'audit_log.author_id',
    target_id: 'audit_log.target_id',
    date: 'DATE(audit_log.date)',
    meta: 'audit_log.meta',
    created_at: 'audit_log.created_at',
  };

  constructor(readonly params: GetAllRestQueryParams) {
    const auditLogRepository: Repository<AuditLogEntity> = appDataSource.getRepository(AuditLogEntity);
    super(auditLogRepository, params);
  }

  protected alias(): string {
    return 'audit_log';
  }

  protected buildJoins(): void {
    // No joins needed for audit logs
  }

  protected override buildFilter(dbField: string, paramName: string, filter: RestFilterField): void {
    if (filter.name === 'meta') {
      this.buildTokenFilter(hashFilterValues(filter, tokenHash), paramName);
      return;
    }

    if (filter.name === 'author_id' && !AUTHOR_ID_OPERATORS.includes(filter.operator)) {
      throw new BadRequestError('author_id can only be matched with Equal, In or NotIn');
    }

    super.buildFilter(dbField, paramName, filter);
  }

  // Tokens are stored as keyed hashes, so the details search compares hashes and matches whole values only.
  private buildTokenFilter({ operator, values }: RestFilterField, paramName: string): void {
    const negated = operator === RestFilterFieldOperator.Unequal || operator === RestFilterFieldOperator.NotIn;
    const param = `val_${paramName}`;

    this.builder.andWhere(
      `${negated ? 'NOT ' : ''}EXISTS (
        SELECT 1 FROM audit_logs_tokens t
        WHERE t.log_id = ${this.alias()}.id AND t.token_value IN (:...${param})
      )`,
      { [param]: values }
    );
  }

  protected override defaultSortField(): string | null {
    return 'audit_log.date';
  }
}

export default AuditLogsDatasource;
