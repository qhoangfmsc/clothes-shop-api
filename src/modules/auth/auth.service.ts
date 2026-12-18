import { isUniqueViolation } from '@common/base/db-error.util';
import { DEFAULT_JWT_SECRET } from '@common/constants/security.constant';
import { throwAppError } from '@common/exceptions/app.exception';
import { EAuthErrorCode } from '@common/exceptions/error-codes';
import { DEFAULT_USER_PERMISSIONS } from '@common/permissions/permissions.constant';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../user/user.entity';
import { UserService } from '../user/user.service';
import { JwtPayload, JwtTokenType } from './auth.constant';
import { isTokenVersionCurrent } from './auth.util';
import { GoogleAuthService, GoogleUserPayload } from './google-auth.service';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly jwtService: JwtService,
    private readonly googleAuthService: GoogleAuthService,
    private readonly configService: ConfigService,
    private readonly userService: UserService,
  ) {}

  /**
   * Google login: accepts idToken, auth_code, or access_token
   * Auto-detects the type and verifies accordingly → upsert user → return JWT
   */
  async googleLogin(credential: string) {
    // Detect credential type:
    // - auth_code: typically short (e.g. "4/0A..."), contains "/"
    // - idToken: JWT format (3 dot-separated parts)
    // - access_token: starts with "ya29."
    let googleUser: GoogleUserPayload;

    const isJwt = credential.split('.').length === 3;
    const isAuthCode = credential.startsWith('4/') || (credential.length < 200 && !isJwt);

    if (isAuthCode) {
      googleUser = await this.googleAuthService.exchangeAuthCode(credential);
    } else if (isJwt) {
      googleUser = await this.googleAuthService.verifyIdToken(credential);
    } else {
      googleUser = await this.googleAuthService.verifyAccessToken(credential);
    }

    const user = await this.upsertGoogleUser(googleUser);

    const tokens = this.generateTokens(user);

    return {
      ...tokens,
      user: this.sanitizeUser(user),
    };
  }

  /**
   * Get current user info by ID
   */
  async getMe(userId: string) {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throwAppError(EAuthErrorCode.AUTH_USER_NOT_FOUND, undefined, HttpStatus.UNAUTHORIZED);
    return { user: this.sanitizeUser(user) };
  }

  /**
   * Refresh access token using refresh token
   */
  async refreshToken(refreshToken: string) {
    const user = await this.findUserForRefreshToken(refreshToken);
    if (!user) throwAppError(EAuthErrorCode.AUTH_REFRESH_TOKEN_INVALID, undefined, HttpStatus.UNAUTHORIZED);
    return { accessToken: this.generateAccessToken(user), user: this.sanitizeUser(user) };
  }

  /** Đăng xuất mọi thiết bị: thu hồi token qua module user (chủ bảng `users`); gọi lặp lại vẫn thành công */
  async logout(userId: string) {
    await this.userService.revokeTokens(userId);
    return { success: true };
  }

  /** Mọi lỗi (token hỏng, sai loại, user không tồn tại/bị khoá, lỗi DB) đều quy về "không hợp lệ", như trước đây */
  private async findUserForRefreshToken(refreshToken: string): Promise<User | null> {
    try {
      const payload = this.jwtService.verify<JwtPayload>(refreshToken, { secret: this.jwtSecret });
      // Chỉ nhận refresh token — access token (hoặc token cũ không có claim `type`) không đổi được lấy token mới
      if (payload.type !== 'refresh') return null;
      const user = await this.userRepo.findOne({ where: { id: payload.sub } });
      return user?.status === 'active' && isTokenVersionCurrent(payload, user) ? user : null;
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

  private get jwtSecret(): string {
    return this.configService.get<string>('JWT_SECRET', DEFAULT_JWT_SECRET);
  }

  private generateTokens(user: User) {
    return { accessToken: this.generateAccessToken(user), refreshToken: this.signToken(user, 'refresh') };
  }

  private generateAccessToken(user: User): string {
    return this.signToken(user, 'access');
  }

  private signToken(user: User, type: JwtTokenType): string {
    const expiresIn =
      type === 'access' ? this.configService.get('JWT_EXPIRES_IN', '1d') : this.configService.get('JWT_REFRESH_EXPIRES_IN', '30d');
    const payload: JwtPayload = { sub: user.id, email: user.email, role: user.role, type, tv: user.tokenVersion };
    return this.jwtService.sign(payload, { secret: this.jwtSecret, expiresIn: expiresIn as JwtSignOptions['expiresIn'] });
  }

  private sanitizeUser(user: User) {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      image: user.image,
      role: user.role,
      permissions: user.permissions,
      status: user.status,
      createdAt: user.createdAt,
    };
  }
}
