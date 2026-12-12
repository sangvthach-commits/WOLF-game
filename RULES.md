# Quy Tắc Phát Triển Dự Án Web (Project Rules)

Khi phát triển, chỉnh sửa hoặc mở rộng trang web trong dự án này,cho dù là những tính năng đơn giản bắt buộc phải tuân thủ và áp dụng các kỹ năng (skills) sau đây:

## 1. Kỹ năng `frontend-design`
- **Mục đích**: Đảm bảo giao diện người dùng (UI) có bản sắc riêng biệt, tránh các khuôn mẫu chung chung (không dùng màu sắc, bố cục SaaS card rập khuôn).
- **Yêu cầu**: 
  - Lựa chọn bảng màu (palette) có chủ đích phù hợp với chủ đề (ví dụ: tối tăm, đỏ máu, vàng kim cho Ma Sói).
  - Sử dụng typography có cá tính (Display font kết hợp Body font rõ ràng).
  - Xây dựng bố cục tập trung vào thành phần cốt lõi (hero element), giữ restraint (sự tiết chế) và tinh tế trong animation.

## 2. Kỹ năng `webapp-testing`
- **Mục đích**: Kiểm thử tự động giao diện và tương tác web bằng Playwright (Python).
- **Yêu cầu**:
  - Khi thêm tính năng mới hoặc chỉnh sửa luồng chính (đăng nhập, phòng chờ, chia bài, bỏ phiếu), cần viết hoặc cập nhật script kiểm thử tự động (ví dụ: `test_werewolf.py`).
  - Sử dụng công cụ quản lý server (`with_server.py`) để chạy kiểm thử headless đảm bảo không có lỗi runtime hoặc xung đột socket.

## 3. Kỹ năng `find-skills` & Tối ưu quy trình
- **Mục đích**: Khám phá và tích hợp các kỹ năng chuyên môn bổ sung khi mở rộng tính năng mới (như database, real-time nâng cao, AI, v.v.).
- **Yêu cầu**: Trước khi triển khai tính năng phức tạp, kiểm tra xem có skill chuyên dụng nào từ OCM hoặc hệ thống hỗ trợ để tối ưu chất lượng mã nguồn.
