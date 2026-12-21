# HOLO Teacher — ghi chú cho Claude

- Monorepo pnpm: `apps/server` (Fastify 5 + node:sqlite), `apps/web` (React 19 + Vite 7 + Tailwind 4), `packages/shared` (alias `@teacher/shared`).
- Node 26 portable trên máy dev: `export PATH="/d/ai_code/pos_local/.tools/node:$PATH"` (dạng `D:/` không chạy trong Git Bash).
- Kiểm tra trước khi commit: `pnpm typecheck && pnpm lint && TZ=UTC pnpm test && pnpm build`.
- Giao diện tiếng Việt qua `t()`; câu mới phải có bản dịch trong `packages/shared/src/i18n/en.ts` (`node scripts/i18n.mjs missing` / `merge`).
- Route hệ thống (auth, người dùng, nhà cung cấp AI) ở `apps/server/src/http/routes.ts`; route nghiệp vụ giáo viên ở `apps/server/src/http/teacher-routes.ts`, logic ở `apps/server/src/teacher/`.
- Quyền: học liệu thuộc người tạo, kiểm bằng `requireOwned`/`ownerSql` trong `app/access.ts`; không phải chủ → 404. Chương trình dùng chung, chỉ quản trị xóa.
- Thuật toán sinh đề, đảo câu/đáp án, đọc câu hỏi nằm ở `packages/shared/src/exam.ts`, `qimport.ts` (hàm thuần, có test).
- Key AI mã hóa (`core/crypto.ts`), không bao giờ trả về client. AI gọi bằng fetch thẳng (`ai/clients.ts`), không dùng SDK. Chế độ AI (off/subscription/online/offline) kiểm ở `teacher/ai.ts`. Không gửi dữ liệu học sinh cho AI.
- Chế độ thuê bao chạy Claude/Codex CLI đã cài (`ai/cli/`): env chỉ allowlist, không bao giờ đặt API key, không đọc token của CLI, không fallback API; chỉ sinh chữ (Claude `--tools ""`, Codex sandbox read-only). Test dùng CLI giả lập `tests/fixtures/fake-cli.mjs` qua `TC_CLAUDE_BIN`/`TC_CODEX_BIN`.
- Slide bài giảng: bố cục một slide tính ở `packages/shared/src/slides.ts` (`slideParts`), dùng chung cho xem trước/trình chiếu (`apps/web/src/components/SlideView.tsx`) và file PowerPoint (`apps/server/src/export/pptx.ts`, pptxgenjs); sửa bố cục ở một chỗ.
- Mã quy tắc nghiệp vụ BR-xx ở `docs/02-dac-ta.md`, ghi trong chú thích và tên test.
- Migration chỉ thêm mới trong `db/migrations.ts`, không sửa migration đã phát hành.
- Máy chủ đọc `index.html` một lần lúc khởi động: build lại web thì phải khởi động lại máy chủ.
- Test dùng máy chủ AI giả lập trong `tests/helpers.ts`; không gọi AI thật trong test.
- Dữ liệu mẫu: `node scripts/seed-demo.mjs <địa chỉ>`; mật khẩu ghi vào `.devdata/`, không in ra.
