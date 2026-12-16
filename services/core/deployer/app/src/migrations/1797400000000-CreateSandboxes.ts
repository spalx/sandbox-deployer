import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSandboxes1797400000000 implements MigrationInterface {
  name = 'CreateSandboxes1797400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "sandboxes" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "slug" character varying(8) NOT NULL,
        "owner_id" character varying NOT NULL,
        "owner_name" character varying NOT NULL,
        "branch" character varying NOT NULL,
        "commit" character varying,
        "is_public" boolean NOT NULL DEFAULT false,
        "status" character varying NOT NULL,
        "status_reason" text,
        "notes" text,
        CONSTRAINT "PK_sandboxes" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_sandboxes_status"
          CHECK ("status" IN ('queued', 'deploying', 'running', 'failed', 'destroying'))
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_sandboxes_slug" ON "sandboxes" ("slug")`);
    await queryRunner.query(`CREATE INDEX "IDX_sandboxes_owner_id" ON "sandboxes" ("owner_id")`);

    await queryRunner.query(`
      CREATE TABLE "deployments" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "sandbox_id" uuid NOT NULL,
        "branch" character varying NOT NULL,
        "commit" character varying,
        "status" character varying NOT NULL,
        "status_reason" text,
        "started_at" TIMESTAMP WITH TIME ZONE,
        "finished_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_deployments" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_deployments_status" CHECK ("status" IN ('queued', 'running', 'succeeded', 'failed')),
        CONSTRAINT "FK_deployments_sandbox" FOREIGN KEY ("sandbox_id") REFERENCES "sandboxes" ("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_deployments_sandbox_id_created_at" ON "deployments" ("sandbox_id", "created_at")`
    );

    await queryRunner.query(`
      CREATE TABLE "deployment_log_parts" (
        "deployment_id" uuid NOT NULL,
        "sequence" integer NOT NULL,
        "text" text NOT NULL,
        CONSTRAINT "PK_deployment_log_parts" PRIMARY KEY ("deployment_id", "sequence"),
        CONSTRAINT "FK_deployment_log_parts_deployment"
          FOREIGN KEY ("deployment_id") REFERENCES "deployments" ("id") ON DELETE CASCADE
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "deployment_log_parts"`);
    await queryRunner.query(`DROP TABLE "deployments"`);
    await queryRunner.query(`DROP TABLE "sandboxes"`);
  }
}
