import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `users.token_version`: số thế hệ token. Đăng xuất tăng 1 nên mọi access/refresh token cũ (claim `tv` lệch) mất hiệu lực (spec auth/0004).
 * Chỉ thêm cột với DEFAULT hằng số (không viết lại bảng; bản chạy cũ bỏ qua cột nên deploy cuốn chiếu an toàn). Idempotent.
 */
export class AddUserTokenVersion1797590813905 implements MigrationInterface {
  name = 'AddUserTokenVersion1797590813905';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "token_version" integer NOT NULL DEFAULT 0`);
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CK_users_token_version"`);
    await queryRunner.query(`ALTER TABLE "users" ADD CONSTRAINT "CK_users_token_version" CHECK ("token_version" >= 0)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CK_users_token_version"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "token_version"`);
  }
}
