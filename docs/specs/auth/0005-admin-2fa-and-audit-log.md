# 0005 — Xác thực 2 bước qua email cho admin, nhật ký, route admin bắt buộc role admin

> Module: `auth` (+ `audit`, `mail` mới) · Trạng thái: Implemented · Ngày: 2026-12-31
> Trạng thái: Draft → Approved → Implemented (hoặc Superseded bởi NNNN)
> Nhà cung cấp mail đã thay ở [mail/0001](../mail/0001-resend-provider.md).

## 1. Bối cảnh & vấn đề

- `AuthService.googleLogin` cấp access + refresh token ngay sau khi Google xác thực: mất tài khoản Google của admin là mất quyền quản trị shop.
- Không có nhật ký thao tác: không truy được ai đổi giá, hoàn tiền, khoá user.
- Mọi route `/api/admin/*` chỉ kiểm `@Permissions`; user `role='user'` được cấp quyền (qua `PATCH /api/admin/users/:id`) vẫn vào được. Chưa route nào bắt buộc role admin.
- Chưa có dịch vụ gửi email.

## 2. Mục tiêu & ngoài phạm vi

**Mục tiêu**
- Admin đăng nhập Google xong phải nhập mã 6 số gửi qua email mới có token; lần đăng nhập nào cũng hỏi.
- Mã lưu dạng băm, sống 5 phút, dùng một lần, sai 5 lần thì khoá; gửi lại có giới hạn.
- Bảng nhật ký append-only: ai, làm gì, lúc nào, IP nào.
- Mọi route `/api/admin/*` bắt buộc `role='admin'`.

**Ngoài phạm vi:** API/màn hình xem nhật ký · 2FA cho khách · TOTP, passkey, thiết bị tin cậy · email thông báo đơn hàng · sửa FE (repo `clothes-shop`, cần thêm bước nhập mã).

## 3. Thiết kế

### 3.1 Phương án đã cân nhắc

**Gửi email.** Render chặn cổng 25/465/587 đi ra với web service gói free (từ 2025-09-26; gói trả phí mở 465/587).

| Phương án | Ưu | Nhược |
|---|---|---|
| A. SMTP Gmail + App Password | Đơn giản, không cần domain | Không chạy trên Render free |
| B. Gmail API qua HTTPS (OAuth refresh token, scope `gmail.send`) | Gửi từ chính Gmail, không cần domain, chạy trên free | Cấu hình OAuth nhiều bước; app để "Testing" thì refresh token hết hạn sau 7 ngày |
| C. Brevo HTTP API, xác minh một địa chỉ gửi | Một API key, chạy trên free | Không có domain thì thư dễ bị đổi địa chỉ gửi hoặc vào spam |

**Chọn B** (người dùng chốt 2026-12-31): chạy trên mọi gói Render, không cần domain. OAuth app phải ở trạng thái "In production" để refresh token không hết hạn sau 7 ngày.

**Chặn admin.** (1) `@AdminOnly()` trên từng controller admin + test bất biến "mọi route `/api/admin` có đánh dấu" · (2) guard suy theo tiền tố URL. Chọn (1): tường minh, không phụ thuộc chuỗi path.

**Trạng thái "đã qua 2FA".** Claim `mfa: true` trong JWT; `JwtStrategy` và refresh từ chối token của admin thiếu claim. Nhờ đó refresh token 30 ngày đã cấp trước đây không bỏ qua được 2FA, và user vừa được nâng lên admin phải đăng nhập lại.

### 3.2 Kiến trúc & ranh giới

```
auth ──► mail (MailService)       audit ◄── auth, user, product, refund, site-config
```

- `modules/mail/`: `MailService.send({ to, subject, text })`; Gmail API (đổi refresh token lấy access token rồi `messages/send`) nằm sau biên này.
- `modules/audit/`: entity `AuditLog`, `AuditService.record(entry, manager?)`; không phụ thuộc module nghiệp vụ.
- `modules/auth/` giữ phẳng: `TwoFactorService` (vòng đời mã), `TokenService` (ký, đọc token, mở phiên), util thuần sinh và so mã.
- `common/`: decorator `AdminOnly` (`PermissionsGuard` đọc thêm), middleware `requestContext` (`AsyncLocalStorage`, đăng ký sau body parser) để nhật ký biết IP và người gọi mà không đổi chữ ký service.

### 3.3 Design pattern áp dụng

