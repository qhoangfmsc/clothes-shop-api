# 0004 — Đăng xuất có thu hồi token phía máy chủ (`tokenVersion`)

> Module: `auth` (chạm `user`) · Trạng thái: Implemented · Ngày: 2026-12-18 · Cỡ: đầy đủ (endpoint mới + migration + đổi cách xác thực)
> Phương án đã được người dùng chọn: `tokenVersion`.

## 1. Bối cảnh & vấn đề

Token là JWT không lưu trạng thái: access `JWT_EXPIRES_IN` (mặc định 1d), refresh `JWT_REFRESH_EXPIRES_IN` (mặc định 30d), refresh không xoay vòng (`AuthService.generateTokens`, `findUserForRefreshToken`, `JwtStrategy.validate`). Không có logout phía BE: FE chỉ xoá token ở trình duyệt, nên ai đã sao chép refresh token vẫn dùng được tới 30 ngày; access token tới 1 ngày. Hiện chỉ có hai cách làm token mất hiệu lực sớm: đổi `JWT_SECRET` (mọi người bị đăng xuất) hoặc khoá user (`status = 'disabled'`).

## 2. Mục tiêu & ngoài phạm vi

**Mục tiêu**
- `POST /api/auth/logout` làm **mọi** access và refresh token đã phát hành cho user đó mất hiệu lực ngay.
- Token đang lưu hành (chưa có claim `tv`) vẫn dùng được cho tới lần đăng xuất đầu tiên của user đó.
- Migration chỉ thêm cột, an toàn khi deploy cuốn chiếu; không thêm biến môi trường.

**Ngoài phạm vi**
- Đăng xuất từng thiết bị / danh sách phiên.
- Xoay vòng refresh token.
- Tự tăng `tokenVersion` khi admin khoá user hoặc đổi quyền (đã có chặn bằng `status`; quyền đọc từ DB mỗi request).
- Sửa repo FE.

## 3. Thiết kế

### 3.1 Phương án đã cân nhắc

| Phương án | Ưu | Nhược |
|---|---|---|
| A. `tokenVersion` (cột `users.token_version`, claim `tv`) | Không bảng mới, không dọn dẹp; không thêm truy vấn (user đã được nạp mỗi request); một câu `UPDATE` nguyên tử; idempotent | Đăng xuất **mọi thiết bị** của tài khoản, không chọn từng thiết bị |
| B. Danh sách đen `jti` (bảng `revoked_tokens`) | Thu hồi từng token/thiết bị | Bảng mới + job dọn token hết hạn; thêm một lookup mỗi request; phải gắn `jti` vào mọi token; bảng phình theo số lần logout |
| C. Lưu phiên refresh (bảng `sessions`, hash refresh token, xoay vòng) | Đăng xuất từng thiết bị, phát hiện dùng lại token | Nặng nhất: bảng, xoay vòng, đổi hợp đồng refresh với FE |
| D. Không làm gì / rút ngắn hạn token | Không đổi code | Không thu hồi được; hạn ngắn bắt khách đăng nhập lại liên tục |

**Chọn A** vì giải đúng vấn đề (thu hồi sớm) với cái giá nhỏ nhất; cái mất (không đăng xuất từng thiết bị) là chủ ý. Khi cần từng thiết bị thì nâng lên C bằng spec mới (cột `tv` vẫn dùng làm "đăng xuất tất cả").

### 3.2 Kiến trúc & ranh giới

```
POST /api/auth/logout ─► AuthController ─► AuthService.logout(userId) ─► UserService.revokeTokens ─► UPDATE users SET token_version = token_version + 1
mọi request JWT ───────► JwtStrategy.validate ─┐
POST /api/auth/refresh ► findUserForRefreshToken ┴► isTokenVersionCurrent(payload, user)   (hàm thuần, auth.util.ts)
```

Chỉ module `auth` và `user`: `user` là chủ bảng `users` nên việc tăng `token_version` nằm ở `UserService.revokeTokens` (luật ghi chéo module, `architecture.md` mục 5.4); `AuthModule` import `UserModule` (một chiều, không vòng). Không thêm phụ thuộc module, không vòng. `UserService.update` đổi sang ghi từng phần (xem 3.7).

