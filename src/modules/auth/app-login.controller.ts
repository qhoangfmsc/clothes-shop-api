import { AdminOnly } from '@common/decorator/admin-only.decorator';
import { CurrentUser } from '@common/decorator/current-user.decorator';
import { Permissions } from '@common/decorator/permissions.decorator';
import { Public } from '@common/decorator/public.decorator';
import { RateLimit } from '@common/decorator/rate-limit.decorator';
import { Permission } from '@common/permissions/permissions.constant';
import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { User } from '../user/user.entity';
import { AppLoginService } from './app-login.service';
import { ClaimAppLoginDto } from './dtos/app-login.dto';

@ApiTags('Auth')
@Controller('api/auth/app-login')
export class AppLoginController {
  constructor(private readonly appLoginService: AppLoginService) {}

  @Public()
  @RateLimit('auth')
  @Post('state')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'App: xin state dùng một lần trước khi mở /app-login' })
  async issueState() {
    return this.appLoginService.issue();
  }

  @Post('claim')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Admin: đổi state lấy quyền giao token cho app' })
  @AdminOnly()
  @Permissions(Permission.AUTH_ME)
  async claim(@Body() dto: ClaimAppLoginDto, @CurrentUser() user: User) {
    await this.appLoginService.claim(dto.state, user.id);
  }
}
