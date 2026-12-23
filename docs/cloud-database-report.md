# Báo Cáo Chuyên Đề Cloud Database (PostgreSQL 17)

Tài liệu này tổng hợp đầy đủ các mục yêu cầu tại **§14.1 (Câu hỏi tự kiểm tra)** và **§14.3 (Bài tập vận dụng vào project)** của tài liệu `Cloud-Database.pdf`.

---

## 1. Sơ đồ dữ liệu và luồng truy vấn

- **Sơ đồ ERD (`users` – `tasks`):** xem [`docs/erd.svg`](erd.svg) / [`docs/erd.png`](erd.png).
  - Quan hệ `1 : 0..N`: một `user` có thể chưa có hoặc có nhiều `task`; mỗi `task` bắt buộc tham chiếu một `user` tồn tại qua khóa ngoại `user_id REFERENCES users(id) ON DELETE CASCADE`.
  - Bổ sung các cột phục vụ đề tài project: `password_hash`, `description`, `due_date`, `created_at`, `updated_at`.
- **Sơ đồ luồng request tạo công việc:** xem [`docs/request-flow.svg`](request-flow.svg) / [`docs/request-flow.png`](request-flow.png).
  - Nhánh **input không hợp lệ** được backend từ chối **trước khi ghi DB** (`400`/`401`), đồng thời database vẫn giữ ràng buộc (`NOT NULL`, `UNIQUE`, `CHECK`, `FOREIGN KEY`) để bảo vệ dữ liệu kể cả khi nhiều client truy cập.

## 2. Schema SQL và dữ liệu mẫu không chứa PII thật

- Schema: [`db/01-schema.sql`](../db/01-schema.sql)
- Dữ liệu mẫu (`an@example.test`, `binh@example.test`, `demo@example.test`): [`db/02-seed.sql`](../db/02-seed.sql) và [`backend/src/seed.js`](../backend/src/seed.js)
- Ràng buộc bảo vệ dữ liệu:
  - `PRIMARY KEY` (`id bigint GENERATED ALWAYS AS IDENTITY`)
  - `UNIQUE NOT NULL` trên `users.email` (kèm `CHECK (length(btrim(email)) > 0)`)
  - `CHECK (length(btrim(title)) > 0 AND length(title) <= 200)` — chặn cả chuỗi chỉ toàn khoảng trắng (`'   '`)
  - `DEFAULT false` trên `done`, `DEFAULT ''` trên `description`, `DEFAULT NOW()` trên timestamps
  - Hai index: `idx_tasks_user_done(user_id, done)` và partial index `idx_tasks_user_overdue(user_id, due_date) WHERE done = false AND due_date IS NOT NULL`

## 3. CRUD, thử ràng buộc, rollback & thử thách `due_date`

- Toàn bộ câu SQL minh họa nằm trong [`db/04-lab-exercises.sql`](../db/04-lab-exercises.sql).
- Thử thách nâng cao (`due_date` + công việc quá hạn):
  - Truy vấn: `SELECT id, title, due_date FROM tasks WHERE user_id = $1 AND done = false AND due_date < CURRENT_DATE ORDER BY due_date ASC;`
  - Partial index `idx_tasks_user_overdue` chỉ lập chỉ mục cho các task **chưa hoàn thành và có hạn chót**, giảm kích thước index và chi phí ghi khi số task đã hoàn thành tăng lớn.
  - Script `04-lab-exercises.sql` sinh **50.000 dòng dữ liệu giả** trong một transaction (`BEGIN ... ANALYZE ... EXPLAIN ANALYZE ... ROLLBACK`) để so sánh thực tế `Seq Scan` vs `Index Scan` mà không làm bẩn dữ liệu lab.

## 4. Lưu bền vững khi thay container (Lab B)

- Docker Compose gắn named volume `cdb-study-data:/var/lib/postgresql/data`.
- Script kiểm chứng: [`scripts/lab-db-persistence.sh`](../scripts/lab-db-persistence.sh) dừng và xóa container `cdb-study`, sau đó tạo container mới gắn lại đúng volume `cdb-study-data` và kiểm tra lại cả bảng `tasks` lẫn role `app_user`.
- **Giới hạn:** Volume bảo vệ dữ liệu qua vòng đời container, **nhưng không thay thế backup**, không chống lỗi xóa nhầm bằng SQL, không tạo HA và không sống sót nếu toàn bộ máy chứa volume hỏng.

## 5. Backup & Restore (Lab C)