### 3.3 Design pattern áp dụng

| Pattern | Dùng ở | Giải quyết vấn đề gì | Cái giá phải trả |
|---|---|---|---|
| Version/epoch counter (thu hồi hàng loạt bằng số thế hệ) | `users.token_version` + claim `tv` | Thu hồi mọi token của một user mà không lưu từng token | Không thu hồi từng token; thêm một claim vào payload |
| Hàm một điểm đổi | `isTokenVersionCurrent` | Access và refresh dùng cùng một luật so khớp, không chép hai nơi | Một file util nhỏ |
| Atomic update (không đọc-rồi-ghi) | `userRepo.increment` → `SET token_version = token_version + 1` | Hai logout đồng thời không mất lần tăng | — |

### 3.4 Kiểm tra SOLID

| Nguyên lý | Đạt? | Ghi chú |
|---|---|---|
| S | ✔ | `AuthService` thêm một use case nhỏ (`logout`), vẫn 4 dependency và < 300 dòng; luật so khớp tách ra `auth.util.ts` |
| O | ✔ | Thu hồi là thêm một claim + một so sánh, không thêm nhánh theo loại token |
| L | n.a. | Không kế thừa mới |
| I | ✔ | `isTokenVersionCurrent(payload: Pick<JwtPayload, 'tv'>, user: Pick<User, 'tokenVersion'>)` |
| D | ✔ | Không dịch vụ ngoài mới |

### 3.5 Dữ liệu

Migration `{timestamp}-AddUserTokenVersion.ts`:
- `ALTER TABLE "users" ADD COLUMN "token_version" integer NOT NULL DEFAULT 0` (hằng số mặc định: PostgreSQL không viết lại bảng).
- `ALTER TABLE "users" ADD CONSTRAINT "CK_users_token_version" CHECK ("token_version" >= 0)`.
- Không INDEX (chỉ đọc cùng dòng user theo khoá chính). Không FK/UNIQUE.
- `down`: bỏ constraint rồi bỏ cột (`IF EXISTS`).

Entity: `User.tokenVersion: number` (`name: 'token_version'`, `type: 'int'`, `default: 0`). Không trả ra API (các hàm chuẩn hoá hiện tại liệt kê field tường minh).

### 3.6 API / contract

`POST /api/auth/logout`, không body, header `Authorization: Bearer <access token>`, `@Permissions(Permission.AUTH_ME)` (mọi user mặc định đã có; không thêm mã quyền mới để khỏi phải backfill `users.permissions`), `@HttpCode(200)`. Response `200 { "success": true }` (cùng dạng `DELETE /api/addresses/:id`, `DELETE /api/wishlist/:productId`). Lỗi: 401 từ guard khi không/sai/đã bị thu hồi access token (thân không có `errorCode`, như mọi 401 của guard); 403 / 9001 nếu user bị admin gỡ quyền `AUTH_ME`. Không mã lỗi mới.

Đổi hành vi xác thực: token có `tv` khác `users.token_version` → access: 401 `Invalid access token`; refresh: 401 / 2202. Token không có `tv` coi như 0.

### 3.7 Luồng xử lý, transaction, lock

