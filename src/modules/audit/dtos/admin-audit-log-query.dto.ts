import { SearchField } from '@common/decorator/search-field.decorator';
import { SortField } from '@common/decorator/sort-field.decorator';
import { PaginationQueryDto } from '@common/dto/pagination-query.dto';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsISO8601, IsOptional, IsString, MaxLength } from 'class-validator';
import { AUDIT_ACTIONS, type AuditAction } from '../audit.constant';

export class AdminAuditLogQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: AUDIT_ACTIONS })
  @IsOptional()
  @IsString()
  @IsIn(AUDIT_ACTIONS)
  action?: AuditAction;

  @ApiPropertyOptional({ description: 'Id người thực hiện' })
  @IsOptional()
  @IsString()
  @MaxLength(16)
  userId?: string;

  @ApiPropertyOptional({ description: 'Từ thời điểm (ISO-8601, tính cả mốc)' })
  @IsOptional()
  @IsISO8601({ strict: true })
  minCreatedAt?: string;

  @ApiPropertyOptional({ description: 'Đến thời điểm (ISO-8601, tính cả mốc)' })
  @IsOptional()
  @IsISO8601({ strict: true })
  maxCreatedAt?: string;

  @SearchField('Search keyword (actor email, target id, IP)')
  search?: string;

  @SortField(['createdAt'], '-createdAt')
  sort?: string;
}
