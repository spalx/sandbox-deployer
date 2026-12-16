import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';

import { DeploymentStatus } from '@/constants/deployment.constants';
import BaseEntity from '@/entities/base.entity';
import SandboxEntity from '@/entities/sandbox.entity';

@Entity({ name: 'deployments' })
@Check('CHK_deployments_status', `"status" IN ('queued', 'running', 'succeeded', 'failed')`)
@Index('IDX_deployments_sandbox_id_created_at', ['sandbox_id', 'created_at'])
export default class DeploymentEntity extends BaseEntity {
  @Column({ type: 'uuid' })
  sandbox_id!: string;

  @ManyToOne(() => SandboxEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sandbox_id', foreignKeyConstraintName: 'FK_deployments_sandbox' })
  sandbox?: SandboxEntity;

  @Column({ type: 'varchar' })
  branch!: string;

  @Column({ type: 'varchar', nullable: true })
  commit!: string | null;

  @Column({ type: 'varchar' })
  status!: DeploymentStatus;

  @Column({ type: 'text', nullable: true })
  status_reason!: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  started_at!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  finished_at!: Date | null;
}
