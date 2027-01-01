import { DEFAULT_JWT_SECRET } from '@common/constants/security.constant';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { InjectRepository } from '@nestjs/typeorm';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Repository } from 'typeorm';
import { User } from '../user/user.entity';
import { JwtPayload } from './auth.constant';
import { hasRequiredMfa, isTokenVersionCurrent } from './auth.util';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_SECRET', DEFAULT_JWT_SECRET),
    });
  }

  /**
   * Called by Passport after JWT is verified.
   * Chỉ chấp nhận access token (refresh token chỉ dùng cho POST /api/auth/refresh).
   * Attaches user to request.user
   */
  async validate(payload: JwtPayload) {
    const user = payload.type === 'access' ? await this.userRepo.findOne({ where: { id: payload.sub } }) : null;
    const invalid =
      payload.type !== 'access' || (user?.status === 'active' && !(isTokenVersionCurrent(payload, user) && hasRequiredMfa(payload, user)));
    if (invalid) {
      throw new UnauthorizedException('Invalid access token');
    }
    if (user?.status !== 'active') {
      throw new UnauthorizedException('User not found or disabled');
    }
    return user;
  }
}
