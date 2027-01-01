# audit (`src/modules/audit`)

> Cập nhật lần cuối: 2027-01-01

## 1. Tổng quan

Nhật ký append-only cho thao tác nhạy cảm: ai, làm gì, lúc nào, IP nào. Admin đọc qua một API list.

| Mục | Giá trị |
|---|---|
| Thư mục | `src/modules/audit` |
| Route prefix | `/api/admin/audit-logs` |
| Bảng DB | `audit_logs` |
| Module phụ thuộc | không |
| Export | `AuditService` |

## 2. Mục đích & nghiệp vụ phục vụ

- Truy lại ai đăng nhập, nhập sai mã, đổi giá, hoàn tiền, khoá user hoặc đổi quyền. Admin xem, tìm và lọc qua API.

## 3. Submodule & chức năng

| Submodule | Controller | Route prefix | Truy cập | Chức năng |
|---|---|---|---|---|
| Ghi nhật ký | không có | — | — | `AuditService.record(entry, manager?)` |
| Xem nhật ký | `admin-audit-log.controller.ts` | `/api/admin/audit-logs` | Admin | `AuditQueryService.findAllAdmin` |

## 4. Chi tiết

### 4.1 API

| Method | Path | Auth | Mô tả |
|---|---|---|---|
| GET | `/api/admin/audit-logs` | `@AdminOnly` + `AUDIT_ADMIN_VIEW` | Danh sách nhật ký |

Query: `page` (1), `limit` (25, tối đa 200), `sort` (`createdAt` / `-createdAt`, mặc định `-createdAt`), `search` (`actorEmail`, `targetId`, `ip`), `action`, `userId` (người thực hiện), `minCreatedAt`, `maxCreatedAt` (ISO-8601, tính cả mốc; chỉ ghi ngày nghĩa là 00:00).

Response `{ data, total, page, limit, totalPages }`; mỗi dòng: `id`, `actorId`, `actorEmail`, `action`, `targetType`, `targetId`, `metadata`, `ip`, `createdAt`, `updatedAt`. Tiền trong `metadata` là VND nguyên như lúc ghi.

### 4.2 Dữ liệu

`audit_logs` (migration `1798701630685`): `actor_id` varchar(16) nullable, `actor_email` (chụp lại lúc ghi), `action` (CHECK theo `AUDIT_ACTIONS`), `target_type`, `target_id`, `metadata` jsonb, `ip`, `created_at`. Không FK. Index `created_at DESC`, `(actor_id, created_at)`, `action`.

### 4.3 Validation (3 tầng)

- **DTO**: `AdminAuditLogQueryDto` (`action` theo `AUDIT_ACTIONS`, ngày ISO-8601).
- **Service**: kiểu `AuditAction`.
- **DB**: `CK_audit_logs_action`.

### 4.4 Luồng xử lý & quy tắc nghiệp vụ

- `actor` mặc định là `request.user`, `ip` là `req.ip`, lấy từ `requestContext` ([common](common.md)); luồng chưa đăng nhập (đăng nhập, nhập mã) truyền `actor` vào.
- Truyền `manager` thì dòng nhật ký rollback cùng thay đổi.

| Hành động | Nơi ghi |
|---|---|
| `LOGIN_SUCCEEDED` (khách và admin), `MFA_CODE_SENT`, `MFA_CODE_FAILED`, `MFA_LOCKED` | [auth](auth.md) |
| `PRODUCT_PRICE_CHANGED` | [product](product.md) |
| `PRICING_CONFIG_CHANGED` | [site-config](site-config.md) |
| `REFUND_REQUESTED`, `REFUND_COMPLETED`, `REFUND_REJECTED` | [refund](refund.md) |
| `USER_LOCKED`, `USER_UNLOCKED`, `USER_ACCESS_CHANGED` | [user](user.md) |

### 4.5 Error code

Không có mã riêng: query sai 400, không đăng nhập 401, không phải admin 403 / 9001.

### 4.6 Phụ thuộc & cấu hình

Không có biến môi trường.

### 4.7 Test

Flow `test/flows/audit/audit-log.flow.ts` (giá, tỷ giá, user, hoàn tiền, API xem); đăng nhập và mã sai ở `test/flows/auth/two-factor.flow.ts`.

### 4.8 Lưu ý hiện trạng

- Giá trị "cũ" của giá sản phẩm và cấu hình giá được đọc trước transaction: hai admin sửa cùng lúc thì một dòng có thể ghi giá trị cũ đã lỗi thời.
- Không có chính sách xoá theo hạn; `ip` và `actor_email` là dữ liệu cá nhân.
- Thao tác admin ngoài bảng trên (đổi trạng thái đơn, xác nhận thanh toán tay, kiểm duyệt) không được ghi.
- Đăng nhập thất bại ở bước Google không được ghi.

### 4.9 Thiết kế & pattern

| Pattern / nguyên lý | Chỗ dùng | Vì sao |
|---|---|---|
| Hàm một điểm đổi | `AuditService.record` | Mọi luồng ghi cùng một dạng. Spec `docs/specs/auth/0005-admin-2fa-and-audit-log.md` |
| CQS | `AuditQueryService` / `AuditService` | Đọc tách khỏi ghi. Spec `docs/specs/audit/0001-list-audit-logs.md` |
| Ambient context | `requestContext` | Hoàn tiền tự sinh nằm sâu, không có IP trong chữ ký hàm |