1. Ký token (`signToken`): payload thêm `tv: user.tokenVersion`.
2. `JwtStrategy.validate`: kiểm `type`, nạp user, kiểm `status`, rồi `isTokenVersionCurrent` — không thêm truy vấn.
3. `findUserForRefreshToken`: thêm cùng phép so khớp; mọi lỗi vẫn quy về 2202.
4. `AuthService.logout(userId)` gọi `UserService.revokeTokens(userId)`: một câu `UPDATE` nguyên tử, không transaction nhiều bước, không khoá dòng. Gọi lặp lại: mỗi lần tăng thêm 1, vẫn thành công (token mới đăng nhập sau đó mang `tv` hiện tại nên không bị ảnh hưởng).
5. **Chống ghi đè**: `save()` một entity đã tải sẽ đối chiếu với DB và ghi cả `token_version` cũ nếu logout xen vào giữa lúc tải và lúc lưu (khôi phục token đã thu hồi). Hai chỗ ghi sau khi tải do đó đổi sang `update()` từng phần: `AuthService.refreshGoogleProfile` và `UserService.update` (đọc lại sau khi ghi để trả response). Đường tạo mới (`INSERT`) không bị ảnh hưởng.
6. Đăng nhập/refresh đồng thời với logout: token ký với `tv` cũ (đọc trước khi tăng) sẽ bị từ chối ở lần dùng kế tiếp — an toàn (người dùng chỉ phải đăng nhập lại).

### 3.8 Lỗi & trường hợp biên

| Tình huống | Hành vi mong đợi |
|---|---|
| Logout không token / token sai / hết hạn / refresh token | 401 (guard), không đổi DB |
| Logout hai lần liên tiếp bằng cùng access token | Lần 1: 200; lần 2: 401 (token đã bị thu hồi). Dùng token mới đăng nhập sau đó thì 200 |
| Hai request logout đồng thời | Cả hai 200 hoặc một 401; `token_version` tăng đúng số lần logout đã chạy |
| Refresh bằng refresh token cũ sau logout | 401 / 2202 |
| Token phát hành trước khi có `tv` | Hợp lệ tới logout đầu tiên của user |
| Token của user khác | Không ảnh hưởng |
| User bị admin gỡ `AUTH_ME` | Không logout được phía BE (403); admin tự pass mọi quyền. Chấp nhận: user mặc định luôn có quyền này |
| `token_version` chạm 2^31−1 | Không thực tế (2 tỷ lần logout/tài khoản); không xử lý |

### 3.9 Ảnh hưởng & kiểm tra lại

`yarn impact`: migration ⇒ mức TOÀN BỘ (41 flow). Đổi trực tiếp `auth`, `user` (entity, `UserService.update`). Mọi route JWT đi qua `JwtStrategy` nên chạy lại toàn bộ unit + flow; đặc biệt `access`, `auth`, `user`. Docs: `auth.md`, `user.md`, `common.md` (bảng migration).

| Bên liên quan | Vì sao bị ảnh hưởng | Kiểm tra lại bằng |
|---|---|---|
| user (admin) | `UserService.update` đổi cách ghi | `test/flows/user/user.flow.ts` |
| Mọi module có JWT | `JwtStrategy.validate` thêm bước so `tv` | `test/flows/access/*`, toàn bộ flow (token dựng bằng `bearer()` không có `tv` = 0) |
| Route–quyền | Route mới | snapshot `test/flows/access/__snapshots__/route-table.flow.ts.snap` cập nhật có chủ đích |

## 4. Kế hoạch test

| Tầng | Case | Vị trí file |
|---|---|---|
| Unit | `isTokenVersionCurrent` (thiếu `tv` = 0, khớp, lệch) | `src/modules/auth/auth.util.spec.ts` |
| Unit | `signToken` gắn `tv`; refresh/validate từ chối `tv` lệch, nhận token không `tv` khi version 0; `logout` gọi `UserService.revokeTokens` đúng user và trả `{ success: true }` | `src/modules/auth/auth.service.spec.ts` |
| Flow (Postgres thật) | (a) logout làm access và refresh token của chính user bị từ chối; (b) user khác không bị ảnh hưởng; (c) token cũ không có `tv` hợp lệ trước logout, mất hiệu lực sau đó; (d) refresh sau logout → 401 / 2202; (e) logout không token → 401; (f) logout hai lần liên tiếp (token mới giữa hai lần) đều 200 và `token_version` tăng 2; (g) đăng nhập lại sau logout cho token mới dùng được; đồng thời hai logout; `PATCH /api/admin/users/:id` và đăng nhập lại không làm lùi `token_version` | `test/flows/auth/auth.flow.ts` |
| Ràng buộc DB | `CK_users_token_version`: gán âm bị DB từ chối | `test/flows/auth/auth.flow.ts` |
| Quyền | route mới có trong snapshot (`AUTH_ME`) | `test/flows/access/route-table.flow.ts` |
| Phá thử | bỏ so sánh `tv` ở refresh hoặc ở strategy → flow (a)/(d) đỏ; bỏ `increment` → đỏ | thủ công |

