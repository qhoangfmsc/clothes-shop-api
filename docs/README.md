# Clothes Shop API — Tài liệu BE theo module

Thư mục này là tài liệu thực tế của backend: mỗi module một file, chỉ mô tả những gì **đang có** trong code. Không chứa tài liệu cho FE, roadmap hay kế hoạch.

Quy tắc viết: `.claude/rules/module-docs.md` · Quy trình: skill `module-docs` · Template: `.claude/skills/module-docs/TEMPLATE.md`.

Cập nhật lần cuối: 2026-12-31

## Ba loại tài liệu

| Loại | Nơi | Trả lời |
|---|---|---|
| Docs module (thư mục này) | [`modules/`](modules/common.md) | Hiện giờ hệ thống làm gì (viết sau khi code) |
| Tech spec | [`specs/`](specs/README.md) | Vì sao và thiết kế thế nào (viết trước khi code, theo module) |
| Test matrix | [`../test/README.md`](../test/README.md) | Luồng nào đã có test nào (unit cạnh code, flow ở `test/flows/`) |

Quy trình làm việc: `.claude/rules/feature-workflow.md` (Đọc → Spec → Code + Test → Docs).

## Hệ thống

NestJS 11 + TypeORM 0.3 + PostgreSQL, xác thực JWT (Passport) với đăng nhập Google, Swagger tại `/api-docs`. Cửa hàng thời trang (thương hiệu DOOVAN): catalog sản phẩm, danh mục, bộ sưu tập, giỏ hàng, đặt hàng, quản trị, upload ảnh qua Supabase Storage.

Toàn bộ module được khai báo trong `src/main.module.ts`. Hai guard toàn cục (`JwtAuthGuard`, `PermissionsGuard`) áp cho mọi route; route công khai đánh dấu `@Public()`.

## Danh sách module

| Module | Thư mục | Route prefix | Loại | Mô tả ngắn |
|---|---|---|---|---|
| [common & core](modules/common.md) | `src/common`, `src/core`, `src/migrations`, `test/` | `/`, `/health`, `/api-docs` | Hạ tầng | Guard, phân trang/sort/search, error code, permission, bootstrap, migration, hạ tầng flow test |
| [auth](modules/auth.md) | `src/modules/auth` | `/api/auth` | DB (qua `users`) | Đăng nhập Google, JWT access/refresh, 2FA email cho admin, thông tin phiên |
| [audit](modules/audit.md) | `src/modules/audit` | `/api/admin/audit-logs` | DB | Nhật ký thao tác nhạy cảm (ai, gì, lúc nào, IP) |
| [mail](modules/mail.md) | `src/modules/mail` | — | Resend API | Gửi email (mã 2FA admin) |
| [user](modules/user.md) | `src/modules/user` | `/api/admin/users` | DB | Entity người dùng, quản trị role/status/permissions |
| [product](modules/product.md) | `src/modules/product` | `/api/products`, `/api/admin/products` | DB | Sản phẩm: list/detail/autocomplete, CRUD admin |
| [category](modules/category.md) | `src/modules/category` | `/api/categories`, `/api/admin/categories` | DB | Danh mục + subcategory, thứ hạng `priority` |
| [collection](modules/collection.md) | `src/modules/collection` | `/api/collections`, `/api/admin/collections` | DB | Bộ sưu tập gom sản phẩm |
| [review](modules/review.md) | `src/modules/review` | `/api/reviews`, `/api/my-reviews`, `/api/admin/reviews` | DB | Đánh giá sản phẩm: khách đã nhận hàng viết/sửa đánh giá kèm ảnh, "hữu ích", tổng hợp sao/fit, giữ điểm trung bình trên sản phẩm; admin ẩn/hiện và phản hồi |
| [wishlist](modules/wishlist.md) | `src/modules/wishlist` | `/api/wishlist` | DB | Sản phẩm yêu thích của user |
| [cart](modules/cart.md) | `src/modules/cart` | `/api/cart` | DB | Giỏ hàng của user |
| [address](modules/address.md) | `src/modules/address` | `/api/addresses` | DB | Sổ địa chỉ giao hàng |
| [order](modules/order.md) | `src/modules/order` | `/api/orders`, `/api/admin/orders` | DB | Checkout từ giỏ, lịch sử đơn, quản trị trạng thái đơn |
| [pending-count](modules/pending-count.md) | `src/modules/pending-count` | `/api/admin/pending-counts` | DB (qua các module khác) | Số việc chờ admin xử lý cho badge menu: đơn, giao dịch, hoàn tiền, trả hàng, đánh giá chờ phản hồi |
| [return](modules/return.md) | `src/modules/return` | `/api/returns`, `/api/admin/returns` | DB | Trả hàng sau khi giao: yêu cầu của khách, duyệt/nhận hàng của admin, sinh khoản hoàn tiền |
| [payment](modules/payment.md) | `src/modules/payment` | `/api/payments`, `/api/webhooks/sepay`, `/api/admin/payments` | DB + SePay webhook | Thanh toán VietQR: phiên QR, webhook SePay (HMAC), đối soát giao dịch,  |
| [refund](modules/refund.md) | `src/modules/refund` | `/api/admin/refunds` | DB | Hoàn tiền: yêu cầu hoàn từ huỷ đơn đã trả hoặc trả hàng, admin ghi mã giao dịch hoàn |
| [media](modules/media.md) | `src/modules/media` | `/api/admin/media` | DB + Supabase Storage | Upload/list/xoá ảnh thư viện; lưu và xác nhận ảnh khách đính vào đánh giá |
| [site-config](modules/site-config.md) | `src/modules/site-config` | `/api/site-config`, `/api/admin/site-config` | DB | Cấu hình theo key: banner nội dung trang, phí ship (`SHIPPING_CONFIG`), tỷ giá VND/USD (`EXCHANGE_RATE`) |
| [currency](modules/currency.md) | `src/modules/currency` | — (đổi tỷ giá qua `/api/admin/site-config`) | Config (site_configs) | Tiền gốc VND, USD suy ra theo tỷ giá: `CurrencyService`, quy ước field `...Vnd`/`...Usd` của mọi API có tiền |
| [shipping](modules/shipping.md) | `src/modules/shipping` | `/api/shipping` | Config (site_configs) + dữ liệu tĩnh | Phương thức vận chuyển và phí/ngưỡng miễn phí (admin chỉnh được), chính sách đổi trả |
| [size-guide](modules/size-guide.md) | `src/modules/size-guide` | `/api/size-guides` | Dữ liệu tĩnh | Bảng size theo danh mục |

