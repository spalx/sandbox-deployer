import { Check, Column, Entity, Index, UpdateDateColumn } from 'typeorm';

import { sandboxUrl } from '@/common/sandbox-address';
import { SandboxStatus } from '@/constants/sandbox.constants';
import { SandboxDTO } from '@/dto/sandbox.dto';
import BaseEntity from '@/entities/base.entity';

@Entity({ name: 'sandboxes' })
@Check('CHK_sandboxes_status', `"status" IN ('queued', 'deploying', 'running', 'failed', 'destroying')`)
@Index('UQ_sandboxes_slug', ['slug'], { unique: true })
@Index('IDX_sandboxes_owner_id', ['owner_id'])
export default class SandboxEntity extends BaseEntity {
  @Column({ type: 'varchar', length: 8 })
  slug!: string;

  @Column({ type: 'varchar' })
  owner_id!: string;

  @Column({ type: 'varchar' })
  owner_name!: string;

  @Column({ type: 'varchar' })
  branch!: string;

  @Column({ type: 'varchar', nullable: true })
  commit!: string | null;

  @Column({ type: 'boolean', default: false })
  is_public!: boolean;

  @Column({ type: 'varchar', length: 50, array: true, default: [] })
  data_sets!: string[];

  @Column({ type: 'varchar' })
  status!: SandboxStatus;

  @Column({ type: 'text', nullable: true })
  status_reason!: string | null;

  @Column({ type: 'text', nullable: true })
  notes!: string | null;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at!: Date;

  isOwnedBy(userId: string): boolean {
    return this.owner_id === userId;
  }

  isVisibleTo(userId: string): boolean {
    return this.is_public || this.isOwnedBy(userId);
  }

  output(): SandboxDTO {
    return {
      id: this.id,
      slug: this.slug,
      url: sandboxUrl(this.slug),
      owner: { id: this.owner_id, name: this.owner_name },
      branch: this.branch,
      commit: this.commit,
      is_public: this.is_public,
      data_sets: this.data_sets,
      status: this.status,
      status_reason: this.status_reason,
      notes: this.notes,
      created_at: this.created_at.toISOString(),
      updated_at: this.updated_at.toISOString(),
    };
  }
}
