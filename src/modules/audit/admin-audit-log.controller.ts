import { AdminOnly } from '@common/decorator/admin-only.decorator';
import { Permissions } from '@common/decorator/permissions.decorator';
import { Permission } from '@common/permissions/permissions.constant';
import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditQueryService } from './audit-query.service';
import { AdminAuditLogQueryDto } from './dtos/admin-audit-log-query.dto';

@ApiTags('Admin — Audit logs')
@Controller('api/admin/audit-logs')
@AdminOnly()
@ApiBearerAuth()
export class AdminAuditLogController {
  constructor(private readonly queryService: AuditQueryService) {}

  @Get()
  @ApiOperation({ summary: '[Admin] Nhật ký thao tác' })
  @Permissions(Permission.AUDIT_ADMIN_VIEW)
  findAll(@Query() query: AdminAuditLogQueryDto) {
    return this.queryService.findAllAdmin(query);
  }
}
