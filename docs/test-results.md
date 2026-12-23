# Kết Quả Kiểm Thử (Test Matrix T1–T7 & Database Labs)

> **Nguyên tắc trung thực:** Báo cáo phân biệt rõ **Đã chạy & kiểm chứng thực tế trên máy local** và **Đã chuẩn bị script, chờ chạy trên Docker/Azure** (vì môi trường hiện tại chưa cài Docker Engine / `psql` và chưa tạo tài nguyên Azure để tránh tốn credit).

---

## 1. Kiểm thử tự động HTTP & Logic (Node.js 24 — `npm test`)

Đã chạy thực tế `npm test` trong thư mục `backend/` (`node --test tests/api.test.js`): **2/2 pass, 0 fail (1541.9 ms)**.

| Mã | Tình huống | Kết quả mong đợi | Trạng thái | Ghi chú |
|---|---|---|---|---|
| U1 | Hash/verify password (`scrypt`) & ký/xác minh token (`HMAC-SHA256`) | Đúng mật khẩu -> `true`; sai/sửa token -> `false`/`null` | Đã kiểm thử tự động | Chạy bằng `node --test` |
| T1 | Mở trang chủ `/` | HTTP 200, hiển thị UI `Cloud Task Manager` | Đã kiểm thử local | Với fake DB; chờ test URL cloud |
| T2 | Đăng ký, chặn trùng email, đăng nhập, chặn sai mật khẩu | `201`, `409`, `200`, `401` | Đã kiểm thử local | Chờ test với PostgreSQL thật |
| T3 | Thêm, xem, sửa, lọc (`pending`/`done`/`overdue`), xóa & cô lập dữ liệu giữa 2 user | User B không xem/sửa/xóa được task của User A (`404`) | Đã kiểm thử local | Đã kiểm tra phân quyền ở tầng backend |
| T4 | Khởi động lại ứng dụng / thay container database | Dữ liệu vẫn còn nguyên | Chờ chạy Docker/Azure | Script: `scripts/lab-db-persistence.sh` |
| T5 | Gọi `GET /health` khi DB bình thường & mất kết nối | `200 ok` / `503 degraded` | Đã kiểm thử local | Đã mô phỏng cả 2 trạng thái |
| T6 | Gửi dữ liệu không hợp lệ (title rỗng/space, ngày `2026-02-31`, thiếu token) | `400` / `401`, server không dừng | Đã kiểm thử local | Đã kiểm chứng |
| T7 | Xem log request & `/api/metrics` | JSON log có `requestId`, không lộ mật khẩu/token; `/api/metrics` trả bộ đếm request & RAM | Đã kiểm thử local | Chờ chụp log Azure Log Analytics |

---

## 2. Kiểm thử cơ sở dữ liệu (`Cloud-Database.pdf` Labs A, B, C)

| Lab | Hạng mục | Lệnh / Script thực hiện | Trạng thái | Minh chứng cần bổ sung khi chạy |
|---|---|---|---|---|
| Lab A | Khởi tạo PostgreSQL 17, schema `users`–`tasks`, dữ liệu mẫu | `docker compose up -d` + `db/01-schema.sql`, `db/02-seed.sql` | Chờ Docker | Ảnh `\dt`, `\d tasks`, kết quả `SELECT` |
| Lab A | Thử ràng buộc `UNIQUE` và `CHECK (length(btrim(title)) > 0)` | `db/04-lab-exercises.sql` (mục 2) | Chờ Docker | Ảnh lỗi `23505` và `23514` |
| Lab A | Transaction `BEGIN` -> `UPDATE` -> `ROLLBACK` | `db/04-lab-exercises.sql` (mục 3) | Chờ Docker | Ảnh trước/trong/sau `ROLLBACK` |
| Lab A | `EXPLAIN ANALYZE` với `idx_tasks_user_done` & `idx_tasks_user_overdue` (50.000 dòng) | `db/04-lab-exercises.sql` (mục 4–5) | Chờ Docker | So sánh plan `Seq Scan` vs `Index Scan` |
| Lab B | Quyền tài khoản `app_user` (`NOSUPERUSER`, không phải owner) | `db/03-app-user.sql` + `\du app_user` | Chờ Docker | Ảnh kiểm tra `current_user = app_user` |
| Lab B | Dừng & xóa container `cdb-study`, gắn lại volume `cdb-study-data` | `bash scripts/lab-db-persistence.sh` | Chờ Docker | Ảnh dữ liệu trước và sau giống hệt |
| Lab C | `pg_dump -Fc` -> `createdb` -> `pg_restore` & đo thời gian | `bash scripts/lab-db-backup-restore.sh` | Chờ Docker/WSL | Thời gian restore (RTO mẫu) & đối chiếu dòng |

---

## 3. Kiểm thử triển khai Cloud (T1–T7 sau khi chạy `deploy-azure.ps1` / Terraform)

Điền kết quả thật khi nhóm chạy triển khai trước ngày chấm:

- URL công khai: `<https://ctmnhom03-app.<region>.azurecontainerapps.io>`
- Ảnh chụp T1 (trang chủ), T2 (đăng nhập), T3 (CRUD), T4 (restart revision vẫn còn task), T5 (`/health`), T6 (báo lỗi dữ liệu sai), T7 (Log Analytics + CPU/RAM metrics).
- Tuyệt đối che/cắt mật khẩu, token và connection string trong mọi ảnh chụp!

---

## 4. Kiểm thử tải cục bộ (Local Load Test — `scripts/load-test.js`)

Đã chạy thực tế trên máy Windows (Node.js v24.13.0) chống lại endpoint `GET /health` sử dụng fake in-memory DB (chỉ đo overhead của tầng Express/HTTP — **chưa bao gồm độ trễ mạng & PostgreSQL thật**):

| Thông số | Giá trị đo được |
|---|---|
| Tổng số request / Concurrency | 200 / 20 |
| Thành công / Lỗi | 200 HTTP 200 / 0 lỗi (0%) |
| Tổng thời gian | 441.4 ms |
| Throughput | 453.13 req/s |
| Latency min / avg / p50 | 8.75 ms / 36.80 ms / 25.86 ms |
| Latency p95 / p99 / max | 93.47 ms / 105.51 ms / 133.44 ms |

Khi triển khai lên Azure, chạy lại cùng lệnh để đo hiệu năng thực tế qua HTTPS và PostgreSQL Flexible Server:

```bash
node scripts/load-test.js https://<APP_FQDN>/health 200 20
```
