import { CurrentUser } from '@common/decorator/current-user.decorator';
import { Permissions } from '@common/decorator/permissions.decorator';
import { Public } from '@common/decorator/public.decorator';
import { RateLimit } from '@common/decorator/rate-limit.decorator';
import { Permission } from '@common/permissions/permissions.constant';
import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { User } from '../user/user.entity';
import { AuthService } from './auth.service';
import { GoogleLoginDto, RefreshTokenDto, ResendCodeDto, VerifyCodeDto } from './dtos/auth.dto';
import { TwoFactorService } from './two-factor.service';

@ApiTags('Auth')
@Controller('api/auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly twoFactorService: TwoFactorService,
  ) {}

  @Public()
  @RateLimit('auth')
  @Post('google')
  @ApiOperation({ summary: 'Login with Google ID token' })
  async googleLogin(@Body() dto: GoogleLoginDto) {
    return this.authService.googleLogin(dto.idToken);
  }

  @Public()
  @RateLimit('auth')
  @Post('2fa/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Admin: nhập mã 6 số gửi qua email để nhận token' })
  async verifyCode(@Body() dto: VerifyCodeDto) {
    return this.twoFactorService.verify(dto.challengeId, dto.code);
  }

  @Public()
  @RateLimit('auth')
  @Post('2fa/resend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Admin: gửi lại mã đăng nhập' })
  async resendCode(@Body() dto: ResendCodeDto) {
    return this.twoFactorService.resend(dto.challengeId);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current authenticated user' })
  @Permissions(Permission.AUTH_ME)
  async getMe(@CurrentUser() user: User) {
    return this.authService.getMe(user.id);
  }

  @Public()
  @RateLimit('auth')
  @Post('refresh')
  @ApiOperation({ summary: 'Refresh access token' })
  async refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refreshToken(dto.refreshToken);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Logout: revoke every access and refresh token of the current user (all devices)' })
  @Permissions(Permission.AUTH_ME)
  async logout(@CurrentUser() user: User) {
    return this.authService.logout(user.id);
  }

  @Get('permissions')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get list of all permission codes and names' })
  @Permissions(Permission.USER_ADMIN_VIEW)
  async getPermissions() {
    const permissions = Object.entries(Permission)
      .filter(([key]) => Number.isNaN(Number(key)))
      .map(([name, code]) => ({ code, name }));

    return { data: permissions };
  }
}
