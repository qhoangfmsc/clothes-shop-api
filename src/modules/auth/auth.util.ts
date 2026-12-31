import type { User } from '../user/user.entity';
import type { JwtPayload } from './auth.constant';

/** Một luật chung cho access và refresh: token còn hiệu lực khi cùng thế hệ với user (thiếu `tv` = 0) */
export const isTokenVersionCurrent = (payload: Pick<JwtPayload, 'tv'>, user: Pick<User, 'tokenVersion'>): boolean =>
  (payload.tv ?? 0) === user.tokenVersion;

/** Dạng user trả cho client: không lộ password, providerId, tokenVersion */
export const sanitizeUser = (user: User) => ({
  id: user.id,
  email: user.email,
  name: user.name,
  image: user.image,
  role: user.role,
  permissions: user.permissions,
  status: user.status,
  createdAt: user.createdAt,
});

/** Token của admin chỉ hợp lệ khi phiên đã qua 2FA; token cấp trước đó hoặc trước khi được nâng quyền bị từ chối */
export const hasRequiredMfa = (payload: Pick<JwtPayload, 'mfa'>, user: Pick<User, 'role'>): boolean =>
  user.role !== 'admin' || payload.mfa === true;
