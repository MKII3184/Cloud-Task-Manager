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

## 3. Kiểm thử triển khai Cloud LIVE (Microsoft Azure `eastasia`)

Đã triển khai **trực tiếp** lên Resource Group mới tách biệt `rg-cloud-task-manager-24110903` (`eastasia` — tuân thủ policy `sys.regionrestriction` của Azure for Students; **không đụng tới các RG/VM sẵn có**).

- **GitHub Repository:** `https://github.com/MKII3184/Cloud-Task-Manager` (tag `v1.0`)
- **GitHub Actions CI/CD (`v1.0`, run `51384611496`):** PASS (`Automated Tests` 10s, `Build & Push Docker Image` 35s -> `ghcr.io/mkii3184/cloud-task-manager:v1.0`)
- **Public HTTPS URL:** `https://ctm24110903-app.ambitiousdune-77848fb1.eastasia.azurecontainerapps.io/`
- **PostgreSQL 17 Flexible Server:** `ctm24110903-pg.postgres.database.azure.com` (`PostgreSQL 17.12`, `Standard_B1ms`, 32 GB, backup 7 ngày, TLS `verify-full`)

### Kết quả E2E T1–T7 thực tế trên Cloud

| Mã | Kết quả thực tế |
|---|---|
| T1 | `GET /` → **HTTP 200** (`UI OK`, `7002 bytes`) qua HTTPS |
| T2 | `POST /api/auth/login` (`demo@example.test`) → **HTTP 200** |
| T3 | Create (`id: 50008`) → Update (`done: true`) → Filter `done` (`count: 3`) → Delete (`200 deletedId: 50008`) |
| T4 | Rollout container mới (`az containerapp update`): `uptimeSeconds` từ `436` reset về **`17`**, `stats` vẫn giữ nguyên `{"total":5,"pending":3,"done":2,"overdue":1}` |
| T5 | `GET /health` → **HTTP 200** `{"status":"ok","db":"connected","version":"v1.0"}` (ping DB nội bộ `1–2 ms`) |
| T6 | Blank title → **HTTP 400**, invalid date `2026-02-31` → **HTTP 400**, server ổn định |
| T7 | `az containerapp logs show` trả JSON log sạch có `requestId`, `method`, `path`, `status`, `durationMs` (không lộ password/token) |

### Kết quả Lab A / Phân quyền thực tế trên Azure PostgreSQL 17.12

- Kết nối TLS nghiêm ngặt (`rejectUnauthorized: true`): **OK**
- Role `app_user`: `{"rolsuper":false,"rolcreatedb":false,"rolcreaterole":false,"rolreplication":false}`, `crud: true`, `trunc: false`
- Ràng buộc `UNIQUE` email: mã lỗi PostgreSQL **`23505`**
- Ràng buộc `CHECK btrim(title)`: mã lỗi PostgreSQL **`23514`**
- Transaction `ROLLBACK`: trong transaction `done=false`, sau `ROLLBACK` quay về **`done=true`**
- `EXPLAIN ANALYZE` trên **50.000 dòng tổng hợp** (truy vấn quá hạn, đã rollback sau đo):
  - `Index Scan using idx_tasks_user_overdue on tasks` — `4169 rows`, Planning `0.268 ms`, Execution **`2.692 ms`**

### Kiểm thử tải LIVE trên Azure HTTPS (`scripts/load-test.js`)

Lệnh: `node scripts/load-test.js https://ctm24110903-app.ambitiousdune-77848fb1.eastasia.azurecontainerapps.io/health 50 10`

| Requests | Concurrency | HTTP 200 / Lỗi | Throughput | Min | p50 | Avg | p95 | p99 / Max |
|---|---|---|---|---|---|---|---|---|
| 50 | 10 | **50 / 0 (0%)** | **68.81 req/s** | 49.28 ms | 53.84 ms | 114.25 ms | 365.04 ms | 504.45 ms |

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
