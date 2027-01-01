import { AdminOnly } from '@common/decorator/admin-only.decorator';
import { Permissions } from '@common/decorator/permissions.decorator';
import { Permission } from '@common/permissions/permissions.constant';
import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CategoryService } from './category.service';
import { CategoryQueryService } from './category-query.service';
import { AdminCategoryQueryDto } from './dtos/admin-category-query.dto';
import { CreateCategoryDto, ReorderCategoriesDto, UpdateCategoryDto } from './dtos/category.dto';

@ApiTags('Admin — Categories')
@Controller('api/admin/categories')
@AdminOnly()
@ApiBearerAuth()
export class AdminCategoryController {
  constructor(
    private readonly categoryService: CategoryService,
    private readonly queryService: CategoryQueryService,
  ) {}

  @Get()
  @ApiOperation({ summary: '[Admin] Danh sách danh mục (search, sort, pagination)' })
  @Permissions(Permission.CATEGORY_VIEW)
  findAll(@Query() query: AdminCategoryQueryDto) {
    return this.queryService.findAllAdmin(query);
  }

  @Post()
  @ApiOperation({ summary: '[Admin] Tạo danh mục mới (kèm subcategories)' })
  @Permissions(Permission.CATEGORY_CREATE)
  create(@Body() dto: CreateCategoryDto) {
    return this.categoryService.create(dto);
  }

  // Phải khai báo trước ':id' để 'reorder' không bị bắt làm id
  @Patch('reorder')
  @ApiOperation({ summary: '[Admin] Sắp xếp lại toàn bộ danh mục (gửi danh sách id theo thứ tự mới, priority = vị trí 1..N)' })
  @Permissions(Permission.CATEGORY_UPDATE)
  reorder(@Body() dto: ReorderCategoriesDto) {
    return this.categoryService.reorder(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: '[Admin] Cập nhật danh mục' })
  @Permissions(Permission.CATEGORY_UPDATE)
  update(@Param('id') id: string, @Body() dto: UpdateCategoryDto) {
    return this.categoryService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: '[Admin] Xoá danh mục' })
  @Permissions(Permission.CATEGORY_DELETE)
  delete(@Param('id') id: string) {
    return this.categoryService.delete(id);
  }
}
