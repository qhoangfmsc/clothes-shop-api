import type { MailMessage } from '../mail/mail.service';
import { CODE_TTL_MS } from './two-factor.constant';

// Ảnh nền trong suốt để chế độ tối không hiện ô trắng
const MARK_URL = 'https://doovan.vn/brand/logo_fit.png';
const WORDMARK_URL = 'https://doovan.vn/brand/brand_fit.png';
const BRAND = '#A49078';
const BRAND_DEEP = '#6E6151';
const FONT = "font-family:'Helvetica Neue',Helvetica,Arial,sans-serif";

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escapeHtml = (value: string) => value.replace(/[&<>"]/g, (char) => ESCAPES[char]);

const formatVietnamTime = (date: Date) =>
  new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);

/** Thư mã đăng nhập: HTML bố cục bảng + style inline (ứng dụng mail bỏ CSS ngoài), kèm bản chữ thuần */
export function loginCodeMail(input: { name: string | null; code: string; expiresAt: Date }): Omit<MailMessage, 'to'> {
  const greeting = input.name ? `Xin chào ${input.name},` : 'Xin chào,';
  const minutes = CODE_TTL_MS / 60_000;
  const until = `${formatVietnamTime(input.expiresAt)} (GMT+7)`;
  const warning = 'Nếu bạn không vừa đăng nhập, hãy đổi mật khẩu tài khoản Google ngay. Không chia sẻ mã này cho bất kỳ ai.';

  return {
    subject: 'Xác thực OTP',
    text: `${greeting}\n\nMã OTP của bạn: ${input.code}\nMã có hiệu lực ${minutes} phút, đến ${until}, và chỉ dùng một lần.\n\n${warning}\n\nDOOVAN · doovan.vn`,
    html: `<!doctype html>
<html lang="vi">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"></head>
<body style="margin:0;padding:0;background:#FBF8F1;">
<div style="display:none;max-height:0;overflow:hidden;">Mã có hiệu lực ${minutes} phút, chỉ dùng một lần.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FBF8F1;">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#FFFFFF;border:1px solid #EDE9E4;border-top:4px solid ${BRAND};border-radius:12px;">
<tr><td align="center" style="padding:36px 32px 8px;">
<img src="${MARK_URL}" width="60" height="64" alt="" style="display:block;border:0;">
<img src="${WORDMARK_URL}" width="132" height="23" alt="DOOVAN" style="display:block;border:0;margin-top:12px;color:${BRAND};font-size:22px;letter-spacing:6px;">
</td></tr>
<tr><td style="padding:24px 32px 0;${FONT};color:#1A1917;">
<h1 style="margin:0 0 20px;font-size:20px;font-weight:600;text-align:center;">Xác thực OTP</h1>
<p style="margin:0 0 8px;font-size:15px;line-height:1.6;">${escapeHtml(greeting)}</p>
<p style="margin:0;font-size:15px;line-height:1.6;">Nhập mã dưới đây để hoàn tất đăng nhập tài khoản của bạn.</p>
</td></tr>
<tr><td style="padding:24px 32px;">
<div style="background:#F5EFE0;border-radius:10px;padding:20px 8px;text-align:center;font-family:'Courier New',Courier,monospace;font-size:36px;font-weight:700;letter-spacing:10px;color:#1A1917;">${input.code}</div>
<p style="margin:12px 0 0;${FONT};font-size:13px;line-height:1.6;text-align:center;color:${BRAND_DEEP};">Hiệu lực ${minutes} phút, đến <strong>${until}</strong> · dùng một lần</p>
</td></tr>
<tr><td style="padding:0 32px 28px;"><p style="margin:0;border-top:1px solid #EDE9E4;padding-top:20px;${FONT};font-size:13px;line-height:1.6;color:#6B6560;">${warning}</p></td></tr>
</table>
<p style="margin:20px 0 0;${FONT};font-size:12px;line-height:1.8;color:${BRAND_DEEP};">DOOVAN · <a href="https://doovan.vn" style="color:${BRAND_DEEP};">doovan.vn</a></p>
</td></tr>
</table>
</body>
</html>`,
  };
}