`test/support/auth.ts`: `bearer()` thêm tuỳ chọn `tv` để dựng token. `test/coverage-baseline.json`: miễn ca lỗi cho `POST /api/auth/logout` (không có input; chỉ lỗi của guard), cùng lý do như `GET /api/auth/me`.

## 5. Rủi ro & rollback

- **Rollout**: migration tự chạy khi khởi động (`yarn migration:run`, có khoá advisory). Thêm cột có DEFAULT hằng số, không khoá lâu; bản chạy cũ bỏ qua cột (INSERT dùng DEFAULT 0), nên deploy cuốn chiếu an toàn. Báo rõ trong PR.
- **Sau deploy**: không ai bị đăng xuất; token cũ vẫn dùng được tới khi chính chủ gọi logout.
- **Rollback**: redeploy bản trước (cột thừa vô hại). Lưu ý: token đã bị thu hồi bằng `tv` > 0 sẽ dùng lại được khi chạy bản cũ (bản cũ không kiểm `tv`). `yarn migration:revert` bỏ cột; không mất dữ liệu nghiệp vụ.
- FE: chưa gọi endpoint thì không có thay đổi hành vi.

## 6. Kết quả triển khai

- **File đã tạo/sửa:** `src/migrations/1797590813905-AddUserTokenVersion.ts`, `user.entity.ts` (`tokenVersion`), `auth.constant.ts` (`tv?`), `auth.util.ts` (`isTokenVersionCurrent`), `user.service.ts` (`revokeTokens`), `auth.module.ts` (import `UserModule`), `auth.service.ts` (`logout`, `tv` khi ký, kiểm khi refresh, `refreshGoogleProfile` ghi từng cột), `jwt.strategy.ts`, `auth.controller.ts` (`POST logout`), `user.service.ts` (`update` ghi từng cột).
- **Khác với thiết kế:** (1) ban đầu `AuthService` tự `increment` bảng `users` nhưng `architecture.spec.ts` chặn ghi chéo module (allowlist `CROSS_MODULE_WRITES` chỉ co), nên việc ghi chuyển sang `UserService.revokeTokens` và `AuthModule` import `UserModule`; `AuthService` có 5 dependency (đúng trần). (2) `JwtStrategy.validate` gộp kiểm `type` và `tv` vào cùng một chỗ ném `Invalid access token` để không tăng allowlist `RAW_HTTP_EXCEPTIONS` (vẫn 2 chỗ). Tăng nguyên tử bằng `Repository.increment` (sinh đúng `SET token_version = token_version + 1`, không cần SQL tay). Không dùng `update: false` ở cột để chống ghi đè vì query builder của TypeORM cũng bỏ qua cột đó, làm `increment` mất tác dụng.
- **Phát hiện kèm:** `access-matrix.flow.ts` gọi mọi route bằng token hợp lệ dùng chung nên logout làm các ca sau 401; ma trận đặt lại `token_version = 0` sau mỗi lần thăm dò route logout.
- **Docs:** `auth.md` (API, dữ liệu, token, luồng, lỗi, test, lưu ý), `user.md`, `common.md` (bảng migration, access matrix), `docs/specs/README.md`, `test/README.md`.
- **Test:** `auth.util.spec.ts` (3), `auth.service.spec.ts` (+4), `auth.flow.ts` (+10 flow cho logout), snapshot `route-table`, miễn ca lỗi nghiệp vụ trong `test/coverage-baseline.json`. Phá thử: bỏ so khớp `tv` ở strategy (5 test đỏ), ở refresh (3 đỏ), bỏ lời gọi tăng version (7 đỏ).
