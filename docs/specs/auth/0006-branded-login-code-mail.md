# 0006 — Thư mã đăng nhập theo nhận diện DOOVAN

> Module: `auth` (+ `mail`) · Trạng thái: Implemented · Ngày: 2027-01-01

> Nội dung thư đã sửa ở [auth/0007](0007-simpler-otp-mail.md).

## 1. Bối cảnh

Thư 2FA là chữ thuần, người gửi chỉ hiện địa chỉ: khó nhận ra là của shop.

## 2. Mục tiêu / ngoài phạm vi

- Thư HTML có logo, màu thương hiệu, mã nổi bật, giờ hết hạn (GMT+7); người gửi `DOOVAN <SYSTEM_MAIL>`; vẫn kèm bản chữ.
- Ngoài phạm vi: đổi độ dài mã, thời hạn, luồng 2FA, đa ngôn ngữ, template engine.

**3.3 Pattern:** không dùng; một hàm thuần `loginCodeMail` là đủ cho một mẫu thư (chưa tới rule of three).
**3.4 SOLID:** S ✔ nội dung thư tách khỏi vòng đời mã · O n.a. · L n.a. · I ✔ nhận `name`, `code`, `expiresAt` · D ✔ không đổi.
**3.9 Ảnh hưởng:** `mail` thêm `html` tuỳ chọn; người dùng duy nhất là `auth`.

## 4. Kế hoạch test

Unit `two-factor-mail.util.spec.ts` (mã, giờ Việt Nam, escape tên Google), `mail.service.spec.ts` (người gửi, `html`); flow `auth/two-factor` giữ nguyên.

## 6. Kết quả

Đúng thiết kế. Logo lấy từ `https://doovan.vn/brand/doovan_bimi_256.png`. Docs `auth.md`, `mail.md`, `test/README.md`.
