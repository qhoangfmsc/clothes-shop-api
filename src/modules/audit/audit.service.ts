import { requestContext } from '@common/middleware/request-context.middleware';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import type { AuditAction } from './audit.constant';
import { AuditLog } from './audit-log.entity';

export interface AuditEntry {
  action: AuditAction;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
  /** Bỏ trống = user của request; chỉ cần khi request chưa đăng nhập (đăng nhập, nhập mã) */
  actor?: { id: string; email: string };
}

@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditLog)
    private readonly auditRepo: Repository<AuditLog>,
  ) {}

  /** Một điểm ghi nhật ký; truyền `manager` để dòng nhật ký cùng số phận với thay đổi nó mô tả */
  async record(entry: AuditEntry, manager?: EntityManager): Promise<void> {
    const context = requestContext.getStore();
    const actor = entry.actor ?? context?.user;
    const repo = manager ? manager.getRepository(AuditLog) : this.auditRepo;
    await repo.save(
      repo.create({
        actorId: actor?.id ?? null,
        actorEmail: actor?.email ?? null,
        action: entry.action,
        targetType: entry.targetType ?? null,
        targetId: entry.targetId ?? null,
        metadata: entry.metadata ?? {},
        ip: context?.ip ?? null,
      }),
    );
  }
}
