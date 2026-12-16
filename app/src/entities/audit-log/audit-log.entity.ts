import { Column, Entity, Index, OneToMany } from 'typeorm';
import { LogDTO } from '@spalx/audit-log-pkg';

import BaseEntity from '@/entities/base.entity';
import AuditLogTokenEntity from '@/entities/audit-log-token/audit-log-token.entity';
import { encryptedJsonTransformer, encryptionTransformer } from '@/common/crypto/column-encryption';

@Entity({ name: 'audit_logs' })
@Index(['action', 'target_id'])
@Index(['target_id'])
@Index('idx_audit_logs_author_id', ['author_id'])
export default class AuditLogEntity extends BaseEntity {
  @Column({ type: 'varchar' })
  author_id!: string;

  @Column({ type: 'text', nullable: true, transformer: encryptionTransformer })
  author_name!: string | null;

  @Column()
  action!: string;

  @Column({ nullable: true })
  target_id?: string;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  date?: Date;

  @Column({ type: 'text', nullable: true, transformer: encryptedJsonTransformer })
  meta!: Record<string, unknown> | null;

  @OneToMany(() => AuditLogTokenEntity, (token) => token.log)
  tokens: AuditLogTokenEntity[];

  output(): LogDTO {
    return {
      author: { id: this.author_id, name: this.author_name ?? '' },
      action: this.action,
      target_id: this.target_id,
      date: this.date,
      meta: this.meta ?? {},
    };
  }
}