## Quan hệ giữa các module

```
auth ──► user (users), mail, audit
user, product, refund, site-config ──► audit
mail ──► Resend API
product ──► category (categories, subcategories)
collection ──► product (collection_products)
review ──► product, user, order, media   (đọc `Order`/`OrderItem` qua EntityManager/QueryBuilder để xác định dòng hàng đã mua; ghi `products.rating_average`/`rating_count`; ảnh đánh giá qua `MediaService`)
wishlist ──► product, user
cart ──► product, user
address ──► user
order ──► cart, address, product, user   (checkout đọc Cart/CartItem/Address qua EntityManager)
order ──► shipping ──► site-config   (phí ship/ngưỡng miễn phí đọc từ dòng SHIPPING_CONFIG)
currency ──► site-config   (tỷ giá VND/USD đọc từ dòng EXCHANGE_RATE)
product, cart, wishlist, collection, shipping, order, payment ──► currency   (USD suy ra từ tiền VND; đơn chốt tỷ giá trong orders.exchange_rate)
payment ──► order   (đọc/khoá/cập nhật `orders.payment_status` qua EntityManager)
return ──► order, refund, shipping   (đọc đơn/dòng hàng qua EntityManager; `RefundService` tạo khoản hoàn; `returnPolicy.days` từ shipping)
pending-count ──► order, payment, refund, return, review   (gọi `countNeedsAction`/`countNeedsReview`/`countRequested`/`countAwaitingReply` của từng service)
refund ──► order, return, payment   (khoá đơn, `markOrderRefunded`; `markReturnRefunded`/`reopenReturnAfterRefundRejected`; chỉ đọc entity `PaymentAttempt`/`PaymentTransaction`)
order ──► payment, refund   (huỷ đơn: `cancelPendingAttempts`, `createForCancelledOrder`; kèm phiên thanh toán và khoản hoàn khi xem đơn)
media ──► Supabase Storage (độc lập, ảnh được tham chiếu bằng URL chuỗi ở product/collection/category/site-config)
```
