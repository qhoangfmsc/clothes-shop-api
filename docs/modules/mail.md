# mail (`src/modules/mail`)

> Cập nhật lần cuối: 2026-12-31

## 1. Tổng quan

Gửi email thuần văn bản qua Gmail API (HTTPS). Không có API và không có bảng.

| Mục | Giá trị |
|---|---|
| Thư mục | `src/modules/mail` |
| Route prefix | không có |
| Bảng DB | không có |
| Module phụ thuộc | Gmail API, Google OAuth2 token endpoint |
| Export | `MailService` |

## 2. Mục đích & nghiệp vụ phục vụ

- Gửi mã đăng nhập 2FA cho admin ([auth](auth.md)).

## 3. Submodule & chức năng

| Submodule | Controller | Route prefix | Truy cập | Chức năng |
|---|---|---|---|---|
| Gửi thư | không có | — | — | `MailService.send({ to, subject, text })` |

## 4. Chi tiết

### 4.1 API

Không có route.

### 4.2 Dữ liệu

Không có bảng.

### 4.3 Validation (3 tầng)

- Header bị bỏ ký tự xuống dòng (`buildRawMessage`) để không chèn được header.

### 4.4 Luồng xử lý & quy tắc nghiệp vụ

1. Đổi `GMAIL_REFRESH_TOKEN` lấy access token (`oauth2.googleapis.com/token`).
2. `POST gmail.googleapis.com/gmail/v1/users/me/messages/send` với MIME base64url. Mỗi request timeout 10 giây, không retry.

### 4.5 Error code

| Code | Tên | Khi nào |
|---|---|---|
| 2301 | `EMailErrorCode.MAIL_SEND_FAILED` (503) | Thiếu cấu hình, token bị từ chối, Gmail trả lỗi hoặc không tới được |

### 4.6 Phụ thuộc & cấu hình

`GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` (scope `gmail.send`), `GMAIL_SENDER`. Bắt buộc ở production.

Lấy refresh token: trong Google Cloud bật Gmail API; đặt OAuth consent screen ở trạng thái "In production" (ở "Testing" token hết hạn sau 7 ngày); tạo OAuth client loại Web với redirect URI `https://developers.google.com/oauthplayground`; ở OAuth Playground bật "Use your own OAuth credentials", cấp scope `https://www.googleapis.com/auth/gmail.send` bằng hộp thư gửi, đổi code lấy refresh token.

### 4.7 Test

`gmail-message.util.spec.ts`, `mail.service.spec.ts` (`fetch` giả). Flow 2FA giả Gmail bằng `test/support/mail.ts`.

### 4.8 Lưu ý hiện trạng

- Dev chưa cấu hình Gmail thì đăng nhập admin trả 503 / 2301.
- Render free chặn cổng SMTP nên không dùng SMTP.

### 4.9 Thiết kế & pattern

| Pattern / nguyên lý | Chỗ dùng | Vì sao |
|---|---|---|
| Adapter | `MailService` | Nghiệp vụ không biết định dạng của nhà cung cấp |
