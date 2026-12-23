# Kịch Bản Video Demo (5–7 Phút)

| Thời lượng | Người nói | Màn hình / Thao tác | Nội dung chính |
|---|---|---|---|
| 0:00 – 0:45 | Nhóm trưởng | Slide 1 + Kiến trúc (`architecture.png`) | Giới thiệu đề tài, 5 thành viên, stack Azure Container Apps + PostgreSQL 17 (`southeastasia`). |
| 0:45 – 1:30 | Frontend | Mở URL công khai trên trình duyệt | Minh chứng **T1**: trang chủ tải bình thường qua HTTPS, nhấn nút trạng thái `/health` (**T5**). |
| 1:30 – 2:45 | Backend | Đăng ký / Đăng nhập + CRUD | Minh chứng **T2** (tạo tài khoản mới hoặc đăng nhập `demo@example.test`), **T3** (thêm task có `due_date`, sửa, lọc Chưa hoàn thành / Đã hoàn thành / Quá hạn, xóa). |
| 2:45 – 3:30 | QA | Gửi dữ liệu sai trên UI hoặc curl | Minh chứng **T6**: tạo task tên chỉ có khoảng trắng -> HTTP 400 báo lỗi rõ ràng, server không dừng. |
| 3:30 – 4:30 | Database | Terminal Docker / SQL | Minh chứng **T4**: dữ liệu vẫn còn sau khi thay container (named volume `cdb-study-data`); trình bày nhanh `app_user` ít quyền và `pg_dump`/`pg_restore`. |
| 4:30 – 5:30 | DevOps | Azure Log Analytics / `/api/metrics` | Minh chứng **T7**: xem JSON log request theo `requestId`, CPU/RAM/HTTP metrics và xác nhận không lộ mật khẩu trong log. |
| 5:30 – 6:30 | Nhóm trưởng | Azure Cost / GitHub Actions / Cleanup | Giới thiệu nhanh CI/CD, Terraform, Budget Alert \$20 và lệnh xóa toàn bộ Resource Group sau khi chấm. |
