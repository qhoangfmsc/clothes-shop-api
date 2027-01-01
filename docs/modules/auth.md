# auth (`src/modules/auth`)

> Cập nhật lần cuối: 2027-01-01

## 1. Tổng quan

Module xác thực: đăng nhập bằng Google (admin thêm bước nhập mã 6 số gửi qua email), phát hành JWT access/refresh token, đăng xuất có thu hồi token phía máy chủ, phát `state` dùng một lần cho luồng đăng nhập của app (`/app-login`), cung cấp thông tin phiên hiện tại và danh sách mã permission. Không có bảng riêng — dùng bảng `users` của module user.

| Mục | Giá trị |
|---|---|
| Thư mục | `src/modules/auth` |
| Route prefix | `/api/auth` |
| Bảng DB | `admin_login_challenges`, `app_login_states`; `users` (qua `TypeOrmModule.forFeature`) |
| Module phụ thuộc | `user` (entity `User`, `UserService.revokeTokens`), `mail` (`MailService`), `audit` (`AuditService`), `@nestjs/jwt`, `@nestjs/passport`, `google-auth-library` |
| Export | `AuthService` |

## 2. Mục đích & nghiệp vụ phục vụ

- Khách đăng nhập bằng tài khoản Google; lần đầu tự tạo user (role `user`, permission mặc định).
- Cấp token để gọi các API cần JWT; làm mới access token bằng refresh token; đăng xuất thu hồi mọi token đã phát hành cho tài khoản (spec auth/0004).
- App cài trên máy xin `state` trước khi mở `/app-login`; web chỉ giao token cho `127.0.0.1` sau khi admin claim được `state` đó (spec auth/0008).
- `JwtStrategy` là nơi xác thực mọi request có JWT (do `JwtAuthGuard` toàn cục gọi) và gắn entity `User` vào `request.user`.

## 3. Submodule & chức năng

| Submodule | File | Truy cập | Chức năng |
|---|---|---|---|
| Auth API | `auth.controller.ts` | Public / JWT | Đăng nhập Google, refresh, đăng xuất, `me`, liệt kê permission |
| Auth service | `auth.service.ts` | — | Upsert user, ký token, thu hồi token (`logout`), chuẩn hoá dữ liệu user trả về |
| Token util | `auth.util.ts` | — | `isTokenVersionCurrent`: luật so khớp thế hệ token dùng chung cho access và refresh |
| Two-factor | `two-factor.service.ts`, `two-factor.util.ts`, `admin-login-challenge.entity.ts` | Public | Tạo, gửi, gửi lại, kiểm mã của admin |
| App login | `app-login.controller.ts`, `app-login.service.ts`, `app-login.util.ts`, `app-login-state.entity.ts` | Public / Admin | Phát và claim `state` dùng một lần |
| Token | `token.service.ts` | — | Ký và đọc token; `openSession` là nơi duy nhất cấp cặp token và ghi `LOGIN_SUCCEEDED` |
| Google verifier | `google-auth.service.ts` | — | Xác thực idToken / đổi auth code / gọi userinfo bằng access token |
| JWT strategy | `jwt.strategy.ts` | — | Verify JWT, nạp user từ DB, chặn user không `active` |

## 4. Chi tiết

### 4.1 API

| Method | Path | Truy cập | Mô tả |
|---|---|---|---|
| POST | `/api/auth/google` | Public | Đăng nhập Google, body `{ idToken }` |
| POST | `/api/auth/refresh` | Public | Làm mới access token, body `{ refreshToken }` |
| POST | `/api/auth/2fa/verify` | Public | Admin nhập mã, body `{ challengeId, code }` → token |
| POST | `/api/auth/2fa/resend` | Public | Gửi lại mã, body `{ challengeId }` |
| POST | `/api/auth/app-login/state` | Public | Phát `state` dùng một lần, không body |
| POST | `/api/auth/app-login/claim` | JWT, chỉ admin + `AUTH_ME` | Đánh dấu `state` đã dùng, body `{ state }` → `204` |
| POST | `/api/auth/logout` | JWT + `AUTH_ME` | Đăng xuất: thu hồi mọi access/refresh token của tài khoản (mọi thiết bị) |
| GET | `/api/auth/me` | JWT + `AUTH_ME` | Thông tin user hiện tại |
| GET | `/api/auth/permissions` | JWT + `USER_ADMIN_VIEW` | Danh sách mọi permission `{ data: [{ code, name }] }` (suy từ enum `Permission`) |

