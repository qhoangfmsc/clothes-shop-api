# 0020 — Deploy lên Render bằng Deploy Hook sau khi CI xanh

> Module: `common` · Trạng thái: Implemented · Ngày: 2026-12-18 · Cỡ: đầy đủ (đổi quy trình release)

## 1. Bối cảnh & vấn đề

Release gate (spec 0015) giả định Render tự deploy khi `main` có commit và CI xanh (Auto-Deploy "After CI Checks Pass"), còn workflow `post-deploy` (spec 0018) chỉ kiểm. Thực tế (2026-12-18): tab Events của Render trống từ 07/12, production vẫn chạy `7b00bb9` (bản 5/11), ba lần merge liên tiếp (17/11, 16/12, 18/12) không tạo deploy nào, nên `post-deploy` đỏ dù CI xanh. Trigger của Render nằm ngoài repo, không kiểm được từ CI và dễ hỏng âm thầm.

## 2. Mục tiêu & ngoài phạm vi

**Mục tiêu**
- Mỗi lần CI xanh trên `main`, deploy lên Render được kích hoạt từ chính repo, rồi `post-deploy` kiểm bản mới đã lên: `main` xanh nghĩa là code **và** deploy đều ổn.
- Không deploy khi CI đỏ.
- Có đường chạy tay để deploy lại `main` mà không cần vào Render.

**Ngoài phạm vi**
- Render Blueprint hay cấu hình service (Build Command, biến môi trường): vẫn là cài đặt ngoài repo (`release-gate.md` mục 4).
- Rollback tự động: hỏng thì redeploy bản trước trên Render (`release-gate.md` 5.8).

## 3. Thiết kế

### 3.1 Phương án đã cân nhắc

| Phương án | Ưu | Nhược |
|---|---|---|
| A. `post-deploy.yml` chạy khi workflow `CI` xong (xanh) trên `main`, gọi Deploy Hook rồi kiểm | Một workflow, một nguồn sự thật; không đua với CI; deploy chỉ khi CI xanh; chạy tay được | Cần secret `RENDER_DEPLOY_HOOK_URL`; deploy chạm commit mới nhất của `main` lúc gọi |
| B. Thêm job `deploy` vào `ci.yml` sau `gate` | Cùng file CI | Trộn CI với release; `post-deploy` vẫn chạy song song và hết 15 phút trước khi build kịp |
| C. Sửa cài đặt Auto-Deploy trên Render | Không đổi repo | Ngoài repo, không kiểm được, đã hỏng âm thầm một lần |

**Chọn A**: tách đúng việc (CI kiểm code, `post-deploy` đưa lên và kiểm), và đo thời gian chờ từ lúc gọi hook thay vì từ lúc push.

### 3.2 Kiến trúc & ranh giới

```
push main ─► CI (check, change, flows, boot, gate)
                 │ conclusion = success, event = push
                 ▼
          post-deploy.yml (workflow_run)
            1. POST Deploy Hook (secret)   ─► Render build + start:prod (migration có khoá)
            2. scripts/post-deploy-check.sh <PRODUCTION_URL> <head_sha>
```

Không đổi code ứng dụng. `workflow_dispatch` chạy cùng các bước với `github.sha` của `main`.

### 3.3 Design pattern áp dụng

Không dùng pattern. Chuỗi hai bước tuần tự trong một job; `concurrency` (`group: post-deploy`, không huỷ) xếp hàng các lần chạy để hai merge liền nhau không gọi hook chồng nhau.

### 3.4 Kiểm tra SOLID

| Nguyên lý | Đạt? | Ghi chú |
|---|---|---|
| S | ✔ | `ci.yml` kiểm code; `post-deploy.yml` đưa lên và kiểm; `post-deploy-check.sh` chỉ kiểm |
| O | n.a. | |
| L | n.a. | |
| I | n.a. | |
| D | ✔ | Render nằm sau một URL secret; đổi nhà cung cấp chỉ đổi secret và bước gọi |

### 3.5 Dữ liệu · 3.6 API

Không đổi. Secret mới: `RENDER_DEPLOY_HOOK_URL` (chứa khoá trong URL, không in ra log).

### 3.7 Luồng xử lý

1. CI trên `main` kết thúc. Chỉ khi `conclusion = success` và event là `push` thì chạy tiếp (PR và nhánh khác bị lọc bởi `branches: [main]`).
2. Checkout đúng `head_sha`. Có secret thì `POST` hook (chỉ in mã HTTP, 2xx là đạt); thiếu secret thì cảnh báo, không giả vờ đã deploy.
3. Có `PRODUCTION_URL` thì chạy `post-deploy-check.sh` chờ tối đa 15 phút cho `/health.commit` khớp `head_sha`, rồi kiểm `status`, `db`, route công khai 200, route admin 401.

### 3.8 Lỗi & trường hợp biên

| Tình huống | Hành vi |
|---|---|
| CI đỏ | `post-deploy` không chạy; không deploy |
| Hook trả không phải 2xx (sai/hết hạn URL) | Bước gọi hook đỏ ngay, nêu mã HTTP |
| Build/khởi động hỏng trên Render | `/health` không báo commit mới, kiểm đỏ sau 15 phút; xem log Render, redeploy bản trước |
| Auto-Deploy của Render còn bật | Có thể deploy hai lần cùng commit; nên tắt Auto-Deploy để hook là nguồn duy nhất (`release-gate.md` 4.2) |
| Hai merge liền nhau | `concurrency` xếp hàng; hook deploy commit mới nhất nên lần chạy của commit cũ có thể đỏ vì `/health` đã báo commit mới hơn; chạy tay lại nếu cần |
| Thiếu `PRODUCTION_URL` | Vẫn gọi hook, cảnh báo rõ là chưa kiểm sau deploy |

### 3.9 Ảnh hưởng & kiểm tra lại

Chỉ hạ tầng release (`.github/workflows/post-deploy.yml`, docs, skill `/deploy`); không đổi `src/`. `yarn impact` không có module nào bị ảnh hưởng.

## 4. Kế hoạch test

| Tầng | Case | Vị trí |
|---|---|---|
| Tĩnh | YAML hợp lệ, `check:docs --strict` | cục bộ + CI |
| Thật | Merge PR thì `CI` xong → `post-deploy` chạy, gọi hook, `/health.commit` khớp, xanh | lần chạy đầu tiên trên `main` |
| Thật | `gh workflow run post-deploy.yml` deploy lại `main` | thủ công |

Workflow Actions không chạy được cục bộ nên không có unit/flow; kiểm chứng bằng lần chạy thật sau merge (mục 6).

## 5. Rủi ro & rollback

- Lộ URL hook = ai cũng kích hoạt deploy được: giữ ở secret, tạo lại hook trên Render nếu lộ.
- Hook deploy commit mới nhất chứ không phải `head_sha` chính xác (xem 3.8).
- Rollback: `git revert` PR này (workflow trở về trigger `push` cũ); bỏ secret.

## 6. Kết quả triển khai

- **File:** `.github/workflows/post-deploy.yml` (trigger `workflow_run` sau `CI`, bước gọi hook, `concurrency`), `.claude/rules/release-gate.md` (mục 2, 4.2, 4.6, 5), `CLAUDE.md`, `.claude/skills/deploy/SKILL.md`, `docs/modules/common.md`, `docs/specs/README.md`.
- **Khác thiết kế:** không có.
- **Test:** workflow chưa chạy được trước khi merge; xác nhận bằng lần chạy `workflow_run` đầu tiên trên `main`.
