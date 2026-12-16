import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';

import DeploymentEntity from '@/entities/deployment.entity';

@Entity({ name: 'deployment_log_parts' })
export default class DeploymentLogPartEntity {
  @PrimaryColumn({ type: 'uuid' })
  deployment_id!: string;

  @PrimaryColumn({ type: 'int' })
  sequence!: number;

  @ManyToOne(() => DeploymentEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'deployment_id', foreignKeyConstraintName: 'FK_deployment_log_parts_deployment' })
  deployment?: DeploymentEntity;

  @Column({ type: 'text' })
  text!: string;
}
