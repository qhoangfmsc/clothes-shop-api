import type { JwtPayload } from '../../src/modules/auth/auth.constant';
import type { User } from '../../src/modules/user/user.entity';
import type { TestApp } from './test-app';

export interface BearerOptions {
  secret?: string;
  // số âm (vd '-1h') = token đã hết hạn
  expiresIn?: string;
  type?: JwtPayload['type'];
  // thế hệ token (`tv`); bỏ trống = token kiểu cũ không có claim
  tv?: number;
  // admin mặc định có claim `mfa`; false = token cấp mà chưa qua 2FA
  mfa?: boolean;
}

/** Header `Authorization` cho user; `options` để cố ý tạo token hỏng. */
export function bearer(
  testApp: TestApp,
  user: Pick<User, 'id' | 'email' | 'role'>,
  options: BearerOptions = {},
): { Authorization: string } {
  const payload: JwtPayload = { sub: user.id, email: user.email, role: user.role, type: options.type ?? 'access' };
  if (options.tv !== undefined) payload.tv = options.tv;
  if (options.mfa ?? user.role === 'admin') payload.mfa = true;
  const token = testApp.jwt.sign(payload, {
    secret: options.secret ?? process.env.JWT_SECRET,
    expiresIn: (options.expiresIn ?? '1h') as never,
  });
  return { Authorization: `Bearer ${token}` };
}