**POST `/api/auth/google`** — body `GoogleLoginDto`: `idToken` (string, not empty). Dù tên là `idToken`, giá trị có thể là ID token, authorization code hoặc access token (xem 4.4). Response:

```json
{ "accessToken": "...", "refreshToken": "...", "user": { "id", "email", "name", "image", "role", "permissions", "status", "createdAt" } }
```

Với user `role=admin`, response (201) không có token mà là `{ "mfaRequired": true, "challengeId", "email": "b***@domain", "expiresAt", "resendsLeft": 3 }`, và mã được gửi tới email của tài khoản.

**POST `/api/auth/2fa/verify`** — `challengeId` (string ≤ 16), `code` (đúng 6 chữ số). Response `200` cùng dạng đăng nhập của khách (`accessToken`, `refreshToken`, `user`). Lỗi 401: 2220, 2221, 2222.

**POST `/api/auth/2fa/resend`** — `challengeId`. Response `200 { "expiresAt", "resendsLeft" }`. Lỗi: 401 2221/2222, 429 2223/2224, 503 2301.

**POST `/api/auth/app-login/state`** — response `200 { "state": "<43 ký tự base64url>", "expiresIn": 300 }`.

**POST `/api/auth/app-login/claim`** — `state` khớp `^[A-Za-z0-9_-]{16,128}$`. `204` không body. `400` / 2230 khi state không tồn tại, hết hạn hoặc đã dùng (cùng một message); `400` khi sai định dạng; `403` / 9001 khi không phải admin (state chưa bị dùng); `401` khi không có token hoặc token admin chưa qua 2FA.

**POST `/api/auth/refresh`** — body `RefreshTokenDto`: `refreshToken` (string, not empty). Response `{ accessToken, user }` (không phát hành refresh token mới). Mọi lỗi trong quá trình verify đều trả `401 Invalid refresh token`.

**POST `/api/auth/logout`** — không body; header `Authorization: Bearer <access token>`. Response `200 { "success": true }` (không phải 201). Sau đó mọi access và refresh token đã phát hành cho tài khoản này (kể cả ở thiết bị khác) bị từ chối: gọi API bằng access token → `401 Invalid access token` (không `errorCode`), `POST /api/auth/refresh` → `401` / 2202. Gọi lại bằng chính access token vừa bị thu hồi → 401 (đăng nhập lại rồi gọi tiếp thì 200). Không có token → 401; thiếu quyền `AUTH_ME` → 403 / 9001. Không có ca lỗi nghiệp vụ riêng.

**GET `/api/auth/me`** — response `{ user }` (cùng dạng user đã chuẩn hoá). User không tồn tại → `401 User not found`.

### 4.2 Dữ liệu

`admin_login_challenges` (migration `1798701630685`): `user_id` (FK users CASCADE), `code_hash`, `expires_at`, `failed_attempts` (CHECK 0–5), `resend_count` (CHECK 0–3), `last_sent_at`, `consumed_at`, `superseded_at`; index `(user_id, created_at)`. Dòng cũ không được xoá tự động.

`app_login_states` (migration `1798802073333`): `state_hash` (SHA-256, `UQ_app_login_states_state_hash`), `expires_at`, `used_at` (null), `user_id` (null, FK users SET NULL, điền khi claim); index `expires_at`, `user_id`. Không lưu state gốc. Dòng hết hạn (kể cả đã dùng) bị xoá mỗi khi phát state mới.

Dùng bảng `users` — xem [user](user.md). Module chỉ đọc/ghi các cột `email`, `name`, `image`, `provider`, `provider_id`, `role`, `permissions`, `status`, `token_version`.

`users.token_version` (integer NOT NULL default 0, `CK_users_token_version >= 0`): số thế hệ token; `logout` tăng 1. Không trả ra API.

### 4.3 Validation (3 tầng)

- **DTO**: `idToken`, `refreshToken` là `IsString` + `IsNotEmpty`.
- **Service**: verify token Google/JWT; user không tìm thấy hoặc `status !== 'active'` → `401`.
- **DB**: `users.email` UNIQUE; CHECK `role`, `status`, `token_version >= 0` (xem module user).

### 4.4 Luồng xử lý & quy tắc nghiệp vụ

**Đăng nhập Google (`AuthService.googleLogin`)**

