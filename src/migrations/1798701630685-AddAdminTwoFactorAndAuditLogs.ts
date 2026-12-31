import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 2FA email cho admin và nhật ký (spec auth/0005): chỉ thêm bảng mới nên bản chạy cũ không bị ảnh hưởng. Idempotent.
 * `audit_logs` không có FK: nhật ký phải còn khi user bị xoá.
 */
export class AddAdminTwoFactorAndAuditLogs1798701630685 implements MigrationInterface {
  name = 'AddAdminTwoFactorAndAuditLogs1798701630685';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "admin_login_challenges" (
        "id" character varying(16) NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "user_id" character varying(16) NOT NULL,
        "code_hash" character varying(64) NOT NULL,
        "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "failed_attempts" integer NOT NULL DEFAULT 0,
        "resend_count" integer NOT NULL DEFAULT 0,
        "last_sent_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "consumed_at" TIMESTAMP WITH TIME ZONE,
        "superseded_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_admin_login_challenges" PRIMARY KEY ("id"),
        CONSTRAINT "FK_admin_login_challenges_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "CK_admin_login_challenges_failed_attempts" CHECK ("failed_attempts" BETWEEN 0 AND 5),
        CONSTRAINT "CK_admin_login_challenges_resend_count" CHECK ("resend_count" BETWEEN 0 AND 3)
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_admin_login_challenges_user_created" ON "admin_login_challenges" ("user_id", "created_at")`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "audit_logs" (
        "id" character varying(16) NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "actor_id" character varying(16),
        "actor_email" character varying(255),
        "action" character varying(40) NOT NULL,
        "target_type" character varying(40),
        "target_id" character varying(64),
        "metadata" jsonb NOT NULL DEFAULT '{}',
        "ip" character varying(64),
        CONSTRAINT "PK_audit_logs" PRIMARY KEY ("id"),
        CONSTRAINT "CK_audit_logs_action" CHECK ("action" IN (
          'LOGIN_SUCCEEDED', 'MFA_CODE_SENT', 'MFA_CODE_FAILED', 'MFA_LOCKED', 'PRODUCT_PRICE_CHANGED', 'PRICING_CONFIG_CHANGED',
          'REFUND_REQUESTED', 'REFUND_COMPLETED', 'REFUND_REJECTED', 'USER_LOCKED', 'USER_UNLOCKED', 'USER_ACCESS_CHANGED'
        ))
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_audit_logs_created_at" ON "audit_logs" ("created_at" DESC)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_audit_logs_actor_created" ON "audit_logs" ("actor_id", "created_at")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_audit_logs_action" ON "audit_logs" ("action")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "audit_logs"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "admin_login_challenges"`);
  }
}
