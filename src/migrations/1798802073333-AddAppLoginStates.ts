import { MigrationInterface, QueryRunner } from 'typeorm';

/** State một lần cho `/app-login` (spec auth/0008): chỉ thêm bảng nên bản chạy cũ không bị ảnh hưởng. Idempotent. */
export class AddAppLoginStates1798802073333 implements MigrationInterface {
  name = 'AddAppLoginStates1798802073333';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "app_login_states" (
        "id" character varying(16) NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "state_hash" character varying(64) NOT NULL,
        "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "used_at" TIMESTAMP WITH TIME ZONE,
        "user_id" character varying(16),
        CONSTRAINT "PK_app_login_states" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_app_login_states_state_hash" UNIQUE ("state_hash"),
        CONSTRAINT "FK_app_login_states_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_app_login_states_expires_at" ON "app_login_states" ("expires_at")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_app_login_states_user_id" ON "app_login_states" ("user_id")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "app_login_states"`);
  }
}