1. Phân loại credential:
   - `isJwt` = chuỗi tách bằng `.` thành đúng 3 phần.
   - `isAuthCode` = bắt đầu bằng `4/` **hoặc** (độ dài < 200 và không phải JWT).
   - `isAuthCode` → `exchangeAuthCode`; ngược lại `isJwt` → `verifyIdToken`; còn lại → `verifyAccessToken` (access token).
2. `GoogleAuthService`:
   - `verifyIdToken`: `OAuth2Client.verifyIdToken` với `audience = GOOGLE_CLIENT_ID`; yêu cầu payload có `email`.
   - `exchangeAuthCode`: `getToken({ code, redirect_uri: 'postmessage' })` (luồng popup của `@react-oauth/google`); có `id_token` thì verify, không thì dùng `access_token` gọi userinfo; không có token nào → 401.
   - `verifyAccessToken`: `OAuth2Client.getTokenInfo` rồi yêu cầu `aud === GOOGLE_CLIENT_ID` (thiếu `GOOGLE_CLIENT_ID` thì từ chối mọi token); đúng thì gọi `fetchUserInfo`. Sai audience → 2210 `Google access token was not issued for this app`, lỗi gọi tokeninfo → 2212 (spec auth/0003).
   - `fetchUserInfo`: `GET https://www.googleapis.com/oauth2/v3/userinfo` với Bearer access token; yêu cầu có `email`.
   - Mọi lỗi được đổi thành `AppException` HTTP 401 (mã 2210–2212, xem 4.5).
3. Upsert user theo `email` (user `disabled` → `AUTH_USER_DISABLED 2203` bị chặn ở đây, trước khi cập nhật hồ sơ; hai lần đăng nhập lần đầu đồng thời: bên thua `UQ_users_email` đọc lại user của bên thắng và đi tiếp nhánh cập nhật):
   - Chưa có → tạo với `provider='google'`, `providerId=sub`, `role='user'`, `permissions=DEFAULT_USER_PERMISSIONS`, `status='active'`.
   - Đã có → cập nhật `name`, `image` (giữ giá trị cũ nếu Google trả rỗng), `provider='google'`, `providerId`. Không đổi `role`, `permissions`, `status`.
4. Ký `accessToken` và `refreshToken`.

**2FA của admin (`TwoFactorService`, spec auth/0005)**

Thư gửi mã do `loginCodeMail` (`two-factor-mail.util.ts`, spec auth/0006, 0007) dựng: HTML theo nhận diện DOOVAN kèm bản chữ, tiêu đề không chứa mã.

1. Đăng nhập Google của admin: trong một transaction khoá dòng `users`, từ chối nếu đã có 5 challenge trong 1 giờ (2225), đánh `superseded_at` cho challenge còn mở, lưu challenge mới. Gửi mail sau commit; gửi lỗi thì huỷ challenge và trả 503 / 2301 (không cấp token).
2. Mã: `crypto.randomInt` 6 chữ số, sống 5 phút, DB chỉ giữ `HMAC-SHA256(challengeId:code, JWT_SECRET)`, so bằng `timingSafeEqual`.
3. Verify: khoá dòng challenge; user phải còn `active` và còn là admin; sai thì tăng `failed_attempts` (commit rồi mới ném lỗi), lần thứ 5 khoá; đúng thì đặt `consumed_at` (dùng một lần) và mở phiên.
4. Gửi lại: mã mới và hạn mới, tối đa 3 lần, cách nhau ≥ 60 giây, trong 15 phút từ lúc đăng nhập; không đặt lại số lần sai.

Token của admin mang claim `mfa: true`. `JwtStrategy` (401 không `errorCode`) và `refresh` (2202) từ chối token của admin thiếu claim này, kể cả token cấp trước khi có 2FA hoặc trước khi user được nâng lên admin.

**State cho `/app-login` (`AppLoginService`, spec auth/0008)**: phát thì xoá dòng đã hết hạn, sinh 32 byte ngẫu nhiên, lưu hash với hạn 300 giây. Claim là một câu `UPDATE … SET used_at, user_id WHERE state_hash = ? AND used_at IS NULL AND expires_at > now()`; 0 dòng → 2230. Hai claim đồng thời chỉ một bên thắng. Guard chặn non-admin trước khi chạm DB.

**Token**