| Pattern | Dùng ở | Vấn đề | Cái giá |
|---|---|---|---|
| Adapter | `MailService` | Nghiệp vụ không biết định dạng nhà cung cấp mail | Thêm một module |
| Unit of Work + khoá dòng | verify mã; hoàn tiền + nhật ký | Đếm sai không được mất khi có request song song; nhật ký tiền không lệch dữ liệu | Truyền `EntityManager` |
| Ambient context (`AsyncLocalStorage`) | `requestContext` | Hoàn tiền tự sinh nằm sâu 3 tầng, không có IP; luồn tham số qua mọi service là đổi lan | Phụ thuộc ngầm, chỉ `AuditService` được đọc |
| Hàm một điểm đổi | `AuditService.record` | Nhiều luồng ghi cùng một dạng nhật ký | Module nghiệp vụ thêm một dependency |

Không dùng event bus cho nhật ký: handler chạy ngoài transaction.

### 3.4 Kiểm tra SOLID

| Nguyên lý | Đạt? | Ghi chú |
|---|---|---|
| S | ✔ | `TwoFactorService` lo mã; `AuthService` lo token; `AuditService` lo ghi nhật ký |
| O | ✔ | Hành động mới = thêm vào `AUDIT_ACTIONS` |
| L | n.a. | Không kế thừa mới |
| I | ✔ | `record` nhận đúng `AuditEntry` |
| D | ✔ | Nhà cung cấp mail bọc ở biên |

Lưu ý trần 5 dependency: `AuthService` đang có 5, nên 2FA tách service riêng.

### 3.5 Dữ liệu

Một migration.

- `admin_login_challenges`: `user_id` (FK users CASCADE, INDEX với `created_at`), `code_hash`, `expires_at`, `failed_attempts` (CHECK 0–5), `resend_count` (CHECK 0–3), `last_sent_at`, `consumed_at`, `superseded_at`.
- `audit_logs`: `actor_id` (nullable = hệ thống), `actor_email` (chụp lại), `action` (CHECK IN), `target_type`, `target_id`, `metadata` jsonb, `ip`, `created_at`. Không FK để lịch sử còn khi xoá user. INDEX `created_at`, `(actor_id, created_at)`, `action`.

Mã sinh bằng `crypto.randomInt`, lưu `HMAC-SHA256(challengeId:code, JWT_SECRET)` (6 số mà băm không khoá thì dò ngược được ngay), so bằng `timingSafeEqual`.

### 3.6 API / contract

| Route | Vào | Ra |
|---|---|---|
| `POST /api/auth/google` (khách) | như cũ | như cũ |
| `POST /api/auth/google` (admin) | như cũ | `{ mfaRequired: true, challengeId, email (che), expiresAt, resendsLeft }` |
| `POST /api/auth/2fa/verify` (mới, public) | `{ challengeId, code }` | `{ accessToken, refreshToken, user }` |
| `POST /api/auth/2fa/resend` (mới, public) | `{ challengeId }` | `{ expiresAt, resendsLeft }` |

Cả ba chịu rate limit `auth`. Mã lỗi mới: 2220 mã sai · 2221 hết hạn hoặc không còn hiệu lực · 2222 đã khoá · 2223 hết lượt gửi lại · 2224 gửi lại quá sớm · 2225 quá nhiều lần yêu cầu mã · 2301 không gửi được email (503, module mail).

**Phá vỡ hợp đồng:** admin không đăng nhập được cho tới khi FE có bước nhập mã.

### 3.7 Luồng xử lý, transaction, lock

- **Đăng nhập admin:** tối đa 5 challenge/giờ/user (chặn đăng nhập lại để reset số lần sai); challenge cũ đánh `superseded_at`; lưu băm; gửi mail sau khi commit.
- **Verify:** khoá dòng challenge (`findLocked`) → kiểm hết hạn/đã dùng/khoá → sai thì `failed_attempts + 1` và **commit rồi mới ném lỗi**; đúng thì `consumed_at` → ký token `mfa: true`. Kiểm lại user còn `active` và còn là admin.
- **Gửi lại:** mã mới, hạn mới 5 phút, tối đa 3 lần, cách nhau ≥ 60 giây, trong 15 phút kể từ lúc đăng nhập; số lần sai **không** đặt lại.
- **Nhật ký:** hoàn tiền, khoá user, đổi giá ghi trong cùng transaction với thay đổi (các service đang `save` thẳng được bọc transaction).

