import { BaseEntity } from '@common/base/base.entity';
import { Column, Entity } from 'typeorm';
import type { AuditAction } from './audit.constant';

/** Append-only, không FK để lịch sử còn khi user bị xoá */
@Entity('audit_logs')
export class AuditLog extends BaseEntity {
  @Column({ type: 'varchar', length: 16, nullable: true, name: 'actor_id' })
  actorId: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true, name: 'actor_email' })
  actorEmail: string | null;

  @Column({ type: 'varchar', length: 40 })
  action: AuditAction;

  @Column({ type: 'varchar', length: 40, nullable: true, name: 'target_type' })
  targetType: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true, name: 'target_id' })
  targetId: string | null;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, unknown>;

  @Column({ type: 'varchar', length: 64, nullable: true })
  ip: string | null;
}
