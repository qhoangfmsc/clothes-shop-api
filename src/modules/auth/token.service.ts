import { DEFAULT_JWT_SECRET } from '@common/constants/security.constant';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { AuditService } from '../audit/audit.service';
import type { User } from '../user/user.entity';
import { JwtPayload, JwtTokenType } from './auth.constant';
import { sanitizeUser } from './auth.util';

/** Ký, đọc token và mở phiên đăng nhập */
@Injectable()
export class TokenService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
  ) {}

  /** Nơi duy nhất cấp cặp token; `mfa` chỉ true sau khi admin nhập đúng mã */
  async openSession(user: User, { mfa }: { mfa: boolean }) {
    await this.auditService.record({
      action: 'LOGIN_SUCCEEDED',
      actor: user,
      targetType: 'user',
      targetId: user.id,
      metadata: { role: user.role, mfa },
    });
    return {
      accessToken: this.sign(user, 'access', mfa),
      refreshToken: this.sign(user, 'refresh', mfa),
      user: sanitizeUser(user),
    };
  }

  accessToken(user: User, mfa: boolean): string {
    return this.sign(user, 'access', mfa);
  }

  verify(token: string): JwtPayload {
    return this.jwtService.verify<JwtPayload>(token, { secret: this.secret });
  }

  private get secret(): string {
    return this.configService.get<string>('JWT_SECRET', DEFAULT_JWT_SECRET);
  }

  private sign(user: User, type: JwtTokenType, mfa: boolean): string {
    const expiresIn =
      type === 'access' ? this.configService.get('JWT_EXPIRES_IN', '1d') : this.configService.get('JWT_REFRESH_EXPIRES_IN', '30d');
    const payload: JwtPayload = { sub: user.id, email: user.email, role: user.role, type, tv: user.tokenVersion, ...(mfa && { mfa }) };
    return this.jwtService.sign(payload, { secret: this.secret, expiresIn: expiresIn as JwtSignOptions['expiresIn'] });
  }
}
