import { DEFAULT_JWT_SECRET } from '@common/constants/security.constant';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule, JwtSignOptions } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { MailModule } from '../mail/mail.module';
import { User } from '../user/user.entity';
import { UserModule } from '../user/user.module';
import { AdminLoginChallenge } from './admin-login-challenge.entity';
import { AppLoginController } from './app-login.controller';
import { AppLoginService } from './app-login.service';
import { AppLoginState } from './app-login-state.entity';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { GoogleAuthService } from './google-auth.service';
import { JwtStrategy } from './jwt.strategy';
import { TokenService } from './token.service';
import { TwoFactorService } from './two-factor.service';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET', DEFAULT_JWT_SECRET),
        signOptions: {
          expiresIn: configService.get('JWT_EXPIRES_IN', '1d') as JwtSignOptions['expiresIn'],
        },
      }),
    }),
    TypeOrmModule.forFeature([User, AdminLoginChallenge, AppLoginState]),
    UserModule,
    AuditModule,
    MailModule,
  ],
  controllers: [AuthController, AppLoginController],
  providers: [AuthService, AppLoginService, TwoFactorService, TokenService, GoogleAuthService, JwtStrategy],
  exports: [AuthService],
})
export class AuthModule {}
