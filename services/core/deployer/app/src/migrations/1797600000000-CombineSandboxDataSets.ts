import { MigrationInterface, QueryRunner } from 'typeorm';

export class CombineSandboxDataSets1797600000000 implements MigrationInterface {
  name = 'CombineSandboxDataSets1797600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "sandboxes" ADD "data_sets" character varying(50) array NOT NULL DEFAULT '{}'`
    );
    await queryRunner.query(`UPDATE "sandboxes" SET "data_sets" = ARRAY["data_set"] WHERE "data_set" IS NOT NULL`);
    await queryRunner.query(`ALTER TABLE "sandboxes" DROP COLUMN "data_set"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "sandboxes" ADD "data_set" character varying(50)`);
    await queryRunner.query(`UPDATE "sandboxes" SET "data_set" = "data_sets"[1]`);
    await queryRunner.query(`ALTER TABLE "sandboxes" DROP COLUMN "data_sets"`);
  }
}
