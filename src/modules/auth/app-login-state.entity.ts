import { BaseEntity } from '@common/base/base.entity';
import { Column, Entity } from 'typeorm';

@Entity('app_login_states')
export class AppLoginState extends BaseEntity {
  @Column({ type: 'varchar', length: 64, name: 'state_hash' })
  stateHash: string;

  @Column({ type: 'timestamp with time zone', name: 'expires_at' })
  expiresAt: Date;

  @Column({ type: 'timestamp with time zone', name: 'used_at', nullable: true })
  usedAt: Date | null;

  @Column({ type: 'varchar', length: 16, name: 'user_id', nullable: true })
  userId: string | null;
}
