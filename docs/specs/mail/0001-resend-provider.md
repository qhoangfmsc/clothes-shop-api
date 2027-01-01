# 0001 — Gửi mail qua Resend với địa chỉ hệ thống

- Module: mail
- Trạng thái: Implemented
- Ngày: 2027-01-01
- Thay phần chọn nhà cung cấp mail của [auth/0005](../auth/0005-admin-2fa-and-audit-log.md); luồng 2FA không đổi.

## 1. Bối cảnh

auth/0005 chọn Gmail API, nhưng hộp thư của shop là `contact@doovan.vn` trên Zoho Mail nên không dùng được. Render free chặn cổng SMTP.

## 2. Mục tiêu / ngoài phạm vi

- Gửi từ địa chỉ hệ thống, miễn phí lâu dài, hạn mức theo tháng, cấu hình gọn.
- Ngoài phạm vi: đổi luồng mã 6 số, mail đơn hàng, retry, đổi nơi nhận thư (vẫn là Zoho).

## 3. Thiết kế

| Phương án | Ưu | Nhược |
|---|---|---|
| A. Resend (HTTPS, một API key) | Một request, 3.000 thư/tháng | Trần 100 thư/ngày; phải xác minh domain bằng DNS |
| B. Zoho Mail API | Cùng nhà cung cấp hộp thư | OAuth nhiều biến; chưa rõ gói free có cho dùng |
| C. ZeptoMail | Một token | Trả theo credit có hạn |

Chọn A. Hai biến: `RESEND_API_KEY`, `SYSTEM_MAIL` (địa chỉ gửi chung của mọi mail hệ thống, không gắn tên nhà cung cấp). Bắt buộc ở production.

**3.3 Pattern:** Adapter giữ nguyên ở `MailService`; không thêm interface/Strategy vì chỉ có một nhà cung cấp. Giá: đổi nhà cung cấp phải sửa file này.

**3.4 SOLID:** S ✔ · O n.a. · L n.a. · I ✔ (`send({ to, subject, text })`) · D ✔ nghiệp vụ không biết Resend.

**3.7 Lỗi:** thiếu cấu hình, Resend trả lỗi (kể cả hết hạn mức, domain chưa xác minh) hoặc quá 10 giây thì 503 / 2301. Log ghi mã HTTP, không ghi nội dung thư.

**3.9 Ảnh hưởng:** module mail, người dùng duy nhất là auth (2FA); `env.validation` thuộc core nên chạy toàn bộ.

## 4. Kế hoạch test

- Unit `mail.service.spec.ts`: đúng URL/header/body; thiếu cấu hình không gọi ra ngoài; lỗi nhà cung cấp và mạng ra 2301.
- Unit `env.validation.spec.ts`: thiếu một trong hai biến thì production không chạy.
- Flow `auth/two-factor` với Resend giả ở `fetch`.

## 5. Rủi ro & rollback

Domain chưa xác minh trên Resend thì admin không đăng nhập được: xác minh và thử gửi thật trước khi merge. Rollback: deploy lại bản trước.

## 6. Kết quả

Đúng thiết kế. Sửa `mail.service.ts` (bỏ `gmail-message.util.ts`), `env.validation.ts`, `test-env.ts`, `test/support/mail.ts`, `smoke-prod.sh`; docs `mail.md`, `common.md`, `README.md`. Ngày 2027-01-01: domain `doovan.vn` đã xác minh trên Resend; gửi thử một mã đăng nhập thật từ máy dev, Resend nhận thư.