- Script kiểm chứng: [`scripts/lab-db-backup-restore.sh`](../scripts/lab-db-backup-restore.sh) chạy trong bash/WSL để bảo toàn byte nhị phân:
  1. `docker exec cdb-study pg_dump -U postgres -d studydb -Fc > studydb-lab-<ts>.dump`
  2. `createdb` tạo database đích mới (không ghi đè nguồn)
  3. `pg_restore --exit-on-error` và đo thời gian khôi phục (mẫu RTO thực tế)
  4. So sánh cả số dòng lẫn từng bản ghi (`id, title, due_date, done`) giữa DB nguồn và DB khôi phục.
- **Lưu ý RPO/RTO:** Xem hình [`docs/rpo-rto.svg`](rpo-rto.svg). Một file `pg_dump` đơn lẻ chỉ khôi phục về **thời điểm tạo bản dump**, không tự hỗ trợ PITR (Point-in-Time Recovery). Trên Azure PostgreSQL Flexible Server, dịch vụ hỗ trợ backup tự động + WAL với retention 7 ngày.

## 6. Mạng, bảo mật, tài khoản `app_user` và nơi giữ secret

| Lớp kiểm tra | Local Docker Compose | Microsoft Azure |
|---|---|---|
| 1. Mạng / Firewall | Backend gọi `db:5432` trong bridge network `ctm-net`; laptop gọi `127.0.0.1:55432` | Container App gọi `<PG_FQDN>:5432` với firewall rule tối thiểu |
| 2. Mã hóa / Xác thực | `DB_SSL_MODE=disable` trong mạng loopback/local | `DB_SSL_MODE=verify-full` + CA chính thức; `app_user` tách khỏi `pgadmin` |
| 3. Phân quyền DB & App | `app_user` chỉ có `CONNECT`, `USAGE`, `SELECT/INSERT/UPDATE/DELETE` (không phải superuser/owner) | Giống local + kiểm tra `WHERE user_id = $1` ở backend cho mọi truy vấn task |
| 4. Quản lý Secret | File `.env` local (được `.gitignore`) | Azure Container Apps Secrets (`secretref:*`), không đưa vào code/Git/ảnh chụp |

**Connection pool:** Backend đặt `DB_POOL_MAX=10`, `DB_TIMEOUT_MS=5000`. Nếu Azure Container Apps scale lên `max_replicas = 2`, tổng kết nối app tối đa là `2 × 10 = 20` kết nối — vẫn còn dư rất nhiều chỗ cho tác vụ quản trị/migration trên PostgreSQL `B_Standard_B1ms`.

## 7. Đáp án 10 câu hỏi tự kiểm tra (§14.1)

1. **Managed database có tự quyết định quyền người dùng ứng dụng không?** — Không. Backend và cấu hình quyền DB vẫn phải kiểm tra chủ sở hữu (`user_id`) và logic nghiệp vụ.
2. **Vì sao dữ liệu còn sau khi xóa container `cdb-study`?** — Vì dữ liệu nằm trong named volume `cdb-study-data`, có vòng đời độc lập với container và được gắn lại vào container mới.
3. **Backend trong container dùng `localhost` gọi container DB khác có hợp lý không?** — Không. `localhost` chỉ là container hiện tại; phải dùng tên service (`db:5432`) trong mạng Docker Compose hoặc FQDN của cloud DB.
4. **Replication có lấy lại dữ liệu bị `DELETE` nhầm trong mọi trường hợp không?** — Không. Câu `DELETE` hợp lệ trên primary có thể được sao chép sang replica; cần backup/PITR để quay lại trước thời điểm lỗi.
5. **`ROLLBACK` có lấy lại dữ liệu đã xóa và commit hôm qua không?** — Không. `ROLLBACK` chỉ hủy các thay đổi chưa commit trong transaction hiện tại.
6. **Vì sao tạo index xong vẫn thấy `Seq Scan`?** — Với bảng nhỏ, PostgreSQL optimizer đánh giá quét tuần tự rẻ hơn đọc index rồi truy cập bảng. Cần kiểm tra với tập dữ liệu lớn hơn bằng `EXPLAIN ANALYZE`.
7. **Backup 00:00, sự cố 18:00, không có WAL bổ sung — đạt RPO 5 phút không?** — Không. Có thể mất tối đa tới 18 giờ dữ liệu.
8. **4 instance, mỗi pool tối đa 20 kết nối -> dự trù bao nhiêu?** — Tối đa `4 × 20 = 80` kết nối cho app, chưa tính kết nối quản trị và tác vụ nền.
9. **Vì sao số dòng giống nhau chưa đủ chứng minh hai DB giống hệt nhau?** — Nội dung từng dòng, schema, constraint, index, sequence và quyền có thể khác nhau.
10. **Lab Docker local đã đủ khẳng định triển khai cloud thành công chưa?** — Chưa. Cần triển khai thật lên cloud, kết nối endpoint cloud bằng backend với TLS/secret đúng và ghi nhận kiểm chứng.
