# 0001 — API xem nhật ký cho admin

> Module: `audit` · Trạng thái: Implemented · Ngày: 2027-01-01

## 1. Bối cảnh

`audit_logs` đã được ghi (auth/0005) nhưng chỉ đọc được bằng cách mở database.

## 2. Mục tiêu / ngoài phạm vi

- Admin xem, tìm và lọc nhật ký.
- Ngoài phạm vi: sửa/xoá nhật ký (bảng chỉ thêm), xuất file, tự dọn dòng cũ, thêm loại sự kiện mới.

## 3. Thiết kế

### 3.1 Phương án

| Phương án | Nhận xét |
|---|---|
| A. Một API list theo chuẩn list của dự án | Chọn: đủ cho màn xem |
| B. Xem trực tiếp trong database | Không làm gì, nhưng chỉ người có quyền DB xem được |

### 3.2 Kiến trúc

Trong `modules/audit/`: `admin-audit-log.controller.ts` → `audit-query.service.ts` (đọc) tách khỏi `AuditService` (ghi), DTO ở `dtos/admin-audit-log-query.dto.ts`. Không phụ thuộc module khác.

### 3.3 Pattern

CQS: tách đọc khỏi ghi. Giá: thêm một class.

### 3.4 SOLID

S ✔ đọc và ghi riêng · O ✔ thêm action là thêm vào `AUDIT_ACTIONS` · L ✔ DTO kế thừa `PaginationQueryDto` · I n.a. · D n.a.

### 3.5 Dữ liệu

Không cần migration: đã có index theo `created_at`, `(actor_id, created_at)`, `action`.

### 3.6 API

`GET /api/admin/audit-logs` · `@AdminOnly()` + `@Permissions(AUDIT_ADMIN_VIEW = 19000)`

| Query | Ý nghĩa |
|---|---|
| `page`, `limit` | 1 / 25, tối đa 200 |
| `sort` | `createdAt`, mặc định `-createdAt` |
| `search` | `actorEmail`, `targetId`, `ip` |
| `action` | một giá trị trong `AUDIT_ACTIONS` |
| `userId` | người thực hiện |
| `minCreatedAt`, `maxCreatedAt` | ISO-8601 |

Trả `{ data, total, page, limit, totalPages }`; mỗi dòng: `id, actorId, actorEmail, action, targetType, targetId, metadata, ip, createdAt`.

### 3.7 Lỗi và biên

Query sai → 400; không đăng nhập → 401; không phải admin → 403 / 9001. `metadata` có thể chứa số tiền VND thô (lịch sử giá), trả nguyên như đã ghi, không quy đổi USD.

### 3.9 Ảnh hưởng

`audit` và `common/permissions` (chạy toàn bộ test, cập nhật snapshot route–quyền).

## 4. Kế hoạch test

- Flow `audit/audit-log.flow.ts`: phân trang, thứ tự mới nhất, từng filter, search, 400, 401, 403.
- `list-query.dto.spec.ts` tự quét DTO mới.

## 5. Rủi ro & rollback

Nhật ký chứa email và IP: chỉ admin xem. Rollback: bỏ route, dữ liệu không đổi.

## 6. Kết quả

Đúng thiết kế; thêm sắp phụ theo `id` để phân trang ổn định. Thêm `admin-audit-log.controller.ts`, `audit-query.service.ts`, `dtos/admin-audit-log-query.dto.ts`, quyền 19000; flow `audit/audit-log`, snapshot route–quyền; docs `audit.md`, `common.md`, `README.md`.
