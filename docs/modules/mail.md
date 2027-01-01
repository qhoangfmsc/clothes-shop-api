# mail (`src/modules/mail`)

> Cập nhật lần cuối: 2027-01-01

## 1. Tổng quan

Gửi email thuần văn bản qua Resend API (HTTPS). Không có API và không có bảng.

| Mục | Giá trị |
|---|---|
| Thư mục | `src/modules/mail` |
| Route prefix | không có |
| Bảng DB | không có |
| Module phụ thuộc | Resend API |
| Export | `MailService` |

## 2. Mục đích & nghiệp vụ phục vụ

- Gửi mã đăng nhập 2FA cho admin ([auth](auth.md)).

## 3. Submodule & chức năng

| Submodule | Controller | Route prefix | Truy cập | Chức năng |
|---|---|---|---|---|
| Gửi thư | không có | — | — | `MailService.send({ to, subject, text, html? })` |

## 4. Chi tiết

### 4.1 API

Không có route.

### 4.2 Dữ liệu

Không có bảng.

### 4.3 Validation (3 tầng)

- Nội dung gửi dạng JSON nên không có header thư tự ghép.

### 4.4 Luồng xử lý & quy tắc nghiệp vụ

1. `POST api.resend.com/emails` với `{ from: "DOOVAN <SYSTEM_MAIL>", to, subject, text, html }`, Bearer `RESEND_API_KEY`. Timeout 10 giây, không retry.
2. Mọi mail hệ thống gửi từ `SYSTEM_MAIL`; hộp thư nhận trả lời nằm ở Zoho Mail.

### 4.5 Error code

| Code | Tên | Khi nào |
|---|---|---|
| 2301 | `EMailErrorCode.MAIL_SEND_FAILED` (503) | Thiếu cấu hình, key bị từ chối, Resend trả lỗi (kể cả hết hạn mức) hoặc không tới được |

### 4.6 Phụ thuộc & cấu hình

`RESEND_API_KEY`, `SYSTEM_MAIL`. Bắt buộc ở production. Domain của `SYSTEM_MAIL` phải được xác minh trên Resend (bản ghi DNS, giữ nguyên MX của Zoho). Gói free: 100 thư/ngày, 3.000 thư/tháng.

### 4.7 Test

`mail.service.spec.ts` (`fetch` giả). Flow 2FA giả Resend bằng `test/support/mail.ts`.

### 4.8 Lưu ý hiện trạng

- Domain `doovan.vn` đã xác minh trên Resend (2027-01-01, vùng Tokyo).
- Dev chưa cấu hình mail thì đăng nhập admin trả 503 / 2301.
- Render free chặn cổng SMTP nên không dùng SMTP.

### 4.9 Thiết kế & pattern

| Pattern / nguyên lý | Chỗ dùng | Vì sao |
|---|---|---|
| Adapter | `MailService` | Nghiệp vụ không biết định dạng của nhà cung cấp |
