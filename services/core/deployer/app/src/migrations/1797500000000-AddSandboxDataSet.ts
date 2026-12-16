import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSandboxDataSet1797500000000 implements MigrationInterface {
  name = 'AddSandboxDataSet1797500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "sandboxes" ADD "data_set" character varying(50)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "sandboxes" DROP COLUMN "data_set"`);
  }
}
