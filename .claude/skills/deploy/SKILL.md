---
name: deploy
description: Finish the current feature branch and ship it - run every CI gate locally, push, open the PR into main, wait for CI, merge, follow the Render deploy and post-deploy check. Use when the user types /deploy or says the work is done and should go live ("xong rồi", "đưa lên", "deploy giúp tôi").
---

# deploy — từ nhánh đã xong đến production (clothes-shop-api)

Luồng: `main → <loại>/<slug> → PR → main`, lệnh bắt đầu là `/branch`. Cùng hợp đồng với repo FE (`clothes-shop`). Luật: `.claude/rules/release-gate.md` (mục 5 là quy trình này), `change-impact.md`, `coding-conventions.md` mục 11.

**Quyền hạn:** gọi `/deploy` nghĩa là người dùng cho phép commit, push, mở PR và merge **khi mọi check xanh**. Không hỏi thêm ở các trường hợp còn lại; chỉ dừng hỏi ở mục "Dừng và hỏi".

## a. Chuẩn bị

- Phải đang ở nhánh chức năng, **không** phải `main` (đang ở `main` có thay đổi → dừng, chạy `/branch` trước).
- Docker chạy được cho flow test: chưa chạy thì `open -a Docker`, đợi `docker info`.
- Chỉ `git add` **từng file** thuộc việc này; không `git add -A`; loại `.env*`, token, file tạm. Commit theo `<loại>(<module>): <mệnh đề> (spec <module>/<NNNN>)`, một ý một commit, trailer `Co-Authored-By` theo hướng dẫn phiên. Không đổi hành vi mà bỏ test/docs → trailer `No-Test:` / `No-Docs:` kèm lý do. Hook `pre-commit`, `commit-msg`, `pre-push` chạy thật, không bỏ qua.

## b. Chạy đúng những gì CI chạy

Theo thứ tự, **dừng ở lỗi đầu tiên và sửa gốc rễ**. Cấm bỏ qua, cấm `--no-verify`, cấm thêm `retry`, cấm nới baseline/allowlist để qua.

```bash
CI=1 yarn verify          # tsc, lint, check:docs, unit, check:docs --strict, build, flow (Postgres thật) + ratchet độ phủ, smoke boot
yarn check:change --base origin/main
(yarn audit --groups dependencies >/dev/null 2>&1; code=$?; [ $(( code & 16 )) -eq 0 ])   # như ci.yml: bit 16 = có lỗ hổng critical
```

Không dùng `--retry` ở test cục bộ. Cũng chạy `yarn impact` để ghi phạm vi ảnh hưởng vào PR.

## c. Đồng bộ với main

`git fetch origin`. `origin/main` đi xa hơn nhánh → **merge `origin/main` vào nhánh** (không rebase nhánh đã push), rồi chạy lại các cổng bị ảnh hưởng (đụng code thì chạy lại cả mục b).

## d. Push

`git push -u origin <nhánh>`. Không bao giờ `--force`. Không bao giờ push vào `main`.

## e. Mở PR

`gh pr create --base main --head <nhánh> --title "<tiêu đề>" --body-file <file>`. Mô tả theo `.github/pull_request_template.md` và phải có: **thay đổi** (kèm spec), **cổng đã chạy và kết quả**, **rủi ro production** (cùng phạm vi ảnh hưởng, biến môi trường, migration). PR đã có cho nhánh → dùng lại (`gh pr view`). File body ghi vào **scratchpad của phiên**, không ghi vào repo, không dùng `/tmp`.

Máy chưa có `gh`: đưa link `https://github.com/<owner>/<repo>/compare/main...<nhánh>?expand=1` (lấy từ `git remote get-url origin`) kèm tiêu đề và mô tả soạn sẵn; đọc kết quả CI qua API công khai `https://api.github.com/repos/<owner>/<repo>/actions/runs?head_sha=<sha>`; tới bước merge thì nhờ người dùng bấm "Merge pull request" và đợi họ báo. Không đoán token.