| Token | Secret | Hết hạn | Payload |
|---|---|---|---|
| access | `JWT_SECRET` | `JWT_EXPIRES_IN` (mặc định `1d`) | `{ sub: userId, email, role, type: 'access', tv }` |
| refresh | `JWT_SECRET` | `JWT_REFRESH_EXPIRES_IN` (mặc định `30d`) | `{ sub: userId, email, role, type: 'refresh', tv }` |

Claim `type` (định nghĩa ở `auth.constant.ts`: `JwtTokenType`, `JwtPayload`) phân biệt hai loại token. Token cũ không có claim `type` bị từ chối ở cả hai nơi dùng token.

Claim `tv` = `users.token_version` lúc ký. Token chỉ hợp lệ khi `(payload.tv ?? 0) === user.tokenVersion` (`isTokenVersionCurrent`): token phát hành trước khi có `tv` coi như 0 nên vẫn dùng được cho tới lần đăng xuất đầu tiên của tài khoản; đăng nhập lại sau logout cấp token mang `tv` mới.

**Xác thực mỗi request (`JwtStrategy.validate`)**: lấy Bearer token, verify (không bỏ qua hết hạn), yêu cầu `payload.type === 'access'` (refresh token hoặc token không có `type` → `401 Invalid access token`), tìm user theo `payload.sub`; không có hoặc `status !== 'active'` → `401 User not found or disabled`; `tv` lệch `token_version` → `401 Invalid access token` (cùng chỗ ném với kiểm `type`); còn lại trả entity `User` (có `role`, `permissions`) làm `request.user`.

**Refresh (`refreshToken`)**: verify bằng `JWT_SECRET`, yêu cầu `payload.type === 'refresh'` (access token hoặc token không có `type` bị từ chối), tìm user theo `sub`, yêu cầu `status === 'active'` và `tv` còn hiện hành, ký access token mới.

**Đăng xuất (`AuthService.logout`)**: gọi `UserService.revokeTokens` (module user là chủ bảng `users`), một câu `UPDATE users SET token_version = token_version + 1 WHERE id = …` nguyên tử (`Repository.increment`), không đọc rồi ghi, không transaction nhiều bước; nhiều lần gọi đồng thời không mất lần tăng. Đăng xuất là **mọi thiết bị** của tài khoản, không có đăng xuất từng thiết bị. Để lần tăng không bị ghi đè, các chỗ ghi `users` sau khi tải entity (`refreshGoogleProfile` khi đăng nhập lại, `UserService.update`) ghi từng cột bằng `update()` thay vì `save()` cả entity.

Giới hạn tần suất: `POST /api/auth/google`, `POST /api/auth/refresh` và `POST /api/auth/app-login/state` bị giới hạn chặt (`RATE_LIMIT_AUTH_PER_MINUTE`, mặc định 10/phút/IP); vượt → 429 / 9201 (xem [common](common.md) 4.3).

### 4.5 Error code

Lỗi nghiệp vụ dùng `throwAppError` (HTTP 401, enum `EAuthErrorCode`, tiền tố 22xx):

| Code | Tên | Message | Khi nào |
|---|---|---|---|
| 2201 | `AUTH_USER_NOT_FOUND` | `User not found` | `GET /me` với user không còn tồn tại |
| 2203 | `AUTH_USER_DISABLED` | `User account is disabled` | Đăng nhập Google của user `status = 'disabled'` — HTTP **403**, không phát hành token, không cập nhật hồ sơ (spec auth/0002) |
| 2202 | `AUTH_REFRESH_TOKEN_INVALID` | `Invalid refresh token` | Refresh thất bại vì bất kỳ lý do nào: token hỏng/hết hạn/sai secret, không phải refresh token, user không tồn tại hoặc bị khoá, token đã bị thu hồi bởi đăng xuất (`tv` lệch), lỗi DB khi tra user |
| 2210 | `AUTH_GOOGLE_TOKEN_INVALID` | `Invalid Google token` · `Invalid Google token: missing email` · `Google user info missing email` · `Google access token was not issued for this app` | ID token sai hoặc thiếu email; userinfo thiếu email; access token cấp cho client khác |
| 2211 | `AUTH_GOOGLE_EXCHANGE_FAILED` | `Failed to exchange authorization code` · `No token received from Google` | Đổi auth code thất bại hoặc không trả token nào |
| 2212 | `AUTH_GOOGLE_VERIFY_FAILED` | `Failed to fetch Google user info` · `Failed to verify Google access token` | Access token Google không hợp lệ (tokeninfo hoặc userinfo thất bại) |

