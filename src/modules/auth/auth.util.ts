import type { User } from '../user/user.entity';
import type { JwtPayload } from './auth.constant';

/** Một luật chung cho access và refresh: token còn hiệu lực khi cùng thế hệ với user (thiếu `tv` = 0) */
export const isTokenVersionCurrent = (payload: Pick<JwtPayload, 'tv'>, user: Pick<User, 'tokenVersion'>): boolean =>
  (payload.tv ?? 0) === user.tokenVersion;
