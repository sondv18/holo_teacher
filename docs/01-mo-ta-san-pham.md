# 01 · Mô tả sản phẩm

## Vấn đề

Giáo viên tiểu học dành nhiều giờ mỗi tuần cho việc giấy tờ lặp lại: soạn giáo án theo mẫu, ra đề kiểm tra có ma trận và bản đặc tả, trộn nhiều mã đề, làm phiếu bài tập cho từng mức học sinh. Tài liệu nằm rải rác trong nhiều file Word, khó tìm lại và khó dùng lại. Các công cụ AI phổ thông viết nhanh nhưng không theo mẫu giáo án, không biết ma trận đề, và buộc gửi dữ liệu ra Internet — nhiều trường không cho phép.

## Giải pháp

HOLO Teacher gom các việc đó vào một chỗ, xoay quanh **bài học** trong chương trình:

1. Chọn bài học (môn → lớp → chương → bài) một lần.
2. Soạn giáo án theo mẫu 4 hoạt động (từ mẫu trống, mẫu đã lưu hoặc AI nháp).
3. Làm phiếu bài tập của bài (từ ngân hàng câu hỏi hoặc AI nháp), in A4.
4. Thêm câu hỏi vào ngân hàng (gõ tay, nhập Excel/Word, AI đề xuất rồi chọn).
5. Lập ma trận và sinh đề kiểm tra nhiều mã đề, xuất Word đề, đáp án, bản đặc tả.

Mọi việc trên **chạy được khi không có AI và không có mạng**. AI chỉ giúp làm bản nháp nhanh hơn.

## Người dùng

| Vai trò | Làm gì |
|---|---|
| Giáo viên | Soạn và quản lý học liệu của mình, lớp của mình. Chỉ thấy dữ liệu do mình tạo. |
| Quản trị (tổ trưởng chuyên môn, cán bộ tin học) | Tạo tài khoản giáo viên, chọn chế độ AI, nhập API key, xóa mục chương trình, thấy toàn bộ dữ liệu. |
| Chủ hệ thống | Tài khoản tạo ở lần chạy đầu, quyền như quản trị. |

Một giáo viên dùng trên máy cá nhân: cài bản Windows, tự là chủ hệ thống. Cả trường: cài bản VPS, mỗi giáo viên một tài khoản.

## Phạm vi bản 0.1.0 (V1 — học liệu)

| Mô-đun | Có trong 0.1.0 |
|---|---|
| Chương trình | Môn, bộ sách, chương/chủ đề, bài học, yêu cầu cần đạt, nội dung trọng tâm; dữ liệu mẫu tự soạn Toán 2–3, Tiếng Việt 3, Tiếng Anh 3 |
| Từ một bài học | Màn hình liên thông giáo án → phiếu → câu hỏi → đề của một bài |
| Giáo án | Mẫu 4 hoạt động, chia thời lượng, AI nháp, sửa, lưu mẫu, dùng lại, xuất Word, in/PDF |
| Ngân hàng câu hỏi | 4 dạng, 3 mức, lọc, nhập Excel/Word/văn bản có xem trước và chống trùng, AI đề xuất |
| Đề kiểm tra | Ma trận, bản đặc tả, nhiều mã đề, đảo câu/đáp án, đáp án theo mã, Word, in/PDF |
| Phiếu bài tập | Điền, nối, trắc nghiệm, tự luận; 3 mức phân hóa; từ ngân hàng hoặc AI; in bản học sinh và bản đáp án |
| Kho học liệu | Tải lên, phân loại, tìm theo tên/thẻ/nội dung |
| Cấu hình AI | Không AI / online / offline; cảnh báo dữ liệu gửi đi; giáo viên duyệt kết quả |
| Lớp học | Tối thiểu: lớp, năm học, học sinh, nhập Excel |

## Chưa làm ở bản này

Chấm bài từ ảnh chụp, tạo slide PowerPoint, trò chơi học tập, AI viết nhận xét học sinh, thời khóa biểu, hỏi đáp trên kho tài liệu (RAG), điểm danh, sổ điểm, báo cáo. Xem lộ trình ở [03 · Kế hoạch](03-ke-hoach.md).

## Nguyên tắc

- **Giáo viên chịu trách nhiệm nội dung cuối cùng.** AI chỉ tạo bản nháp; mọi bản nháp phải qua màn hình duyệt trước khi lưu.
- **Không gửi dữ liệu học sinh cho AI.** Lời nhắc AI chỉ gồm thông tin bài học và nội dung giáo viên tự nhập.
- **Không chép sách giáo khoa.** Dữ liệu mẫu do dự án tự soạn; giáo viên tự nhập yêu cầu cần đạt, nội dung trọng tâm của bộ sách mình dùng.
- **Dữ liệu nằm ở máy/máy chủ của trường.** Tác giả không thu thập và không truy cập được.
