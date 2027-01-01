# 0007 — Thư OTP gọn chữ, logo nền trong suốt

> Module: `auth` · Trạng thái: Implemented · Ngày: 2027-01-01
> Sửa nội dung thư của [auth/0006](0006-branded-login-code-mail.md); bố cục giữ nguyên.

## 1. Bối cảnh

Thư nhắc nhiều tới quản trị; logo có nền trắng nên thành ô trắng ở chế độ tối.

## 2. Mục tiêu / ngoài phạm vi

- Tiêu đề "Xác thực OTP", không nhắc quản trị, bỏ dòng "thư tự động"; giữ lời chào, mã, hạn, cảnh báo, chân thư; logo nền trong suốt.
- Ngoài phạm vi: luồng 2FA, bố cục.

**3.3 Pattern:** không đổi. **3.4 SOLID:** không đổi. **3.9 Ảnh hưởng:** chỉ nội dung thư của `auth`.

## 4. Kế hoạch test

Unit `two-factor-mail.util.spec.ts` và flow `auth/two-factor` hiện có.

## 6. Kết quả

Đúng thiết kế. Ảnh `logo_fit.png`, `brand_fit.png` trên `doovan.vn`. Docs `auth.md`.
