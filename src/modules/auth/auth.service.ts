import { isUniqueViolation } from '@common/base/db-error.util';
import { throwAppError } from '@common/exceptions/app.exception';
import { EAuthErrorCode } from '@common/exceptions/error-codes';
import { DEFAULT_USER_PERMISSIONS } from '@common/permissions/permissions.constant';
import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../user/user.entity';
import { UserService } from '../user/user.service';
import { hasRequiredMfa, isTokenVersionCurrent, sanitizeUser } from './auth.util';
import { GoogleAuthService, GoogleUserPayload } from './google-auth.service';
import { TokenService } from './token.service';
import { TwoFactorService } from './two-factor.service';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly googleAuthService: GoogleAuthService,
    private readonly userService: UserService,
    private readonly tokenService: TokenService,
    private readonly twoFactorService: TwoFactorService,
  ) {}

  /** Khách nhận token ngay; admin nhận challenge và phải nhập mã gửi qua email */
  async googleLogin(credential: string) {
    const user = await this.upsertGoogleUser(await this.googleAuthService.resolve(credential));
    if (user.role === 'admin') return this.twoFactorService.start(user);
    return this.tokenService.openSession(user, { mfa: false });
  }

  /**
   * Get current user info by ID
   */
  async getMe(userId: string) {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throwAppError(EAuthErrorCode.AUTH_USER_NOT_FOUND, undefined, HttpStatus.UNAUTHORIZED);
    return { user: sanitizeUser(user) };
  }

  /**
   * Refresh access token using refresh token
   */
  async refreshToken(refreshToken: string) {
    const session = await this.findRefreshSession(refreshToken);
    if (!session) throwAppError(EAuthErrorCode.AUTH_REFRESH_TOKEN_INVALID, undefined, HttpStatus.UNAUTHORIZED);
    return { accessToken: this.tokenService.accessToken(session.user, session.mfa), user: sanitizeUser(session.user) };
  }

  /** Đăng xuất mọi thiết bị: thu hồi token qua module user (chủ bảng `users`); gọi lặp lại vẫn thành công */
  async logout(userId: string) {
    await this.userService.revokeTokens(userId);
    return { success: true };
  }

  /** Mọi lỗi (token hỏng, sai loại, user không tồn tại/bị khoá, lỗi DB) đều quy về "không hợp lệ", như trước đây */
  private async findRefreshSession(refreshToken: string): Promise<{ user: User; mfa: boolean } | null> {
    try {
      const payload = this.tokenService.verify(refreshToken);
      // Chỉ nhận refresh token — access token (hoặc token cũ không có claim `type`) không đổi được lấy token mới
      if (payload.type !== 'refresh') return null;
      const user = await this.userRepo.findOne({ where: { id: payload.sub } });
      const usable = user?.status === 'active' && isTokenVersionCurrent(payload, user) && hasRequiredMfa(payload, user);
      return usable ? { user, mfa: payload.mfa === true } : null;
    } catch {
      return null;
    }
  }

  /** Tạo user theo email Google, hoặc cập nhật hồ sơ nếu đã có (kể cả khi vừa bị request đồng thời tạo mất) */
  private async upsertGoogleUser(googleUser: GoogleUserPayload): Promise<User> {
    const existing = await this.userRepo.findOne({ where: { email: googleUser.email } });
    if (existing) return this.refreshGoogleProfile(this.assertActive(existing), googleUser);

    try {
      return await this.userRepo.save(
        this.userRepo.create({
          email: googleUser.email,
          name: googleUser.name,
          image: googleUser.picture,
          provider: 'google',
          providerId: googleUser.sub,
          role: 'user',
          permissions: DEFAULT_USER_PERMISSIONS,
          status: 'active',
        }),
      );
    } catch (err) {
      const raced = isUniqueViolation(err, 'UQ_users_email') && (await this.userRepo.findOne({ where: { email: googleUser.email } }));
      if (!raced) throw err;
      return this.refreshGoogleProfile(this.assertActive(raced), googleUser);
    }
  }

  /** Tài khoản bị khoá không nhận token mới (và không bị cập nhật hồ sơ) */
  private assertActive(user: User): User {
    if (user.status !== 'active') throwAppError(EAuthErrorCode.AUTH_USER_DISABLED, undefined, HttpStatus.FORBIDDEN);
    return user;
  }

  /** Ghi từng cột (không `save` cả entity) để không ghi đè `token_version` nếu logout xen vào giữa */
  private async refreshGoogleProfile(user: User, googleUser: GoogleUserPayload): Promise<User> {
    const profile = {
      name: googleUser.name || user.name,
      image: googleUser.picture || user.image,
      provider: 'google',
      providerId: googleUser.sub,
    };
    await this.userRepo.update(user.id, profile);
    return Object.assign(user, profile);
  }
}
