import { PrimaryGeneratedColumn, CreateDateColumn, BaseEntity as TypeORMBaseEntity } from 'typeorm';

export default abstract class BaseEntity extends TypeORMBaseEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @CreateDateColumn()
  created_at!: Date;
}
