import { getPaging, paginated } from '@common/base/pagination.util';
import { parseSort } from '@common/base/sort.util';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog } from './audit-log.entity';
import type { AdminAuditLogQueryDto } from './dtos/admin-audit-log-query.dto';

/** CQS: đọc nhật ký tách khỏi `AuditService` (ghi) */
@Injectable()
export class AuditQueryService {
  constructor(
    @InjectRepository(AuditLog)
    private readonly auditRepo: Repository<AuditLog>,
  ) {}

  async findAllAdmin(query: AdminAuditLogQueryDto) {
    const { action, userId, minCreatedAt, maxCreatedAt, search, sort } = query;
    const { page, limit } = getPaging(query);
    const qb = this.auditRepo.createQueryBuilder('log');

    if (action) qb.andWhere('log.action = :action', { action });
    if (userId) qb.andWhere('log.actorId = :userId', { userId });
    if (minCreatedAt) qb.andWhere('log.createdAt >= :from', { from: new Date(minCreatedAt) });
    if (maxCreatedAt) qb.andWhere('log.createdAt <= :to', { to: new Date(maxCreatedAt) });
    if (search) {
      qb.andWhere('(log.actorEmail ILIKE :search OR log.targetId ILIKE :search OR log.ip ILIKE :search)', { search: `%${search}%` });
    }

    const { field, direction } = parseSort(sort, '-createdAt');
    // Thêm `id` để thứ tự ổn định khi nhiều dòng cùng thời điểm (cùng transaction)
    qb.orderBy(`log.${field}`, direction).addOrderBy('log.id', direction);

    const [data, total] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return paginated(data, total, page, limit);
  }
}
