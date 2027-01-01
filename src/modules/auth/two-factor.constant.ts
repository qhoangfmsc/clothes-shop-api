export const CODE_TTL_MS = 5 * 60_000;
export const MAX_FAILED_ATTEMPTS = 5;
export const MAX_RESENDS = 3;
export const RESEND_COOLDOWN_MS = 60_000;
/** Sau mốc này phải đăng nhập lại, không gửi lại mã nữa */
export const CHALLENGE_RESEND_WINDOW_MS = 15 * 60_000;
/** Chặn đăng nhập lại liên tục để đặt lại số lần sai */
export const MAX_CHALLENGES_PER_HOUR = 5;
