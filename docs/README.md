# HOLO Teacher — Tài liệu dự án

Trợ lý AI cho giáo viên phổ thông, ưu tiên tiểu học (Toán, Tiếng Việt, Tiếng Anh). Chạy trên máy Windows qua trình duyệt (không cần cài cơ sở dữ liệu) hoặc trên VPS gắn tên miền cho cả trường. Dùng được hoàn toàn không có AI; khi cần AI thì chọn online (API key) hoặc offline (Ollama).

| Tài liệu | Nội dung |
|---|---|
| [01 · Mô tả sản phẩm](01-mo-ta-san-pham.md) | Vấn đề, người dùng, phạm vi bản 0.1.0, những gì chưa làm |
| [02 · Đặc tả](02-dac-ta.md) | Kiến trúc, dữ liệu, phân quyền, quy tắc nghiệp vụ (BR-xx), AI, xuất file, API, bảo mật |
| [03 · Kế hoạch](03-ke-hoach.md) | Lộ trình V1 → V2 → V3, lý do giữ kiến trúc HOLO thay vì Electron, rủi ro |
| [04 · Cài đặt trên VPS](04-cai-dat-vps.md) | Docker + Caddy HTTPS, cấu hình, cập nhật, sao lưu và khôi phục, Ollama |
| [Hướng dẫn trong ứng dụng](onboarding.md) | Product Tour: hành trình 10 màn theo việc của giáo viên, checklist người mới, kiểm thử e2e |
| [Ghi chú phát hành](release-notes/) | Thay đổi từng phiên bản |

## Các điểm đã chốt cho bản 0.1.0 (19/12/2026)

| Câu hỏi | Chốt |
|---|---|
| Tên sản phẩm | HOLO Teacher (tên kỹ thuật `TeacherHoloAI`, cổng 48430) |
| Giấy phép | GPL-3.0-or-later, điều khoản bổ sung theo Điều 7 như các ứng dụng HOLO khác |
| Đối tượng ưu tiên | Giáo viên tiểu học dạy Toán, Tiếng Việt, Tiếng Anh |
| Kiến trúc | Giữ kiến trúc HOLO (máy chủ Node đóng gói + trình khởi chạy C# + trình duyệt), không dùng Electron — lý do ở [03 · Kế hoạch](03-ke-hoach.md#vì-sao-không-dùng-electron) |
| Chế độ AI | Không AI (mặc định) / AI online (API key) / AI offline (Ollama); quản trị chọn cho cả hệ thống |
| Kết quả AI | Luôn là bản nháp, giáo viên duyệt rồi mới lưu; không gửi danh sách học sinh cho AI |
| Dữ liệu chương trình | Danh mục dùng chung, dữ liệu mẫu tự soạn; không chép nguyên văn sách giáo khoa |
| Phạm vi | V1 (học liệu). Lớp học chỉ ở mức tối thiểu làm nền cho V2 |
