# Dàn Ý Slide Thuyết Trình (10–12 Slide)

1. **Slide 1 — Trang bìa:** Cloud Task Manager · Triển khai ứng dụng quản lý công việc cá nhân trên Microsoft Azure · Nhóm 03 (5 thành viên).
2. **Slide 2 — Bài toán & Mục tiêu:** Quản lý công việc cá nhân có xác thực, lọc trạng thái/quá hạn, lưu bền vững PostgreSQL 17, chạy công khai trên Internet với HTTPS.
3. **Slide 3 — Chức năng ứng dụng:** Đăng ký/đăng nhập, thêm/xem/sửa/xóa công việc, hạn chót `due_date`, lọc Chưa hoàn thành / Đã hoàn thành / Quá hạn, badge `/health`.
4. **Slide 4 — Kiến trúc tổng thể:** Chèn hình `docs/architecture.png` · giải thích lý do chọn Container Apps + PostgreSQL 17 Flexible Server + region `southeastasia`.
5. **Slide 5 — Thiết kế Database (`users` – `tasks`):** Chèn hình `docs/erd.png` · nhấn mạnh `PK/FK`, `UNIQUE`, `CHECK (btrim)`, `idx_tasks_user_done`, partial index quá hạn.
6. **Slide 6 — Luồng Request & Bảo mật:** Chèn hình `docs/request-flow.png` · phân biệt xác thực user app vs tài khoản DB `app_user` · TLS `verify-full`, không secret trong Git.
7. **Slide 7 — Dockerization & Persistence:** Multi-stage Dockerfile (non-root, `HEALTHCHECK`), Docker Compose (`db:5432` vs `localhost`), named volume `cdb-study-data`.
8. **Slide 8 — Backup/Restore, RPO & RTO:** Chèn hình `docs/rpo-rto.png` · kết quả `pg_dump -Fc` / `pg_restore`, giới hạn của volume và replica.
9. **Slide 9 — CI/CD, IaC & Tự động hóa (Điểm cộng):** GitHub Actions pipeline (test → build/push → deploy), Terraform IaC (`infra/terraform/`), script `load-test.js`.
10. **Slide 10 — Giám sát & Kết quả kiểm thử T1–T7:** Structured JSON logs, Log Analytics, `/api/metrics`, bảng kết quả T1–T7 và load test thực tế.
11. **Slide 11 — Dự toán chi phí & Kế hoạch dọn tài nguyên:** Bảng chi phí \$15.5–\$23.5/tháng (24/7) hoặc \$4–\$7 nếu bật theo tuần chấm, budget alert \$20, `cleanup-azure.ps1`.
12. **Slide 12 — Khó khăn, Bài học & Hỏi đáp:** Khác biệt `localhost` vs `db`, `Seq Scan` trên bảng nhỏ, xử lý secret an toàn; mời giảng viên kiểm thử URL & hỏi đáp.
