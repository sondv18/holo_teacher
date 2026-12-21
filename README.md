# HOLO Teacher

Trợ lý AI cho giáo viên phổ thông: soạn giáo án theo mẫu 4 hoạt động, quản lý ngân hàng câu hỏi, tạo đề kiểm tra theo ma trận với nhiều mã đề, làm phiếu bài tập A4, lưu kho học liệu cá nhân. Ưu tiên giáo viên tiểu học dạy Toán, Tiếng Việt, Tiếng Anh. Chạy trên máy Windows qua trình duyệt (không cần cài cơ sở dữ liệu, Node hay Docker) hoặc trên VPS gắn tên miền cho cả trường.

Giấy phép: GPL-3.0-or-later. Thuộc bộ phần mềm mã nguồn mở HOLO.

## Bốn chế độ dùng AI

| Chế độ | Dùng khi | Ghi chú |
|---|---|---|
| **Không dùng AI** (mặc định) | Trường không cho gửi dữ liệu ra ngoài, máy không có mạng | Soạn từ mẫu trống, nhập câu hỏi từ Excel/Word, tạo đề từ ngân hàng. Mọi chức năng chính vẫn chạy. |
| **AI thuê bao** (Claude, Codex) | Đã có thuê bao Claude Pro/Max hoặc ChatGPT, dùng bản cài trên máy | HOLO Teacher gọi Claude hoặc Codex cài trên máy, đăng nhập bằng thuê bao của bạn: không API key, không tính phí theo lượt, không lưu token. Nút cài và đăng nhập ở Cài đặt → AI. Chỉ trả lời bằng chữ (không công cụ, không sửa file). Chỉ dùng trên chính máy cài, không dùng ở chế độ server. |
| **AI online** | Có Internet và API key (ChatGPT, Gemini, Claude, DeepSeek, Grok…) | Key mã hóa trên máy chủ, giáo viên dùng mà không thấy key. Thông tin bài học được gửi tới nhà cung cấp AI. |
| **AI offline** | Muốn AI nhưng không gửi dữ liệu ra ngoài | Cài [Ollama](https://ollama.com) trên máy, ví dụ `ollama pull qwen2.5:7b`. Chất lượng phụ thuộc mô hình và cấu hình máy. |

Kết quả AI luôn là **bản nháp**: giáo viên đọc, sửa rồi mới lưu. HOLO Teacher không gửi danh sách học sinh cho AI.

## Tính năng bản 0.1.0

- **Chương trình**: môn → lớp → bộ sách → chương/chủ đề → bài học, kèm yêu cầu cần đạt và nội dung trọng tâm. Có sẵn dữ liệu mẫu tự soạn cho Toán 2–3, Tiếng Việt 3, Tiếng Anh 3 (không chép sách giáo khoa).
- **Từ một bài học**: chọn bài một lần, đi tiếp giáo án → slide → phiếu bài tập → câu hỏi → đề kiểm tra của chính bài đó.
- **Giáo án**: mẫu 4 hoạt động (Khởi động, Khám phá, Luyện tập, Vận dụng) chia sẵn thời lượng; AI soạn nháp; lưu làm mẫu và dùng lại cho bài khác; xuất Word và in/PDF.
- **Ngân hàng câu hỏi**: trắc nghiệm, đúng/sai, điền khuyết, tự luận; 3 mức (Nhận biết, Kết nối, Vận dụng); nhập từ Excel (có file mẫu), Word hoặc dán văn bản, có xem trước và bỏ câu trùng; AI tạo câu hỏi để giáo viên chọn câu giữ lại.
- **Đề kiểm tra**: ma trận theo bài/chương × mức × dạng câu, báo ngay số câu còn thiếu trong ngân hàng; sinh nhiều mã đề (101, 102…), đảo câu trong từng phần và đảo phương án trắc nghiệm, đáp án tự theo đúng mã; xuất Word đề từng mã, đáp án và thang điểm, ma trận + bản đặc tả; in/PDF.
- **Slide bài giảng**: dựng từ giáo án (mỗi hoạt động một slide mở đầu và một slide nội dung, việc của giáo viên vào ghi chú, chèn câu trắc nghiệm của bài) hoặc AI tạo; 7 slide mẫu (Xanh cổ điển, Tươi sáng, Bảng xanh…); slide câu hỏi có bước hiện đáp án; trình chiếu ngay trên trình duyệt hoặc tải PowerPoint (.pptx).
- **Phiếu bài tập A4**: điền vào chỗ trống, nối cột, khoanh đáp án đúng, tự luận có dòng kẻ; mức Cơ bản/Chuẩn/Nâng cao; lấy câu từ ngân hàng hoặc AI tạo; in bản học sinh và bản có đáp án.
- **Kho học liệu cá nhân**: tải lên tối đa 20 MB mỗi file, phân loại theo loại/môn/lớp/năm học/thẻ, tìm cả trong nội dung file Word/Excel/văn bản.
- **Lớp học (tối thiểu)**: lớp theo năm học, danh sách học sinh, nhập từ Excel có xem trước.
- **Gọi lên bảng**: 5 trò — vòng quay, chạy tên, hộp quà bí mật, đua thú, bóng bay — theo danh sách lớp, kèm ảnh đại diện (con vật tự động hoặc ảnh tải lên), không gọi trùng tới khi cả lớp đã lên bảng, bỏ bạn vắng hôm nay; gọi theo cặp, chia nhóm ngẫu nhiên; kèm câu hỏi của bài từ ngân hàng, bấm hiện đáp án; toàn màn hình cho máy chiếu. Chạy hoàn toàn trên trình duyệt, không gửi danh sách lớp đi đâu.
- **Tài khoản**: quản trị và giáo viên; giáo viên chỉ thấy tài liệu của mình, chương trình dùng chung.
- **Hướng dẫn trong ứng dụng**: lần đăng nhập đầu, hướng dẫn đi liền mạch qua các màn chính (giáo viên 9 màn, quản trị thêm Cài đặt AI); nút ❓ ở mọi màn, trang Hướng dẫn để xem lại hoặc tiếp tục, danh sách 6 việc cần làm tự đánh dấu theo dữ liệu. Xem [docs/onboarding.md](docs/onboarding.md).

Chưa có ở bản này (xem [kế hoạch](docs/03-ke-hoach.md)): chấm bài từ ảnh, trò chơi, nhận xét học sinh bằng AI, thời khóa biểu, hỏi đáp trên kho tài liệu (RAG).

## Chạy khi phát triển

Cần Node 26 và pnpm 10.

```bash
pnpm install
pnpm dev          # máy chủ :48430 (tsx watch) + giao diện Vite :5180
pnpm typecheck && pnpm lint && pnpm test
pnpm build        # apps/web/dist + apps/server/dist/main.cjs
```

Chạy bản đã build:

```bash
TC_WEB_DIR=apps/web/dist node apps/server/dist/main.cjs
```

Mở trình duyệt tại địa chỉ máy chủ in ra, tạo tài khoản chủ. Muốn dùng AI: **Cài đặt → AI & API key**, chọn chế độ, rồi đăng nhập Claude/Codex bằng thuê bao, nhập key hoặc bật Ollama.

Dữ liệu mẫu để thử (tài khoản giáo viên, giáo án, câu hỏi, đề, phiếu, lớp; mật khẩu ghi vào `.devdata/tai-khoan-mau.txt`):

```bash
node scripts/seed-demo.mjs http://127.0.0.1:48430
# máy chủ đã có tài khoản chủ: đặt TC_SEED_USER, TC_SEED_PASS trước khi chạy
```

## Cài trên VPS

```bash
curl -fsSL https://raw.githubusercontent.com/sondv18/holo_teacher/main/deploy/install.sh -o install.sh
sudo bash install.sh
```

Docker + Caddy (HTTPS tự động), sao lưu hằng ngày. Chi tiết: [docs/04-cai-dat-vps.md](docs/04-cai-dat-vps.md).

## Biến môi trường

| Biến | Ý nghĩa | Mặc định |
|---|---|---|
| `TC_DATA_DIR` | Thư mục dữ liệu (`teacher.db`, `secret.key`, log) | `%LOCALAPPDATA%\TeacherHoloAI\data` hoặc `~/.local/share/TeacherHoloAI/data` |
| `TC_PORT` | Cổng | 48430 (chế độ máy tự tìm cổng trống) |
| `TC_WEB_DIR` | Thư mục giao diện đã build | — |
| `TC_SECRET` | Chuỗi bí mật để mã hóa key AI (nên đặt trên VPS); nếu trống tự sinh `secret.key` | — |
| `TC_MODE` | `desktop` hoặc `server` (VPS) | desktop |
| `TC_PUBLIC_HOSTS` | Tên miền được phép (chế độ server) | — |
| `TC_SETUP_TOKEN` | Mã bắt buộc khi tạo tài khoản chủ trên VPS | sinh ngẫu nhiên, in ra log và file `setup-token.txt` |
| `TC_HOST`, `TC_ALLOW_LAN` | Địa chỉ lắng nghe (server); cho máy khác trong LAN truy cập (desktop) | 127.0.0.1 ở desktop, 0.0.0.0 ở server |
| `TC_SECURE_COOKIE`, `TC_TRUST_PROXY` | Cookie chỉ qua HTTPS; IP proxy tin cậy (sau Caddy/Nginx) | 1; loopback,uniquelocal |
| `TC_ALLOW_PRIVATE_AI` | Cho phép địa chỉ AI nội bộ (Ollama) ở chế độ server; cần cho chế độ AI offline trên VPS | 0 |
| `TC_CLAUDE_BIN`, `TC_CODEX_BIN` | Đường dẫn tới `claude.exe` / `codex.exe` nếu cài ở chỗ lạ (mặc định tự dò `%USERPROFILE%\.local\bin`, thư mục cài của Codex, npm, PATH) | — |
| `TC_BACKUP_DIR`, `TC_BACKUP_KEEP` | Thư mục sao lưu hằng ngày; số bản giữ lại | `<dữ liệu>/backups`; 14 |

## Cấu trúc

```
apps/server     Fastify 5 + node:sqlite, API /api/v1, gọi AI, nhập Excel/Word, xuất docx
apps/web        React 19 + Vite + Tailwind 4 + TanStack Query; trang in A4
packages/shared Kiểu dữ liệu, Zod, ma trận và sinh mã đề, đọc câu hỏi, bản dịch
launcher        Trình khởi chạy Windows (C#, .NET Framework có sẵn) + biểu tượng khay
installer       Bộ cài NSIS
tests           Test API bằng vitest (máy chủ AI giả lập)
docs            Mô tả, đặc tả, kế hoạch
```

Tài liệu chi tiết: [docs/README.md](docs/README.md).

## Miễn trừ trách nhiệm, điều khoản bổ sung, bảo mật

HOLO Teacher được cung cấp **nguyên trạng, không có bảo hành**. Tác giả chỉ chịu trách nhiệm về bản phát hành chính thức tại kho mã này; **bản do người khác sửa đổi, đóng gói lại hoặc tải từ nguồn khác thuộc trách nhiệm của người sửa đổi, phân phối**, kể cả lỗi bảo mật do họ gây ra.

- [MIEN-TRU-TRACH-NHIEM.md](MIEN-TRU-TRACH-NHIEM.md): miễn trừ trách nhiệm (tiếng Việt, có tóm tắt tiếng Anh).
- [DIEU-KHOAN-BO-SUNG.md](DIEU-KHOAN-BO-SUNG.md): điều khoản bổ sung theo Điều 7 GPL-3 (bản sửa đổi phải ghi rõ, không dùng tên và thương hiệu HOLO, bồi hoàn).
- [SECURITY.md](SECURITY.md): cơ chế bảo mật và cách báo lỗ hổng (báo riêng, không mở issue công khai).

The additional terms under GPLv3 section 7 in `DIEU-KHOAN-BO-SUNG.md` apply to this program and all modified versions.
