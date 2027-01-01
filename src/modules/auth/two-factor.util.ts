import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import type { AdminLoginChallenge } from './admin-login-challenge.entity';
import { CHALLENGE_RESEND_WINDOW_MS, MAX_FAILED_ATTEMPTS, MAX_RESENDS, RESEND_COOLDOWN_MS } from './two-factor.constant';

export const generateCode = (): string => String(randomInt(0, 1_000_000)).padStart(6, '0');

/** HMAC có khoá: 6 chữ số mà băm trần thì lộ DB là dò ra ngay. Gắn challengeId để hash không dùng lại được */
export const hashCode = (challengeId: string, code: string, secret: string): string =>
  createHmac('sha256', secret).update(`${challengeId}:${code}`).digest('hex');

export const codeMatches = (challengeId: string, code: string, secret: string, codeHash: string): boolean =>
  timingSafeEqual(Buffer.from(hashCode(challengeId, code, secret)), Buffer.from(codeHash));

export const maskEmail = (email: string): string => {
  const [name, domain] = email.split('@');
  return `${name.slice(0, 1)}***@${domain}`;
};

export type ChallengeProblem = 'locked' | 'dead' | null;

type ChallengeState = Pick<AdminLoginChallenge, 'failedAttempts' | 'consumedAt' | 'supersededAt' | 'expiresAt' | 'createdAt'>;

export function verifyProblem(challenge: ChallengeState, now: Date): ChallengeProblem {
  if (challenge.failedAttempts >= MAX_FAILED_ATTEMPTS) return 'locked';
  if (challenge.consumedAt || challenge.supersededAt || challenge.expiresAt <= now) return 'dead';
  return null;
}

export type ResendProblem = ChallengeProblem | 'limit' | 'too-soon';

export function resendProblem(
  challenge: ChallengeState & Pick<AdminLoginChallenge, 'resendCount' | 'lastSentAt'>,
  now: Date,
): ResendProblem {
  if (challenge.failedAttempts >= MAX_FAILED_ATTEMPTS) return 'locked';
  const tooOld = now.getTime() - challenge.createdAt.getTime() > CHALLENGE_RESEND_WINDOW_MS;
  if (challenge.consumedAt || challenge.supersededAt || tooOld) return 'dead';
  if (challenge.resendCount >= MAX_RESENDS) return 'limit';
  return now.getTime() - challenge.lastSentAt.getTime() < RESEND_COOLDOWN_MS ? 'too-soon' : null;
}