| Code | Tên | HTTP | Khi nào |
|---|---|---|---|
| 2220 | `AUTH_MFA_CODE_INVALID` | 401 | Sai mã |
| 2221 | `AUTH_MFA_CHALLENGE_INVALID` | 401 | Challenge không tồn tại, hết hạn, đã dùng, bị thay, hoặc user không còn là admin hoạt động |
| 2222 | `AUTH_MFA_LOCKED` | 401 | Đã sai 5 lần |
| 2223 | `AUTH_MFA_RESEND_LIMIT` | 429 | Hết 3 lần gửi lại |
| 2224 | `AUTH_MFA_RESEND_TOO_SOON` | 429 | Gửi lại trước 60 giây |
| 2225 | `AUTH_MFA_TOO_MANY_REQUESTS` | 429 | Quá 5 lần đăng nhập admin trong 1 giờ |
| 2230 | `AUTH_APP_LOGIN_STATE_INVALID` | 400 | Claim state không tồn tại, hết hạn hoặc đã dùng |

`JwtStrategy.validate` (xác thực mỗi request) cố ý vẫn ném `UnauthorizedException` thô (HTTP 401, **không có** `errorCode`): `Invalid access token` khi gọi API bằng refresh token, token không có `type: 'access'`, hoặc access token đã bị thu hồi bởi đăng xuất (`tv` lệch); `User not found or disabled` khi user không tồn tại/bị khoá. Nhờ đó 401 của guard phân biệt được với 401 nghiệp vụ (có `errorCode`).

Lỗi permission (9001/9002) do `PermissionsGuard` phát sinh — xem [common](common.md).

### 4.6 Phụ thuộc & cấu hình

