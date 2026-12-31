import { findLocked } from '@common/base/lock.util';
import { DEFAULT_JWT_SECRET } from '@common/constants/security.constant';
import { throwAppError } from '@common/exceptions/app.exception';
import { EAuthErrorCode } from '@common/exceptions/error-codes';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, IsNull, MoreThan } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { MailService } from '../mail/mail.service';
import { User } from '../user/user.entity';
import { AdminLoginChallenge } from './admin-login-challenge.entity';
import { TokenService } from './token.service';
import { CODE_TTL_MS, MAX_CHALLENGES_PER_HOUR, MAX_FAILED_ATTEMPTS, MAX_RESENDS } from './two-factor.constant';
import { codeMatches, generateCode, hashCode, maskEmail, type ResendProblem, resendProblem, verifyProblem } from './two-factor.util';

const PROBLEMS: Record<Exclude<ResendProblem, null>, [EAuthErrorCode, HttpStatus]> = {
  dead: [EAuthErrorCode.AUTH_MFA_CHALLENGE_INVALID, HttpStatus.UNAUTHORIZED],
  locked: [EAuthErrorCode.AUTH_MFA_LOCKED, HttpStatus.UNAUTHORIZED],
  limit: [EAuthErrorCode.AUTH_MFA_RESEND_LIMIT, HttpStatus.TOO_MANY_REQUESTS],
  'too-soon': [EAuthErrorCode.AUTH_MFA_RESEND_TOO_SOON, HttpStatus.TOO_MANY_REQUESTS],
};

const fail = (problem: Exclude<ResendProblem, null>): never => throwAppError(PROBLEMS[problem][0], undefined, PROBLEMS[problem][1]);

/** Vòng đời mã 6 số của admin: tạo, gửi, gửi lại, kiểm. Khoá `users` trước, rồi challenge */
@Injectable()
export class TwoFactorService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    private readonly mailService: MailService,
    private readonly tokenService: TokenService,
    private readonly auditService: AuditService,
  ) {}

  async start(user: User) {
    const code = generateCode();
    const challenge = await this.dataSource.transaction((manager) => this.createChallenge(manager, user.id, code));
    try {
      await this.sendCode(user, challenge.id, code);
    } catch (error) {
      await this.dataSource.getRepository(AdminLoginChallenge).update(challenge.id, { supersededAt: new Date() });
      throw error;
    }
    return {
      mfaRequired: true as const,
      challengeId: challenge.id,
      email: maskEmail(user.email),
      expiresAt: challenge.expiresAt,
      resendsLeft: MAX_RESENDS,
    };
  }

  async resend(challengeId: string) {
    const code = generateCode();
    const { challenge, user } = await this.dataSource.transaction(async (manager) => {
      const found = await findLocked(manager, AdminLoginChallenge, { id: challengeId });
      if (!found) return fail('dead');
      const now = new Date();
      const problem = resendProblem(found, now);
      if (problem) return fail(problem);
      Object.assign(found, {
        codeHash: hashCode(found.id, code, this.secret),
        expiresAt: new Date(now.getTime() + CODE_TTL_MS),
        lastSentAt: now,
        resendCount: found.resendCount + 1,
      });
      return { challenge: await manager.save(found), user: await this.requireActiveAdmin(manager, found.userId) };
    });
    await this.sendCode(user, challenge.id, code);
    return { expiresAt: challenge.expiresAt, resendsLeft: MAX_RESENDS - challenge.resendCount };
  }

  async verify(challengeId: string, code: string) {
    // Lần sai phải được commit nên trả về trong transaction rồi mới ném lỗi
    const result = await this.dataSource.transaction(async (manager) => {
      const challenge = await findLocked(manager, AdminLoginChallenge, { id: challengeId });
      if (!challenge) return fail('dead');
      const problem = verifyProblem(challenge, new Date());
      if (problem) return fail(problem);
      const user = await this.requireActiveAdmin(manager, challenge.userId);

      if (!codeMatches(challenge.id, code, this.secret, challenge.codeHash)) {
        challenge.failedAttempts += 1;
        await manager.save(challenge);
        const locked = challenge.failedAttempts >= MAX_FAILED_ATTEMPTS;
        await this.auditService.record(
          {
            action: locked ? 'MFA_LOCKED' : 'MFA_CODE_FAILED',
            actor: user,
            targetType: 'user',
            targetId: user.id,
            metadata: { failedAttempts: challenge.failedAttempts },
          },
          manager,
        );
        return { user: null, locked };
      }

      challenge.consumedAt = new Date();
      await manager.save(challenge);
      return { user, locked: false };
    });

    if (!result.user) {
      if (result.locked) return fail('locked');
      return throwAppError(EAuthErrorCode.AUTH_MFA_CODE_INVALID, undefined, HttpStatus.UNAUTHORIZED);
    }
    return this.tokenService.openSession(result.user, { mfa: true });
  }

  private async createChallenge(manager: EntityManager, userId: string, code: string) {
    // Khoá dòng user để các lần đăng nhập đồng thời không cùng lọt qua trần số challenge
    await findLocked(manager, User, { id: userId });
    const now = new Date();
    const recent = await manager.count(AdminLoginChallenge, {
      where: { userId, createdAt: MoreThan(new Date(now.getTime() - 3_600_000)) },
    });
    if (recent >= MAX_CHALLENGES_PER_HOUR) {
      throwAppError(EAuthErrorCode.AUTH_MFA_TOO_MANY_REQUESTS, undefined, HttpStatus.TOO_MANY_REQUESTS);
    }
    await manager.update(AdminLoginChallenge, { userId, consumedAt: IsNull(), supersededAt: IsNull() }, { supersededAt: now });

    const challenge = manager.create(AdminLoginChallenge, { userId, lastSentAt: now, expiresAt: new Date(now.getTime() + CODE_TTL_MS) });
    challenge.generateId();
    challenge.codeHash = hashCode(challenge.id, code, this.secret);
    return manager.save(challenge);
  }

  private async requireActiveAdmin(manager: EntityManager, userId: string): Promise<User> {
    const user = await manager.findOne(User, { where: { id: userId } });
    if (user?.status !== 'active' || user.role !== 'admin') return fail('dead');
    return user;
  }

  private async sendCode(user: User, challengeId: string, code: string) {
    await this.mailService.send({
      to: user.email,
      subject: 'Mã đăng nhập quản trị',
      text: `Mã đăng nhập của bạn: ${code}\nMã hết hạn sau ${CODE_TTL_MS / 60_000} phút và chỉ dùng một lần.\nNếu bạn không vừa đăng nhập, hãy đổi mật khẩu tài khoản Google ngay.`,
    });
    await this.auditService.record({ action: 'MFA_CODE_SENT', actor: user, targetType: 'login_challenge', targetId: challengeId });
  }

  private get secret(): string {
    return this.configService.get<string>('JWT_SECRET', DEFAULT_JWT_SECRET);
  }
}