| Hành động | Ghi khi | metadata |
|---|---|---|
| `LOGIN_SUCCEEDED` | cấp token (khách và admin) | role |
| `MFA_CODE_SENT` | gửi hoặc gửi lại mã | |
| `MFA_CODE_FAILED` / `MFA_LOCKED` | sai mã / lần sai thứ 5 | số lần sai |
| `PRODUCT_PRICE_CHANGED` | tạo hoặc sửa giá sản phẩm | giá cũ, mới |
| `PRICING_CONFIG_CHANGED` | đổi/xoá `EXCHANGE_RATE`, `SHIPPING_CONFIG` | cũ, mới |
| `REFUND_REQUESTED` / `COMPLETED` / `REJECTED` | kể cả yêu cầu sinh từ huỷ đơn, trả hàng | số tiền VND, đơn |
| `USER_LOCKED` / `UNLOCKED` / `ACCESS_CHANGED` | đổi status, role, permissions | cũ, mới |

Không bao giờ ghi mã, token, secret.

### 3.8 Lỗi & trường hợp biên

| Tình huống | Hành vi |
|---|---|
| Gửi mail lỗi | 503 / 2301, challenge bị huỷ; không cấp token (fail closed) |
| Hai verify đúng đồng thời | Một thành công, một 2221 |
| Nhiều verify sai đồng thời | Đếm đủ từng lần, không quá 5 |
| Token admin không có `mfa` | 401 / refresh 2202 |
| User thường gọi route admin, dù có quyền | 403 / 9001 |

### 3.9 Ảnh hưởng & kiểm tra lại

Mức **toàn bộ** (`yarn impact`: guard chung và migration; 41/41 flow).

| Bên liên quan | Vì sao | Kiểm tra lại bằng |
|---|---|---|
| Mọi route admin | Chặn theo role; staff chỉ có permission mất quyền vào | `access-matrix`, `route-table` (sửa kỳ vọng) |
| order, return | Yêu cầu hoàn sinh tự động có ghi nhật ký | `cancel-and-refund`, `return-admin`, `concurrency`, `lock-contract` |
| Test dùng token admin | `bearer()` phải thêm `mfa` cho admin | toàn bộ flow |
| FE `clothes-shop` | Hợp đồng đăng nhập admin đổi | deploy FE cùng lúc |

Env mới `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, `GMAIL_SENDER`: bắt buộc ở production (`env.validation.ts`, `test-env.ts`), đặt trên Render **trước** khi merge.

## 4. Kế hoạch test

| Tầng | Case | File |
|---|---|---|
| Unit | sinh/so mã, hạn, khoá, giới hạn gửi lại, che email | `src/modules/auth/two-factor/*.spec.ts` |
| Unit | adapter mail (fetch giả): thành công, lỗi → 2301 | `src/modules/mail/*.spec.ts` |
| Flow | đăng nhập 2 bước, dùng một lần, hết hạn, sai 5 lần, gửi lại, 5 challenge/giờ, verify đồng thời, token cũ bị từ chối | `test/flows/auth/two-factor.flow.ts` |
| Flow | từng hành động sinh đúng một dòng nhật ký; thao tác rollback thì không có dòng | `test/flows/audit/audit-log.flow.ts` |
| Flow | user đủ mọi permission vẫn 403 ở mọi route admin | `test/flows/access/*` |
| Ràng buộc DB | CHECK `failed_attempts`, `action` | cùng file flow |

## 5. Rủi ro & rollback

- **Khoá mất admin** nếu mail hỏng hoặc FE chưa cập nhật. Cách quay lại: redeploy bản trước trên Render; bảng mới không ảnh hưởng bản cũ.
- Admin đang đăng nhập bị đăng xuất sau deploy (token thiếu `mfa`), đúng chủ ý.
- Nhật ký chứa IP là dữ liệu cá nhân; chưa có chính sách xoá theo hạn.

## 6. Kết quả triển khai

- **Code:** module mới `audit`, `mail`; `auth` thêm `TwoFactorService`, `TokenService`, entity challenge; `AdminOnly` + `requestContext` ở `common`; nhật ký ở `user`, `product`, `refund`, `site-config`; migration `1798701630685`.
- **Khác thiết kế:** `pending-count` bỏ lọc theo permission (thành code chết khi chỉ admin vào được) và luôn trả đủ năm key. Gửi mail lỗi khi gửi lại không huỷ challenge. Không có decorator `ClientIp` (dùng `requestContext`).
- **Docs:** `modules/{auth,audit,mail,common,user,product,refund,site-config,pending-count}.md`, dòng quyền của các module có route admin, `docs/README.md`, `test/README.md`.
- **Test:** flow `auth/two-factor`, `audit/audit-log`, `access/*`; unit `two-factor.util`, `gmail-message.util`, `mail.service`, `user-audit.util`, `auth.service`.
