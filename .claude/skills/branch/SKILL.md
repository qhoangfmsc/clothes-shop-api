---
name: branch
description: Start a new feature, fix or refactor on its own branch from the latest origin/main, then continue with feature-workflow. Use when the user types /branch or asks to start work on something new ("làm chức năng X", "sửa lỗi Y", "tách nhánh").
---

# branch — tách nhánh trước khi làm (clothes-shop-api)

Luồng duy nhất: `main → <loại>/<slug> → PR → main`; không có nhánh `dev`. Lệnh kết thúc là `/deploy`. Cùng hợp đồng với repo FE (`clothes-shop`). Luật: `.claude/rules/release-gate.md` mục 1 và 5, `coding-conventions.md` mục 11.

Đầu vào: mô tả việc cần làm (từ người dùng hoặc `args`), có thể kèm loại/slug.

1. **Cây làm việc phải sạch**: `git status -sb`. Còn thay đổi dở → hỏi: mang theo sang nhánh mới (`git stash` → tách nhánh → `git stash pop`; xung đột thì dừng và báo), commit trước, hay stash. Không tự bỏ thay đổi, không `git reset --hard`, `git checkout .`, `stash drop`.
2. **`git fetch origin`**.
3. **Đặt tên `<loại>/<slug>`**:
   - Loại: `feat`, `fix`, `refactor`, `docs`, `chore`, `test`, và (riêng BE, theo mẫu commit) `ci`, `perf`, `build`.
   - Slug: tiếng Anh, chữ thường, kebab-case, tối đa 40 ký tự, nêu việc làm (vd `feat/wishlist-share`, `fix/payment-late-webhook`). Mơ hồ → hỏi một câu.
   - Tên đã có ở local hoặc remote (`git branch -a`, `git ls-remote --heads origin <tên>`) → hỏi, **không ghi đè**.
4. **Tách từ `origin/main` mới nhất**: `git switch -c <tên> --no-track origin/main`. Đang đứng ở nhánh khác còn việc dở thì vẫn tách từ `origin/main` và nói rõ. **Chưa push** (push nằm ở `/deploy`).
5. **Làm việc theo `CLAUDE.md`**: gọi skill `feature-workflow` (① Đọc & hiểu; việc chạm `src/` phải có spec trước khi code; việc chỉ sửa docs/CI/`.claude` làm thẳng). Commit nhỏ, một ý một commit, tiêu đề `<loại>(<module>): <mệnh đề>`, kèm trailer `Co-Authored-By` theo hướng dẫn của phiên.

Trả lời bằng tiếng Việt: tên nhánh, tách từ commit nào của `origin/main` (`git log -1 --oneline origin/main`), và việc đầu tiên sẽ làm.
