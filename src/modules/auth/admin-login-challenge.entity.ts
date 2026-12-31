import { BaseEntity } from '@common/base/base.entity';
import { Column, Entity } from 'typeorm';

@Entity('admin_login_challenges')
export class AdminLoginChallenge extends BaseEntity {
  @Column({ type: 'varchar', length: 16, name: 'user_id' })
  userId: string;

  @Column({ type: 'varchar', length: 64, name: 'code_hash' })
  codeHash: string;

  @Column({ type: 'timestamp with time zone', name: 'expires_at' })
  expiresAt: Date;

  @Column({ type: 'int', name: 'failed_attempts', default: 0 })
  failedAttempts: number;

  @Column({ type: 'int', name: 'resend_count', default: 0 })
  resendCount: number;

  @Column({ type: 'timestamp with time zone', name: 'last_sent_at' })
  lastSentAt: Date;

  @Column({ type: 'timestamp with time zone', name: 'consumed_at', nullable: true })
  consumedAt: Date | null;

  @Column({ type: 'timestamp with time zone', name: 'superseded_at', nullable: true })
  supersededAt: Date | null;
}
