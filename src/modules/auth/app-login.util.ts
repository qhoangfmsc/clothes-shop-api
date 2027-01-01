import { createHash, randomBytes } from 'node:crypto';
import { APP_LOGIN_STATE_BYTES } from './app-login.constant';

export const generateState = (): string => randomBytes(APP_LOGIN_STATE_BYTES).toString('base64url');

/** State đủ ngẫu nhiên nên SHA-256 không cần khoá bí mật */
export const hashState = (state: string): string => createHash('sha256').update(state).digest('hex');
