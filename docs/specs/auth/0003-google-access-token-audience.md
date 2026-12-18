# 0003 — Kiểm audience của access token Google

> Module: `auth` · Trạng thái: Implemented · Ngày: 2026-12-16 · Cỡ: rút gọn

## 1. Bối cảnh & vấn đề

`POST /api/auth/google` nhận credential dạng access token (chuỗi không phải JWT, ≥ 200 ký tự) và gọi thẳng `fetchUserInfo` (`googleapis.com/oauth2/v3/userinfo`). Userinfo chỉ cho biết token còn hiệu lực và của ai, không cho biết token cấp cho client nào. Kẻ dựng một app Google khác, lấy access token của nạn nhân khi họ đăng nhập vào app đó, rồi gửi token này lên API sẽ nhận JWT của shop với danh tính nạn nhân (token substitution). Nhánh ID token đã kiểm `audience = GOOGLE_CLIENT_ID`; nhánh auth code an toàn vì token do chính server đổi bằng client secret.

## 2. Mục tiêu & ngoài phạm vi

- Access token gửi từ client chỉ được chấp nhận khi `aud` (do Google `tokeninfo` trả) bằng `GOOGLE_CLIENT_ID`; sai audience → 401 / 2210 và không gọi userinfo, không tạo user.
- Không đặt `GOOGLE_CLIENT_ID` thì mọi access token bị từ chối (đóng khi thiếu cấu hình, production vốn đã bắt buộc biến này).
- Ngoài phạm vi: nhánh auth code (token tự đổi, tin được); kiểm `email_verified`; đổi hợp đồng API (không thêm field, không đổi mã lỗi mới).

## 3. Thiết kế

`GoogleAuthService.verifyAccessToken(accessToken)`: `OAuth2Client.getTokenInfo` → so `aud` với `clientId` → gọi `fetchUserInfo`. Lỗi gọi tokeninfo → 2212; sai audience → 2210. `AuthService.googleLogin` gọi `verifyAccessToken` ở nhánh access token; `exchangeAuthCode` vẫn gọi `fetchUserInfo` trực tiếp.

3.3: không dùng pattern mới (thêm một bước kiểm trong adapter Google hiện có). Cái giá: thêm một request tới Google mỗi lần đăng nhập bằng access token.
3.4: S ✔ (`GoogleAuthService` vẫn chỉ lo việc xác thực với Google) · O n.a. · L n.a. · I ✔ (chỉ nhận chuỗi token) · D ✔ (SDK Google nằm trong adapter).

3.9 Phạm vi ảnh hưởng: `auth` đổi; `user` (upsert theo email) không đổi hành vi; flow `access` và mọi route dùng JWT không đổi. `test-env.ts` đặt `GOOGLE_CLIENT_ID` giả cố định (trước đây rỗng).

## 4. Kế hoạch test

| Tầng | Case | Vị trí |
|---|---|---|
| Unit | đúng audience → userinfo; sai audience → 2210 và không gọi userinfo; thiếu `GOOGLE_CLIENT_ID` → 2210; tokeninfo lỗi → 2212 | `google-auth.service.spec.ts` |
| Flow | token cấp cho app khác → 401 / 2210, không tạo user, không gọi userinfo; tokeninfo lỗi → 401 / 2212; token đúng audience vẫn đăng nhập được | `test/flows/auth/auth.flow.ts` |
| Phá thử | bỏ so sánh `aud` → flow đỏ | thủ công |

## 5. Rủi ro & rollback

Client đang gửi access token cấp cho client ID khác `GOOGLE_CLIENT_ID` của BE sẽ bị 401 / 2210: FE phải dùng cùng client ID với BE (hoặc dùng ID token / auth code). Rollback: `git revert`.

## 6. Kết quả triển khai

- **File:** `google-auth.service.ts` (`verifyAccessToken`), `auth.service.ts` (nhánh access token), `test/support/test-env.ts` (`GOOGLE_CLIENT_ID` giả).
- **Docs:** `auth.md` (4.4, 4.5, 4.7, 4.8), `common.md` (test infra), `docs/specs/README.md`, `test/README.md`.
- **Test:** 4 unit trong `google-auth.service.spec.ts`; 2 flow mới và 2 flow cũ cập nhật trong `auth.flow.ts`.
- **Sửa kèm:** `test/flows/review/review-customer.flow.ts` neo `day()` theo hiện tại (ngày cố định 2026-10 làm `canEdit` hết hạn theo đồng hồ thật nên flow đỏ, không liên quan auth).