## f. Chờ CI

`gh pr checks <số> --watch`.

- Đỏ → `gh run view <run-id> --log-failed`, tìm nguyên nhân, sửa, commit, push, chờ lại. **Tối đa 3 vòng**, chưa xanh thì dừng và báo nguyên nhân.
- Lỗi hạ tầng (job bị huỷ, runner lỗi) → `gh run rerun --failed` **đúng một lần**.
- Test chạy chập chờn trên CI → sửa nguyên nhân (cô lập test, chờ request đang bay, khoá đồng hồ), **không retry**. Chạy cục bộ với `CI=1` và không `--retry` để giống CI.
- Lỗi có từ trước, không thuộc thay đổi này (test phụ thuộc thời gian, audit mới) mà chặn merge → sửa gốc rễ trong cùng PR nếu nhỏ, nếu không thì dừng và báo.

## g. Merge

**Không merge khi CI chưa xanh hoàn toàn: mọi job** (`check`, `change`, `flows`, `boot`) **và** `CI gate`, không chỉ `CI gate`. Trước khi merge, kiểm "Dừng và hỏi" bên dưới; không vướng gì thì merge luôn:

```bash
gh pr merge <số> --merge --delete-branch
```

**Merge commit**, không `--squash` (lịch sử đang là "Merge pull request #N"), không `--admin`, không cách nào vượt bảo vệ nhánh.

## h. Sau merge

1. `git switch main && git pull --ff-only`; `git branch -d <nhánh>`; xoá nhánh remote nếu `--delete-branch` chưa xoá (`git push origin --delete <nhánh>`).
2. CI trên `main`: `gh run list --branch main --limit 1` (đợi xong, báo kết quả).
3. **Deploy (riêng BE):** khi `CI` xanh trên `main`, workflow `post-deploy.yml` tự gọi Deploy Hook của Render (secret `RENDER_DEPLOY_HOOK_URL`) rồi chờ bản mới; theo dõi nó: `gh run list --workflow post-deploy.yml --limit 1` rồi `gh run watch <id>` (chờ tới ~15 phút, nó đợi `/health.commit` khớp commit vừa merge).
   - Xanh → báo xong.
   - Đỏ → báo ngay; gợi ý xem log deploy trên Render và **redeploy bản trước**. **Không** tự `git revert`, không đẩy `main`.
   - Biến repo `PRODUCTION_URL` chưa đặt → workflow chỉ cảnh báo: nói rõ deploy **chưa được kiểm**. Secret `RENDER_DEPLOY_HOOK_URL` chưa đặt → **không deploy**: nói rõ.
   - Deploy lại `main` không cần PR: `gh workflow run post-deploy.yml`.

## Dừng và hỏi

Chung với FE: cổng đỏ không sửa được; xung đột khi merge `origin/main` vào nhánh; CI đỏ sau 3 vòng; việc ngoài luồng này (đẩy `main`, xoá nhánh của người khác, `--admin`, `--force`).

**Riêng BE, trước khi merge phải dừng và hỏi nếu:**
- có biến môi trường mới chưa đặt trên Render (thiếu thì app từ chối khởi động);
- có migration không đảo ngược được hoặc xoá dữ liệu;
- chạm thanh toán: nhắc kiểm tay cấu hình SePay (webhook secret, tài khoản nhận) trước khi mở bán.

Không in token, không đọc `.env*` chứa khoá thật.

## Báo cáo cuối (tiếng Việt)

Nhánh · PR (link) · cổng đã chạy và kết quả · kết quả CI (từng job) · commit đã merge · trạng thái deploy/post-deploy · việc còn lại của người dùng · việc không chạy được (thiếu `gh`, Docker, `PRODUCTION_URL`) nói thẳng. Kết thúc bằng mục **"Vì sao"** (2 đến 6 dòng: vì sao làm theo thứ tự này, vì sao merge commit, vì sao dừng ở chỗ đã dừng).
