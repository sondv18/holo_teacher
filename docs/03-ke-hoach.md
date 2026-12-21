# 03 · Kế hoạch và lộ trình

## Lộ trình

| Giai đoạn | Trọng tâm | Trạng thái |
|---|---|---|
| **V1 — Học liệu** (0.1.x) | Chương trình, giáo án, ngân hàng câu hỏi, đề nhiều mã, phiếu bài tập, kho học liệu, cấu hình AI 3 chế độ, lớp tối thiểu | **0.1.0 đã xong** |
| **V2 — Quản lý lớp** (0.2–0.4) | Điểm danh, sổ điểm, nhận xét, chấm bài, báo cáo cho phụ huynh | Kế hoạch |
| **V3 — Trợ lý đầy đủ** (0.5–1.0) | Slide, trò chơi, thời khóa biểu, hỏi đáp trên kho tài liệu, hợp tác tổ chuyên môn | Kế hoạch |

### V1 — còn lại cho các bản 0.1.x

- Thêm dữ liệu mẫu cho lớp 1, 2, 4, 5 (tự soạn, khung chủ đề, không chép sách).
- Chèn hình ảnh vào câu hỏi và phiếu (lưu trong kho, xuất được ra Word).
- Kho câu hỏi dùng chung của tổ chuyên môn (chia sẻ có chọn lọc, hiện chỉ dùng riêng từng giáo viên).
- Xuất/nhập gói học liệu (zip) để chuyển giữa máy cá nhân và máy chủ trường.
- Mẫu giáo án theo môn (Tiếng Việt: đọc, viết, nói và nghe; Tiếng Anh: presentation – practice – production).

### V2 — Quản lý lớp

- **Điểm danh** theo buổi, thống kê chuyên cần.
- **Sổ điểm**: nhập điểm theo bài kiểm tra; nối với đề đã sinh (mã đề của từng học sinh).
- **Chấm bài từ ảnh** (đưa ra khỏi phạm vi 0.1.0): chụp phiếu trả lời trắc nghiệm → nhận dạng → chấm theo đáp án từng mã đề. Cần mẫu phiếu trả lời chuẩn và xử lý ảnh chạy cục bộ.
- **AI viết nhận xét học sinh** (đưa ra khỏi phạm vi 0.1.0): theo Thông tư đánh giá học sinh tiểu học; chỉ gửi AI mã học sinh và mức đạt, không gửi họ tên; giáo viên duyệt từng nhận xét.
- Báo cáo kết quả lớp, xuất Excel; thông báo cho phụ huynh (in hoặc xuất file, chưa gửi tự động).

### V3 — Trợ lý đầy đủ

- ~~**Slide PowerPoint** từ giáo án~~: đã làm (BR-70..BR-75): dựng từ giáo án hoặc AI, 7 slide mẫu, trình chiếu trên trình duyệt, xuất .pptx. Còn lại: chèn hình ảnh từ kho học liệu vào slide, lưu bộ slide làm mẫu riêng.
- ~~**Gọi lên bảng** theo danh sách lớp~~: đã làm (BR-54..BR-59): 5 trò, ảnh đại diện học sinh.
- **Trò chơi học tập** (đưa ra khỏi phạm vi 0.1.0): ô chữ, lật thẻ, ai nhanh hơn… dựng từ ngân hàng câu hỏi, chạy trên trình duyệt máy chiếu.
- **Thời khóa biểu** (đưa ra khỏi phạm vi 0.1.0): lịch dạy cá nhân, nhắc tiết, gắn giáo án vào tiết.
- **Hỏi đáp trên kho tài liệu — RAG** (đưa ra khỏi phạm vi 0.1.0): lập chỉ mục kho học liệu, AI trả lời và soạn bài có trích nguồn từ tài liệu của chính giáo viên; ưu tiên chạy offline.
- Hợp tác tổ chuyên môn: chia sẻ, góp ý, duyệt giáo án và đề.

## Vì sao không dùng Electron

Bản đề xuất gợi ý Electron cho ứng dụng máy tính. HOLO Teacher giữ kiến trúc chung của bộ HOLO (máy chủ Node đóng gói + trình khởi chạy C# + trình duyệt) vì:

1. **Một mã nguồn cho cả máy cá nhân và máy chủ trường.** Cùng `main.cjs` chạy trong bộ cài Windows và trong Docker trên VPS; Electron chỉ giải quyết phần máy tính, bản cho cả trường vẫn phải viết riêng.
2. **Nhẹ hơn nhiều.** Bộ cài dùng trình duyệt có sẵn (Edge/Chrome) thay vì kèm một Chromium riêng (~150 MB); trình khởi chạy dùng .NET Framework có sẵn trong Windows. Máy tính ở trường thường cấu hình thấp.
3. **Nhiều máy dùng chung.** Máy chủ trong máy giáo viên có thể cho máy khác trong mạng LAN truy cập (`TC_ALLOW_LAN`), điều Electron không làm sẵn.
4. **Bảo trì chung với 33 ứng dụng HOLO khác**: cùng cách đóng gói, cập nhật, sao lưu, bảo mật, cùng điều khoản. Sửa một chỗ áp dụng được cho cả bộ.
5. **Không cần Node hay Docker trên máy người dùng**: bộ cài kèm sẵn `node.exe`, đúng yêu cầu của đề xuất.

Đánh đổi: không có menu ứng dụng gốc và không truy cập trực tiếp hệ thống file như Electron; các việc đó (mở thư mục dữ liệu, sao lưu) do biểu tượng khay của trình khởi chạy đảm nhận.

## Rủi ro

| Rủi ro | Cách giảm |
|---|---|
| AI sai kiến thức, sai đáp án | Kết quả luôn là bản nháp, màn hình duyệt bắt buộc, cảnh báo rõ trong giao diện; chế độ mặc định là không AI |
| Lộ dữ liệu học sinh qua AI | Lời nhắc không bao giờ chứa dữ liệu học sinh; có chế độ offline; giáo viên xem được lời nhắc trước khi gửi |
| Bản quyền sách giáo khoa | Dữ liệu mẫu tự soạn; giao diện nhắc giáo viên không dán nguyên văn sách |
| AI offline chậm hoặc kém trên máy yếu | Ghi rõ yêu cầu cấu hình; gợi ý mô hình nhỏ (qwen2.5:3b) cho máy ít RAM |
| Định dạng Word/Excel của giáo viên rất đa dạng | Có file mẫu, xem trước trước khi nhập, báo lỗi theo dòng/câu |