- Biến môi trường: `JWT_SECRET` (mặc định dev `DEFAULT_JWT_SECRET` = `dev-secret-change-me` ở `auth.constant.ts`, dùng chung cho `JwtModule`, `JwtStrategy`, `AuthService`), `JWT_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.
- `PassportModule` mặc định strategy `jwt`; `JwtModule.registerAsync` đọc secret/expiresIn từ `ConfigService`.
- Gọi ra ngoài: Google OAuth2 (verify/đổi code/tokeninfo) và `googleapis.com/oauth2/v3/userinfo`.

### 4.7 Test

`two-factor` được phủ bởi flow `test/flows/auth/two-factor.flow.ts` (một lần dùng, hết hạn, khoá sau 5 lần kể cả đồng thời, gửi lại, trần 5 lần/giờ, gửi mail lỗi, CHECK); `auth.service.spec.ts` phủ thêm nhánh admin và yêu cầu claim `mfa`.

`app-login.util.spec.ts` (dạng state, hash) và flow `test/flows/auth/app-login.flow.ts` (một lần dùng, hết hạn, chưa phát, sai định dạng, non-admin, claim đồng thời, dọn dòng hết hạn, UNIQUE); giới hạn phát state ở `test/flows/rate-limit/rate-limit.flow.ts`.

`auth.service.spec.ts`:
- `AuthService tokens`: access/refresh có claim `type` khác nhau; refresh token đổi được access token mới; access token và token cũ không có `type` bị từ chối khi refresh; user bị `disabled` bị từ chối.
- `JwtStrategy.validate`: nhận access token; từ chối refresh token và payload không có `type`.
- `AuthService tokens` (tiếp): mọi nguyên nhân refresh thất bại đều trả 401 / 2202 `Invalid refresh token` (access token, token cũ không có `type`, user bị khoá, user không tồn tại, chuỗi rác); `getMe` với user không còn tồn tại → 401 / 2201.
- `auth.service.spec.ts` (tiếp, thu hồi): token mang `tv` của user; refresh và `JwtStrategy.validate` từ chối khi version đã tăng; token cũ không có `tv` còn dùng được khi version 0 và mất hiệu lực sau logout; `logout` gọi `UserService.revokeTokens` đúng user và lặp lại vẫn `{ success: true }`. `auth.util.spec.ts`: `isTokenVersionCurrent` (khớp, lệch, thiếu `tv` = 0).
- `google-auth.service.spec.ts` (Google giả bằng mock `OAuth2Client` và `fetch`): `verifyIdToken` (hợp lệ, thiếu email, lỗi thư viện → 2210), `exchangeAuthCode` (không có token, lỗi thư viện → 2211; lỗi của `id_token` giữ nguyên mã 2210, không bị bọc lại), `verifyAccessToken` (đúng audience thì đọc userinfo; sai audience hoặc thiếu `GOOGLE_CLIENT_ID` → 2210 và không gọi userinfo; tokeninfo lỗi → 2212), `fetchUserInfo` (hợp lệ, phản hồi không OK và lỗi mạng → 2212, thiếu email → 2210); mọi lỗi HTTP 401.

- Flow test trên Postgres thật: `test/flows/auth/auth.flow.ts` (batch 20; Google giả ở biên bằng `jest.spyOn(OAuth2Client.prototype, 'verifyIdToken' | 'getToken')` và `jest.spyOn(globalThis, 'fetch')`) — đăng nhập (tạo user lần đầu với role/permission/status mặc định và token đúng hạn 1 ngày/30 ngày, đăng nhập lại cập nhật tên/ảnh/providerId nhưng giữ role/permission/status, tên/ảnh rỗng từ Google không ghi đè, phân loại ID token / mã đổi token / access token, 2210/2211/2212 và không tạo user, validation); refresh (access token mới, không có refresh token mới, 2202 cho mọi nguyên nhân, dừng khi user bị khoá); `logout` (thu hồi access và refresh token kể cả token cũ không có `tv`, user khác không bị ảnh hưởng, đăng nhập lại cấp token `tv` mới dùng được và token cũ vẫn chết, lặp lại thành công và version tăng đúng, gọi lại bằng token đã thu hồi → 401, ba logout đồng thời không mất lần tăng, 401 không/refresh/`tv` cũ/rác, 403 / 9001 khi mất `AUTH_ME`, admin dùng được, đăng nhập lại và admin sửa user không làm lùi version, `CK_users_token_version`); `me` (hồ sơ, theo dõi đổi permission ngay, 401 không `errorCode` cho refresh token/user bị khoá/đã xoá, 403 / 9001); `permissions` (admin thấy toàn bộ, khách 403 / 9001).

### 4.8 Lưu ý hiện trạng

- `POST /api/auth/app-login/state` là public: `state` chứng minh do BE phát, không chứng minh request đến từ app thật (ai cũng xin được một `state` còn hạn).
- Admin phải đăng nhập và nhập mã 2FA trong 300 giây kể từ khi phát `state`.
- `POST /api/auth/app-login/claim` là route `@AdminOnly` duy nhất ngoài `/api/admin` (ngoại lệ khai báo ở `test/flows/access/route-table.flow.ts`).
- Route `/api/auth/permissions` yêu cầu `USER_ADMIN_VIEW`, không gắn `@AdminOnly` vì không thuộc `/api/admin`.
- `JWT_SECRET` cũng là khoá HMAC của mã 2FA: đổi secret làm mọi mã đang chờ mất hiệu lực.
- Access và refresh token dùng chung `JWT_SECRET`, phân biệt bằng claim `type`; refresh không xoay vòng (response chỉ có `accessToken` mới, không phát refresh token mới).
- Token phát hành trước khi có claim `type` bị từ chối, người dùng phải đăng nhập lại.
- Access token gửi từ client được kiểm audience (phải cấp cho `GOOGLE_CLIENT_ID` của BE); FE phải dùng cùng client ID. Auth code không cần kiểm vì token do BE tự đổi.
- Cách phân loại credential coi chuỗi không phải JWT và ngắn hơn 200 ký tự là auth code, kể cả khi đó là access token.
- Quyền của user được đọc từ cột `users.permissions` ở mỗi request, không nằm trong token.
- Thu hồi token là theo tài khoản (mọi thiết bị) bằng `users.token_version`; không có danh sách phiên hay danh sách đen từng token. Admin khoá user hoặc đổi quyền không tự tăng `token_version` (khoá đã chặn bằng `status`, quyền đọc từ DB mỗi request).
- User bị admin gỡ quyền `AUTH_ME` không gọi được `logout` (403 / 9001); user mặc định luôn có quyền này.
- Chạy bản BE cũ sau khi đã có token bị thu hồi (`tv` > 0) thì token đó dùng lại được, vì bản cũ không kiểm `tv`.
- `permission` danh sách trả bởi `/api/auth/permissions` gồm toàn bộ enum `Permission`, không lọc theo user.

### 4.9 Thiết kế & pattern

- State `/app-login`: compare-and-set bằng một câu `UPDATE` có điều kiện, không khoá dòng (spec auth/0008).
