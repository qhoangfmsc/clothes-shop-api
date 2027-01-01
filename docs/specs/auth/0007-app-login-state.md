# 0007 — State đăng ký và dùng một lần cho `/app-login`

> Module: `auth` · Trạng thái: Implemented · Ngày: 2027-01-01
> Trạng thái: Draft → Approved → Implemented (hoặc Superseded bởi NNNN)

## 1. Bối cảnh & vấn đề

FE nhận mọi `port`, `state` đúng dạng ở `/app-login`: ai gõ tay link rồi đăng nhập Google đều làm FE đưa refresh token về `127.0.0.1:<port>`. FE không tự chứng minh được link đến từ app. BE cần phát `state` và chỉ cho đổi một lần trong thời hạn.

## 2. Mục tiêu & ngoài phạm vi

**Mục tiêu**
- Chỉ state do BE phát, còn hạn, chưa dùng mới claim được; chỉ admin (đã qua 2FA) claim được.

**Ngoài phạm vi:** đổi luồng đăng nhập Google · xoay vòng refresh token · ràng buộc state với thiết bị/port (PKCE) · sửa FE và app.

## 3. Thiết kế

### 3.1 Phương án đã cân nhắc

| Phương án | Ưu | Nhược |
|---|---|---|
| A. Bảng `app_login_states`, lưu SHA-256, claim bằng một câu `UPDATE` có điều kiện | Dùng một lần thật, nguyên tử, đúng khi nhiều instance | Thêm bảng, endpoint public ghi DB |
| B. State là JWT ký, không lưu | Không cần bảng | Không chặn được dùng lại |
| C. Redis `GETDEL` | Tự hết hạn | Redis là tuỳ chọn ở dự án này |

**Chọn A.** Dòng hết hạn xoá ngay khi phát state mới (không thêm job định kỳ: bảng chỉ lớn lên khi có người phát).

### 3.2 Kiến trúc & ranh giới

Trong `auth` (phẳng): `app-login.controller.ts` → `app-login.service.ts` → repository `AppLoginState`; sinh/băm state ở `app-login.util.ts` (thuần). Không phụ thuộc module mới.

### 3.3 Design pattern áp dụng

| Pattern | Dùng ở | Giải quyết vấn đề gì | Cái giá |
|---|---|---|---|
| Compare-and-set (UPDATE có điều kiện) | `AppLoginService.claim` | Hai claim đồng thời chỉ một bên thắng, không cần khoá dòng/transaction | Không biết vì sao trượt (cố ý: một lỗi chung) |

### 3.4 Kiểm tra SOLID

| Nguyên lý | Đạt? | Ghi chú |
|---|---|---|
| S | ✔ | `AppLoginService` chỉ lo vòng đời state; tách khỏi `AuthService` |
| O | n.a. | Không có biến thể |
| L | n.a. | Chỉ kế thừa `BaseEntity` |
| I | ✔ | `claim` nhận `state` và `userId`, không nhận cả `User` |
| D | ✔ | Không có dịch vụ ngoài |

### 3.5 Dữ liệu

Bảng mới `app_login_states`: `id`, `created_at`, `updated_at` (theo `BaseEntity`), `state_hash` varchar(64) `UQ_app_login_states_state_hash`, `expires_at`, `used_at` null, `user_id` null (FK `users` ON DELETE SET NULL). Index `expires_at`, `user_id`. Chỉ thêm bảng, idempotent.

### 3.6 API / contract

| Endpoint | Quyền | Vào | Ra |
|---|---|---|---|
| `POST /api/auth/app-login/state` | Public, rate limit `auth` (10/phút/IP) | không | `200 { state, expiresIn: 300 }` |
| `POST /api/auth/app-login/claim` | JWT, `@AdminOnly`, `AUTH_ME` | `{ state }` khớp `^[A-Za-z0-9_-]{16,128}$` | `204` |

Lỗi mới: `2230 AUTH_APP_LOGIN_STATE_INVALID` (400), chung cho không tồn tại / hết hạn / đã dùng. `@AdminOnly` lần đầu dùng ngoài `/api/admin`: test `route-table` khai báo ngoại lệ theo tên.

"Quyền vào admin" trong yêu cầu = `role='admin'`: từ spec 0005 permission không mở được route admin.

### 3.7 Luồng, transaction, lock

- Phát: xoá dòng `expires_at < now()`, sinh 32 byte ngẫu nhiên (base64url), lưu hash với hạn 300 giây.
- Claim: guard chặn non-admin trước service (state còn nguyên); `UPDATE … SET used_at, user_id WHERE state_hash = ? AND used_at IS NULL AND expires_at > now()`; 0 dòng → 2230.

### 3.8 Lỗi & trường hợp biên

| Tình huống | Hành vi |
|---|---|
| State lạ / hết hạn / đã dùng | 400 / 2230 cùng message |
| Sai định dạng hoặc thiếu | 400 từ DTO |
| User thường | 403 / 9001, state chưa bị dùng |
| Admin token chưa qua 2FA | 401 |
| Quá giới hạn phát | 429 / 9201 |

### 3.9 Ảnh hưởng & kiểm tra lại

| Bên liên quan | Vì sao | Kiểm tra lại bằng |
|---|---|---|
| Mọi route (guard) | Thêm 2 route, một route `@AdminOnly` ngoài `/api/admin` | `flows/access` |
| Rate limit | Thêm route `auth` | `flows/rate-limit` |
| Module dùng `AuthService` | Không đổi service hiện có | toàn bộ unit + flow |

## 4. Kế hoạch test

| Tầng | Case | File |
|---|---|---|
| Unit | State 43 ký tự base64url, không lặp; hash SHA-256 hex | `src/modules/auth/app-login.util.spec.ts` |
| Flow | Phát + claim 204; chỉ lưu hash; claim lại, hết hạn, chưa phát → 2230; sai định dạng 400; user thường 403 rồi admin vẫn claim được; đồng thời chỉ một thắng; dọn dòng hết hạn; UNIQUE | `test/flows/auth/app-login.flow.ts` |
| Flow | Phát state bị giới hạn như đăng nhập | `test/flows/rate-limit/rate-limit.flow.ts` |

## 5. Rủi ro & rollback

- **Giới hạn của biện pháp:** endpoint phát state là public, nên kẻ tấn công vẫn lấy được state hợp lệ bằng script rồi dựng link trong 5 phút. Thiết kế chặn link gõ tay và link dùng lại, không chứng minh link đến từ app thật. Muốn chặn nốt: màn xác nhận ở FE ("cho phép ứng dụng trên máy này đăng nhập?") trước khi claim.
- **Thời hạn:** admin phải đăng nhập Google và nhập mã email trong 300 giây kể từ khi app phát state.
- Rollback: revert; `down` xoá bảng.

## 6. Kết quả triển khai

- File: `src/modules/auth/app-login{.controller,.service,.util,.constant,-state.entity}.ts`, `dtos/app-login.dto.ts`, `auth.module.ts`, mã lỗi 2230, migration `1798802073333-AddAppLoginStates`.
- Khác thiết kế: không.
- Docs: `docs/modules/auth.md`, `common.md`.
- Test: `app-login.util.spec.ts`, `flows/auth/app-login.flow.ts`, một ca ở `rate-limit.flow.ts`, ngoại lệ `@AdminOnly` và snapshot ở `route-table`; `test/README.md`.
