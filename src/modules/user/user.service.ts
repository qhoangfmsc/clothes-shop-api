import { findLocked } from '@common/base/lock.util';
import { getPaging, paginated } from '@common/base/pagination.util';
import { parseSort } from '@common/base/sort.util';
import { throwAppError } from '@common/exceptions/app.exception';
import { EUserErrorCode } from '@common/exceptions/error-codes';
import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsOrder, FindOptionsWhere, ILike, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AdminUserQueryDto } from './dtos/admin-user-query.dto';
import { UpdateUserDto } from './dtos/user.dto';
import { User } from './user.entity';
import { userChangeEntries } from './user-audit.util';

@Injectable()
export class UserService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly auditService: AuditService,
  ) {}

  async findAll(query: AdminUserQueryDto) {
    const { search, role, status, sort } = query;
    const { page, limit } = getPaging(query);

    // Build where: search creates OR conditions, otherwise use base filters
    let where: FindOptionsWhere<User> | FindOptionsWhere<User>[];
    const baseConditions: FindOptionsWhere<User> = {};
    if (role) baseConditions.role = role;
    if (status) baseConditions.status = status;

    if (search) {
      const like = ILike(`%${search}%`);
      where = [
        { name: like, ...baseConditions },
        { email: like, ...baseConditions },
      ];
    } else {
      where = baseConditions;
    }

    // Sort: `field` = ASC, `-field` = DESC
    const { field, direction } = parseSort(sort, '-createdAt');
    const order: FindOptionsOrder<User> = { [field]: direction };

    const [data, total] = await this.userRepo.findAndCount({
      where,
      order,
      skip: (page - 1) * limit,
      take: limit,
    });

    // Sanitize user output (không trả về password)
    const sanitized = data.map((user) => ({
      id: user.id,
      email: user.email,
      name: user.name,
      image: user.image,
      provider: user.provider,
      role: user.role,
      permissions: user.permissions,
      status: user.status,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    }));

    return paginated(sanitized, total, page, limit);
  }

  async findOne(id: string) {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) {
      throwAppError(EUserErrorCode.USER_NOT_FOUND, undefined, HttpStatus.NOT_FOUND);
    }

    return {
      data: {
        id: user.id,
        email: user.email,
        name: user.name,
        image: user.image,
        provider: user.provider,
        role: user.role,
        permissions: user.permissions,
        status: user.status,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
    };
  }

  /** Thu hồi mọi access/refresh token của user: một UPDATE nguyên tử `token_version + 1`; gọi lặp lại vẫn an toàn */
  async revokeTokens(userId: string): Promise<void> {
    await this.userRepo.increment({ id: userId }, 'tokenVersion', 1);
  }

  async update(id: string, dto: UpdateUserDto, currentUserId?: string) {
    const saved = await this.userRepo.manager.transaction(async (manager) => {
      // Khoá để giá trị "trước" ghi vào nhật ký đúng là giá trị bị thay
      const user = await findLocked(manager, User, { id });
      if (!user) {
        throwAppError(EUserErrorCode.USER_NOT_FOUND, undefined, HttpStatus.NOT_FOUND);
      }

      // Không cho admin tự sửa role hoặc disable chính mình
      if (currentUserId && id === currentUserId) {
        if (dto.role !== undefined || dto.status !== undefined) {
          throwAppError(EUserErrorCode.USER_CANNOT_MODIFY_SELF);
        }
      }

      const patch: Partial<Pick<User, 'role' | 'status' | 'permissions'>> = {};
      if (dto.role !== undefined) patch.role = dto.role;
      if (dto.status !== undefined) patch.status = dto.status;
      if (dto.permissions !== undefined) patch.permissions = dto.permissions;

      // Ghi từng cột (không `save` cả entity) để không ghi đè `token_version` nếu logout xen vào giữa (spec auth/0004)
      if (Object.keys(patch).length > 0) await manager.update(User, id, patch);
      for (const entry of userChangeEntries(user, patch)) await this.auditService.record(entry, manager);
      return (await manager.findOne(User, { where: { id } })) ?? Object.assign(user, patch);
    });

    return {
      data: {
        id: saved.id,
        email: saved.email,
        name: saved.name,
        image: saved.image,
        provider: saved.provider,
        role: saved.role,
        permissions: saved.permissions,
        status: saved.status,
        createdAt: saved.createdAt,
        updatedAt: saved.updatedAt,
      },
    };
  }
}
