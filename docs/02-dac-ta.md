# 02 · Đặc tả chức năng và kỹ thuật (bản 0.1.0)

## 1. Kiến trúc

```
Trình duyệt (React)  ──HTTP/SSE──►  Máy chủ Node (Fastify + node:sqlite)  ──fetch──►  AI online / Ollama
        ▲                                   │
        │ mở cửa sổ                          └── teacher.db, secret.key, backups/
Trình khởi chạy Windows (C#)  ── chạy node.exe kèm sẵn
```

- **Bản Windows**: bộ cài NSIS chứa `node.exe`, `main.cjs` (máy chủ đã gộp), giao diện đã build và trình khởi chạy `TeacherHoloAI.exe` (C#, .NET Framework có sẵn trong Windows). Trình khởi chạy bật máy chủ ở cổng trống (ưu tiên 48430), mở cửa sổ, có biểu tượng khay (sao lưu, mở thư mục dữ liệu, thoát). Không cần cài Node, Docker hay cơ sở dữ liệu.
- **Bản VPS**: Docker + Caddy (HTTPS tự động), xem [04](04-cai-dat-vps.md).
- Monorepo pnpm: `apps/server`, `apps/web`, `packages/shared` (`@teacher/shared`: kiểu dữ liệu, Zod, thuật toán sinh đề, đọc câu hỏi, bản dịch tiếng Anh).

### Công nghệ

| Phần | Dùng |
|---|---|
| Máy chủ | Node 22+ (`node:sqlite`), Fastify 5, Zod, esbuild gộp một file |
| Giao diện | React 19, Vite 7, Tailwind 4, TanStack Query, zustand, react-router 7, lucide-react |
| Word | `docx` (xuất), `jszip` (đọc .docx khi nhập câu hỏi và lập chỉ mục kho) |
| Excel | `exceljs` (đọc file câu hỏi, danh sách học sinh; tạo file mẫu) |
| PDF | Trang in A4 (`/print/...`) + "Lưu thành PDF" của trình duyệt — không kèm thư viện PDF |
| AI | `fetch` thẳng tới API kiểu OpenAI, Gemini, tương thích OpenAI (Claude, DeepSeek, Grok, Ollama); không dùng SDK |

## 2. Dữ liệu

| Bảng | Nội dung |
|---|---|
| `users`, `sessions`, `audit_log`, `settings` | Tài khoản, phiên, nhật ký, cài đặt (có `ai_mode`) |
| `ai_providers`, `ai_usage` | Nhà cung cấp AI (key mã hóa), lượt dùng theo việc/người/model |
| `subjects`, `books`, `units`, `lessons` | Chương trình dùng chung |
| `lesson_plans` | Giáo án và mẫu giáo án (`is_template`), dữ liệu JSON theo mẫu 4 hoạt động |
| `questions` | Câu hỏi: môn, lớp, chương, bài, mức, dạng, lựa chọn, đáp án, lời giải, điểm, nguồn, dấu vân tay chống trùng, số lần dùng |
| `exams` | Thông tin đề, ma trận, bản chụp câu hỏi đề gốc, các mã đề (thứ tự câu, thứ tự lựa chọn), hạt giống ngẫu nhiên |
| `worksheets` | Phiếu bài tập (JSON các phần) |
| `slide_decks` | Bộ slide bài giảng (JSON các slide, mẫu giao diện, giáo án gắn kèm) |
| `library_files` | File trong kho (nội dung BLOB, sha256, chữ trích để tìm) |
| `classes`, `students` | Lớp theo năm học, học sinh (`students.avatar`: '' = tự động, con vật emoji, hoặc ảnh nhỏ dạng data URL) |

Migration chỉ thêm mới (`0001_init`, `0002_teacher`, `0003_slides`, `0004_student_avatar`), không sửa migration đã phát hành.

## 3. Phân quyền

| | Giáo viên | Quản trị / chủ |
|---|---|---|
| Giáo án, câu hỏi, đề, phiếu, kho, lớp của mình | Xem, sửa, xóa | Xem, sửa, xóa của mọi người |
| Của giáo viên khác | Không thấy (API trả 404) | Có |
| Chương trình | Xem, thêm, sửa | Thêm, sửa, xóa |
| Chế độ AI, nhà cung cấp, key | Không | Có |
| Tài khoản | Đổi mật khẩu của mình | Tạo, khóa tài khoản |

## 4. Quy tắc nghiệp vụ

Mã BR được ghi trong mã nguồn và tên test (`tests/teacher.test.ts`).

### Chung, chương trình

- **BR-02** Học liệu (giáo án, câu hỏi, đề, phiếu, kho, lớp) thuộc giáo viên tạo ra; quản trị và chủ thấy tất cả; người khác truy cập nhận 404.
- **BR-03** Lần chạy đầu tạo sẵn chương trình mẫu (Toán 2–3, Tiếng Việt 3, Tiếng Anh 3) do dự án tự soạn; chỉ tạo một lần, xóa đi thì không tạo lại.
- **BR-04** Chương trình dùng chung cho mọi giáo viên.
- **BR-05** Chỉ quản trị xóa được mục chương trình, và chỉ khi chưa có học liệu nào dùng tới. Chương/bài đã có câu hỏi không đổi được sang môn hoặc lớp khác.
- **BR-06** Bài học hoặc chương gắn vào học liệu phải cùng môn, cùng lớp với học liệu đó.

### Giáo án

- **BR-10** Không cần AI: bản nháp giáo án là mẫu 4 hoạt động (Khởi động 15%, Khám phá 35%, Luyện tập 35%, Vận dụng 15% thời lượng), điền sẵn yêu cầu cần đạt của bài.
- **BR-11** Tổng thời lượng các hoạt động phải bằng thời lượng tiết dạy khi lưu.
- **BR-12** Giáo án AI trả về được chuẩn hóa: thiếu hoạt động thì bổ sung, sai tổng thời lượng thì chia lại.
- **BR-13** Lưu làm mẫu tạo bản sao riêng; sửa mẫu không ảnh hưởng giáo án gốc.
- **BR-14** Tạo giáo án từ mẫu hoặc giáo án cũ giữ cấu trúc hoạt động; chọn bài mới thì thay tên bài và yêu cầu cần đạt.
- **BR-15** Xuất Word theo bố cục giáo án (I. Yêu cầu cần đạt, II. Đồ dùng, III. Hoạt động dạng bảng GV/HS, IV. Điều chỉnh); in/PDF qua trang in A4.

### Ngân hàng câu hỏi

- **BR-20** Câu hỏi phải đủ dữ liệu: trắc nghiệm 2–6 lựa chọn không rỗng và đáp án là một chữ cái hợp lệ; đúng/sai đáp án A (Đúng) hoặc B (Sai); điền khuyết có đáp án; tự luận có thể để trống hướng dẫn chấm.
- **BR-21** Nhập từ Excel (cột theo tên tiêu đề: Môn, Lớp, Chương, Bài, Mức độ, Dạng, Câu hỏi, A–F, Đáp án, Lời giải, Điểm), Word hoặc văn bản ("Câu N (M2, 0,5đ):", lựa chọn A. B. C., đánh dấu `*` hoặc dòng "Đáp án:"; ghi dạng trong ngoặc khi cần, vd. "(M3, 1đ, TL)" cho tự luận có hướng dẫn chấm). Luôn xem trước; chỉ ghi khi xác nhận; lỗi báo theo từng câu/dòng; câu trùng (cùng nội dung, dạng, lựa chọn, đáp án, đã có trong ngân hàng của giáo viên hoặc lặp trong file) bị bỏ qua.
- **BR-22** Câu AI đề xuất được chuẩn hóa, bỏ câu thiếu dữ liệu; giáo viên chọn câu giữ lại trước khi lưu (nguồn = AI).
- **BR-23** Xóa câu hỏi không làm hỏng đề đã sinh (đề giữ bản chụp câu hỏi).

### Đề kiểm tra

- **BR-24** Mỗi dòng ma trận: phạm vi (cả môn – lớp, một chương, hoặc một bài) × mức × dạng câu × số câu × điểm mỗi câu. Câu hỏi khớp dòng khi đúng môn, lớp, mức, dạng và phạm vi.
- **BR-25** Sinh đề lấy câu ngẫu nhiên không lặp; dòng hẹp (theo bài) được chọn trước dòng rộng. Thiếu câu thì không sinh đề dở dang mà báo từng dòng thiếu bao nhiêu câu.
- **BR-26** Mã đề đánh số 101, 102…; tối đa 24 mã. Sửa ma trận, môn, lớp, số mã hay cách đảo thì đề về trạng thái nháp và phải sinh lại.
- **BR-27** Phần I (trắc nghiệm, đúng/sai) luôn đứng trước phần II (điền khuyết, tự luận). Đảo câu chỉ trong từng phần. Đảo phương án chỉ áp dụng cho trắc nghiệm nhiều lựa chọn; câu đúng/sai giữ thứ tự Đúng – Sai.
- **BR-28** Đáp án mỗi mã đề tính theo thứ tự lựa chọn đã đảo của chính mã đó. Xuất Word: đề từng mã, đáp án + thang điểm mọi mã, ma trận + bản đặc tả.
- **BR-29** Màn hình ma trận hiện tổng số câu, tổng điểm, tỉ lệ điểm theo mức, số câu sẵn có trong ngân hàng cho từng dòng.

### Phiếu bài tập

- **BR-30** Phiếu gồm các phần: điền vào chỗ trống, nối cột, khoanh đáp án đúng, tự luận có dòng kẻ.
- **BR-31** Câu điền phải có ít nhất một chỗ trống `[đáp án]`; câu khoanh có đáp án nằm trong các lựa chọn; câu nối đủ hai vế.
- **BR-32** Mức phân hóa lấy câu theo mức: Cơ bản → M1; Chuẩn → M1, M2; Nâng cao → M2, M3.
- **BR-33** Tạo phiếu từ ngân hàng không cần AI: trắc nghiệm/đúng sai → phần khoanh, điền khuyết → phần điền, tự luận → phần tự luận.
- **BR-34** In bản học sinh và bản có đáp án; cột phải của bài nối được đảo cố định theo phiếu để bản in và bản Word giống nhau.

### Slide bài giảng

- **BR-70** Bộ slide khổ 16:9 thuộc giáo viên tạo ra (như BR-02), gắn môn, lớp, bài học và tùy chọn một giáo án của chính giáo viên đó (gắn giáo án của người khác → 404). Bố cục slide: trang bìa, mở đầu hoạt động, nội dung, hai cột, câu hỏi trắc nghiệm, kết thúc. Mỗi slide có ghi chú cho giáo viên, không hiện cho học sinh.
- **BR-71** Một bộ có 1–80 slide; slide phải có nội dung; slide câu hỏi cần câu hỏi, ít nhất 2 lựa chọn không trống và đáp án là một chữ cái trong các lựa chọn.
- **BR-72** Bảy mẫu giao diện (slide mẫu): Xanh cổ điển, Tươi sáng, Thiên nhiên, Bảng xanh, Biển xanh, Kẹo ngọt, Tối giản; đổi mẫu không đổi nội dung. Cỡ chữ tự co theo lượng chữ để vừa khung (tối thiểu 14 pt).
- **BR-73** Xem trước, trình chiếu trên trình duyệt và file PowerPoint dùng chung một bố cục. Slide câu hỏi khi trình chiếu và trong file .pptx có thêm một bước hiện đáp án (tô xanh ô đúng); ghi chú vào phần Notes của PowerPoint; thông tin file không ghi tên người dùng.
- **BR-74** Dựng slide không cần AI: từ giáo án → bìa, mục tiêu (yêu cầu cần đạt), mỗi hoạt động một slide mở đầu (tên, thời lượng) và một slide nội dung (việc của học sinh trên slide, việc của giáo viên vào ghi chú), tùy chọn chèn tối đa 5 câu trắc nghiệm/đúng sai của bài sau hoạt động Luyện tập, slide kết thúc; chỉ có bài học → khung 4 hoạt động có sẵn tên bài và yêu cầu cần đạt.
- **BR-75** AI tạo slide (việc `slides`): gửi thông tin bài như BR-61, kèm nội dung giáo án đã gắn nếu có; kết quả chuẩn hóa (bố cục lạ → nội dung, câu hỏi thiếu đáp án → slide nội dung để giáo viên sửa) và là bản nháp như BR-62.

### Kho học liệu

- **BR-40** Mỗi file tối đa 20 MB.
- **BR-41** Lấy chữ từ .docx, .txt, .md, .csv để tìm theo nội dung; file khác tìm theo tên, thẻ, ghi chú. Tìm nhiều từ: mọi từ đều phải có.
- **BR-42** Cùng một file (trùng sha256) không lưu hai lần trong kho của một giáo viên. Tải về luôn dạng tệp đính kèm, không mở trong trang.

### Lớp học

- **BR-50** Một giáo viên không có hai lớp trùng tên trong cùng năm học.
- **BR-51** Mã học sinh trong lớp HS001, HS002… theo thứ tự thêm.
- **BR-52** Nhập Excel bỏ qua học sinh đã có (trùng họ tên và ngày sinh); ngày sinh nhận dd/mm/yyyy, yyyy-mm-dd hoặc ô ngày của Excel.
- **BR-53** Nhập Excel luôn xem trước, chỉ ghi khi xác nhận, lỗi dòng nào báo dòng đó.
- **BR-54** Gọi lên bảng: chọn ngẫu nhiên trong các bạn có mặt chưa được gọi; không gọi lại một bạn tới khi cả lớp đã được gọi (hết vòng thì tự sang vòng mới, hoặc giáo viên bấm Vòng mới). "Gọi lại sau" trả bạn vừa gọi về danh sách chưa gọi; "Bạn này vắng" đánh dấu vắng. Danh sách vắng chỉ dùng trong ngày.
- **BR-55** Gọi theo cặp: ưu tiên hai bạn chưa gọi; vòng chỉ còn một bạn thì ghép với một bạn có mặt khác.
- **BR-56** Chia nhóm ngẫu nhiên các bạn có mặt, khoảng N bạn mỗi nhóm; các nhóm chênh nhau không quá một bạn.
- **BR-57** Gọi lên bảng chạy hoàn toàn trên trình duyệt, không dùng AI, không gửi danh sách lớp đi đâu; lượt đã gọi và bạn vắng lưu trên máy đang dùng (chỉ mã học sinh). Tùy chọn kèm một câu hỏi ngẫu nhiên của bài trong ngân hàng (không lặp tới khi hết câu), bấm để hiện đáp án.
- **BR-58** Ảnh đại diện học sinh: mặc định mỗi bạn một con vật emoji tự động, không trùng trong lớp (hết con vật mới trùng); giáo viên chọn con vật khác hoặc tải ảnh lên (JPEG/PNG/WebP, cắt vuông và thu nhỏ 160×160 trên trình duyệt, tối đa 60 KB, chỉ nhận ảnh dạng data URL — không nhận đường dẫn ngoài hay SVG). Sửa học sinh không gửi ảnh thì giữ ảnh cũ. Ảnh chỉ lưu trong HOLO Teacher, không gửi cho AI.
- **BR-59** Các trò gọi lên bảng: vòng quay, chạy tên, hộp quà bí mật (mỗi bạn có mặt một hộp đánh số, thứ tự trộn; học sinh tự chọn hộp hoặc máy chọn; hộp đã mở hiện bạn đã gọi), đua thú (bạn được gọi về đích trước, tối đa 12 làn), bóng bay (bóng nổ dần, còn lại bạn được gọi, tối đa 15 bóng). Bạn được gọi luôn chọn trước theo BR-54; trò chơi chỉ là hiệu ứng. Đua thú, bóng bay lấy thêm bạn khác cho đủ làn/bóng, ưu tiên bạn chưa được gọi.

### AI

- **BR-60** Chế độ AI của hệ thống: *không AI* → mọi lệnh AI bị từ chối (409 `AI_OFF`), không gọi mạng; *offline* → chỉ dùng AI địa chỉ nội bộ (Ollama); *online* → chỉ dùng AI qua Internet có key; *thuê bao* → chỉ dùng Claude/Codex CLI cài trên máy, đăng nhập bằng thuê bao người dùng (không API key, không fallback API; không xác nhận được là thuê bao thì dừng), chỉ ở bản chạy trên máy và chỉ nhận yêu cầu từ chính máy đó. Chỉ quản trị đổi chế độ.
- **BR-61** Lời nhắc gửi AI chỉ gồm: tên bài, môn, lớp, yêu cầu cần đạt, nội dung trọng tâm, tài liệu giáo viên chọn trong kho (chữ trích, cắt giới hạn), yêu cầu thêm giáo viên gõ. Không bao giờ gồm dữ liệu học sinh. Giáo viên xem được toàn bộ lời nhắc trước khi gửi.
- **BR-62** Kết quả AI là JSON, được chuẩn hóa (BR-12, BR-22) rồi hiện thành bản nháp có nhãn "Bản nháp do AI tạo"; chỉ lưu khi giáo viên bấm Lưu.
- **BR-63** Mỗi lượt AI ghi nhận token, chi phí ước tính, việc (giáo án/câu hỏi/phiếu/slide), người, model.
- **BR-64** Key AI mã hóa AES-256-GCM bằng `secret.key` (hoặc `TC_SECRET`), không bao giờ trả về trình duyệt.
- **BR-65** Chữ hiện dần (SSE), có nút Dừng; lỗi AI không làm mất dữ liệu đang soạn.

## 5. Màn hình

| Đường dẫn | Màn hình |
|---|---|
| `/` | Tổng quan: lối tắt, số liệu, học liệu gần đây |
| `/lesson?lessonId=` | Từ một bài học |
| `/plans`, `/plans/:id` | Giáo án, mẫu; soạn giáo án |
| `/questions?lessonId=&ai=1` | Ngân hàng câu hỏi |
| `/exams`, `/exams/:id` | Đề kiểm tra; ma trận, sinh đề, xuất |
| `/worksheets`, `/worksheets/:id` | Phiếu bài tập |
| `/slides`, `/slides/:id`, `/slides/new?planId=&lessonId=&theme=&ai=1` | Slide bài giảng: slide mẫu, soạn slide, trình chiếu, tải PowerPoint |
| `/library` | Kho học liệu |
| `/classes`, `/classes/:id` | Lớp học, học sinh |
| `/classes/:id/call` | Gọi lên bảng: vòng quay, chạy tên, hộp quà bí mật, đua thú, bóng bay; gọi theo cặp, chia nhóm, kèm câu hỏi của bài; ảnh đại diện học sinh |
| `/catalog?unit=` | Chương trình |
| `/settings` | Chế độ AI, nhà cung cấp, người dùng, chi phí AI, giao diện, tài khoản, điều khoản |
| `/print/plan/:id`, `/print/exam/:id?code=` hoặc `?answers=1`, `/print/worksheet/:id?answers=1` | Trang in A4 |

## 6. API chính (`/api/v1`, JSON)

| Nhóm | Đường dẫn |
|---|---|
| Hệ thống | `GET /health`, `GET /setup/status`, `POST /setup`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `/users` |
| Chương trình | `GET /catalog`, `POST/PUT/DELETE /catalog/{subjects,books,units,lessons}`, `GET /lessons/:id`, `GET /lessons/:id/overview` |
| Giáo án | `GET /plans?templates=1`, `GET /plans/draft?lessonId=`, `POST/GET/PUT/DELETE /plans/:id`, `POST /plans/:id/template`, `POST /plans/:id/copy`, `GET /plans/:id/export` |
| Câu hỏi | `GET /questions?subjectId&grade&unitId&lessonId&level&type&q`, `POST /questions`, `POST /questions/bulk`, `POST /questions/delete`, `PUT/DELETE /questions/:id`, `POST /questions/import` (`format`: text/docx/xlsx, `commit`), `GET /questions-template.xlsx` |
| Đề | `GET/POST /exams`, `GET/PUT/DELETE /exams/:id`, `POST /exams/:id/generate`, `POST /exams/:id/copy`, `GET /exams/:id/export?kind=variant&code=|answers|spec` |
| Phiếu | `GET /worksheets/draft-from-bank?lessonId&level`, `GET/POST /worksheets`, `GET/PUT/DELETE /worksheets/:id`, `GET /worksheets/:id/export?answers=1` |
| Slide | `GET /slides/draft?planId&lessonId&questions=1`, `GET/POST /slides`, `GET/PUT/DELETE /slides/:id`, `GET /slides/:id/export` (.pptx) |
| Kho | `GET/POST /library`, `PUT/DELETE /library/:id`, `GET /library/:id/download` |
| Lớp | `GET/POST /classes`, `GET/PUT/DELETE /classes/:id`, `POST/PUT/DELETE /classes/:id/students[/:sid]`, `POST /classes/:id/import`, `GET /students-template.xlsx` |
| AI | `GET/PUT /ai/mode`, `POST /ai/preview`, `POST /ai/run` (SSE: `start`, `delta`, `done`, `error`), `GET /ai/usage?by=task|user|model`, `/ai/providers` |

Lỗi trả `{ code, message, details? }`; giao diện dịch thông báo sang tiếng Anh khi chọn ngôn ngữ English.

## 7. Bảo mật

- Mật khẩu băm `scrypt`; cookie phiên `tcsid` `HttpOnly`, `SameSite=Lax`, `Secure` khi HTTPS; mã CSRF cho mọi lệnh ghi; kiểm tra `Host`/`Origin`; giới hạn đăng nhập sai.
- Bản VPS: tài khoản chủ chỉ tạo được với mã khởi tạo (`TC_SETUP_TOKEN` hoặc mã sinh ngẫu nhiên in ra log).
- Chặn gọi AI tới địa chỉ nội bộ ở chế độ server, trừ khi bật `TC_ALLOW_PRIVATE_AI=1` (cần cho Ollama trên VPS).
- File trong kho luôn tải về dạng `application/octet-stream` + `attachment` để file HTML/SVG tải lên không chạy mã trong ứng dụng. Giới hạn kích thước gói tin theo từng đường dẫn nhập/tải lên.
- Nhật ký ghi đăng nhập, đổi quyền, sửa key, đổi chế độ AI, sinh đề, xóa học liệu.
- Chi tiết và cách báo lỗ hổng: [SECURITY.md](../SECURITY.md).

## 8. Sao lưu

Tự sao lưu `teacher.db` hằng ngày và khi thoát (bản Windows) vào `backups/` (`teacher-YYYYMMDD-HHMMSS-<lý do>.db`), giữ 14 bản. Chuyển máy: chép cả thư mục dữ liệu, gồm `secret.key`.

## 9. Kiểm thử

`TZ=UTC pnpm test` chạy test API thật trên cơ sở dữ liệu tạm; AI được giả lập bằng máy chủ cục bộ trong `tests/helpers.ts` (không gọi AI thật, không cần mạng). Có test cho: ma trận → nhiều mã đề, đáp án đúng sau khi đảo, nhập câu hỏi Excel/Word/văn bản, xuất Word, chế độ không AI không gọi mạng, chế độ offline/online, phân quyền, kho, lớp, bản dịch tiếng Anh đủ câu.
