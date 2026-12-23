# Cloud Task Manager — Ứng Dụng Quản Lý Công Việc Cá Nhân Trên Cloud

> **Đồ án môn Cloud Computing** (Nhóm 5 sinh viên · Thời gian 10 tuần)  
> **Ứng dụng:** Web quản lý công việc cá nhân (Đăng ký/Đăng nhập, CRUD, lọc theo trạng thái & quá hạn, `/health`, `/api/metrics`)  
> **Stack:** HTML/CSS/JS · Node.js 22 / Express · PostgreSQL 17 · Docker & Compose · Terraform · GitHub Actions + GHCR · Microsoft Azure (`eastasia`)
>
> **🌐 LIVE DEMO:** [https://ctm24110903-app.ambitiousdune-77848fb1.eastasia.azurecontainerapps.io/](https://ctm24110903-app.ambitiousdune-77848fb1.eastasia.azurecontainerapps.io/)  
> **❤️ Health Check:** [https://ctm24110903-app.ambitiousdune-77848fb1.eastasia.azurecontainerapps.io/health](https://ctm24110903-app.ambitiousdune-77848fb1.eastasia.azurecontainerapps.io/health)  
> **📊 Metrics:** [https://ctm24110903-app.ambitiousdune-77848fb1.eastasia.azurecontainerapps.io/api/metrics](https://ctm24110903-app.ambitiousdune-77848fb1.eastasia.azurecontainerapps.io/api/metrics)  
> **📦 GitHub Repo & CI/CD:** [https://github.com/MKII3184/Cloud-Task-Manager](https://github.com/MKII3184/Cloud-Task-Manager) (tag `v1.0`, image `ghcr.io/mkii3184/cloud-task-manager:v1.0`)

---

## 1. Mô tả project và thành viên nhóm

Project xây dựng và đóng gói ứng dụng **Cloud Task Manager** đáp ứng trọn bộ yêu cầu của đề bài **Project Cloud Computing** và tài liệu **Cloud Database (PostgreSQL 17)**.

| STT | Vai trò | MSSV / Tên (cập nhật) | Trách nhiệm chính | Tỷ lệ |
|---|---|---|---|---|
| 1 | Nhóm trưởng / Cloud & DevOps | `24110903` | Azure Container Apps, PostgreSQL Flexible Server, Terraform, CI/CD, Budget Alert | 20% |
| 2 | Backend Engineer | Thành viên 2 | Express REST API, Auth (`scrypt` + HMAC token), `/health`, `/api/metrics`, unit tests | 20% |
| 3 | Database Engineer | Thành viên 3 | Schema PostgreSQL 17, `app_user`, Lab A/B/C, `EXPLAIN`, `pg_dump`/`pg_restore` | 20% |
| 4 | Frontend Engineer | Thành viên 4 | Giao diện web tiếng Việt responsive, modal sửa, lọc trạng thái/quá hạn, accessibility | 20% |
| 5 | QA & Documentation | Thành viên 5 | Kiểm thử T1–T7, load test, báo cáo PDF 10–20 trang, slide & video demo | 20% |

> **Ghi chú:** Điền tên đầy đủ các thành viên 2–5, link Git repo và URL công khai thực tế trước khi nộp.

---

## 2. Sơ đồ kiến trúc

![Sơ đồ kiến trúc Cloud Task Manager](docs/architecture.png)

- Sơ đồ ERD (`users` – `tasks`): [`docs/erd.svg`](docs/erd.svg) / [`docs/erd.png`](docs/erd.png)
- Luồng request `POST /api/tasks`: [`docs/request-flow.svg`](docs/request-flow.svg) / [`docs/request-flow.png`](docs/request-flow.png)
- Minh họa RPO / RTO: [`docs/rpo-rto.svg`](docs/rpo-rto.svg) / [`docs/rpo-rto.png`](docs/rpo-rto.png)

---

## 3. Công nghệ và dịch vụ cloud đã sử dụng

| Tầng | Công nghệ / Dịch vụ | Lý do chọn |
|---|---|---|
| Frontend | HTML5, CSS3, Vanilla JS | Nhẹ, không cần bước build phức tạp, dễ hiểu với cả nhóm 5 người |
| Backend | Node.js 22, Express 4, `pg` | Gọn nhẹ, tái sử dụng `crypto` chuẩn (scrypt + HMAC-SHA256), parameterized queries |
| Database | PostgreSQL 17 (Managed: Azure DB for PostgreSQL Flexible Server) | Đúng tài liệu Cloud Database, hỗ trợ constraint đầy đủ, `pg_dump`/`pg_restore`, TLS, backup tự động 7 ngày |
| Container | Docker (multi-stage Alpine, non-root) + Docker Compose | Image nhỏ gọn, tách khỏi môi trường máy cá nhân, có named volume `cdb-study-data` |
| Cloud Compute | Azure Container Apps (Consumption, HTTPS sẵn có) | Đóng gói container, tự cấp chứng chỉ TLS + FQDN, scale linh hoạt, tích hợp Log Analytics |
| Observability | JSON logs + Azure Log Analytics + `/health` + `/api/metrics` | Theo dõi request, độ trễ, RAM, pool DB, lỗi HTTP và trạng thái DB |
| Bonus | GitHub Actions CI/CD, Terraform IaC, Load test script | Đáp ứng các tiêu chí điểm cộng (+0.5 CI/CD, +0.25 HTTPS, +0.25 backup, +0.5 IaC, +0.25 load test) |

**Lý do chọn region `eastasia` (Hong Kong):** policy `sys.regionrestriction` trên tài khoản Azure for Students chỉ cho phép `koreacentral`, `indiasouthcentral`, `uaenorth`, `malaysiawest`, `eastasia` (chặn `southeastasia`); `eastasia` gần Việt Nam và hỗ trợ đầy đủ Container Apps + PostgreSQL 17 Flexible Server.

---

## 4. Cấu trúc repository

```text
Cloud-Task-Manager/
├── .github/workflows/ci-cd.yml      # Bonus: CI/CD (test + Docker build/push + optional Azure deploy)
├── frontend/                        # Giao diện web (index.html, styles.css, app.js)
├── backend/
│   ├── package.json
│   ├── src/                         # config.js, auth.js, db.js, app.js, server.js, migrate.js, seed.js
│   └── tests/api.test.js            # Automated tests (auth, CRUD, filters, isolation, /health, T1-T7)
├── db/
│   ├── 01-schema.sql                # Bảng users, tasks, constraints, indexes (gồm overdue index)
│   ├── 02-seed.sql                  # Dữ liệu mẫu (không chứa PII thật)
│   ├── 03-app-user.sql              # Phân quyền least-privilege app_user
│   ├── 04-lab-exercises.sql         # CRUD, constraint, rollback, EXPLAIN, benchmark 50k dòng
│   └── docker-init/02-init-app-user.sh
├── infra/terraform/                 # Bonus: Terraform IaC cho Azure + Budget alert
├── scripts/
│   ├── lab-db-persistence.sh        # Lab B: thay container, giữ named volume
│   ├── lab-db-backup-restore.sh     # Lab C: pg_dump -Fc và pg_restore
│   ├── load-test.js                 # Bonus: kiểm thử tải HTTP (p50/p95/p99, RPS, error rate)
│   ├── deploy-azure.ps1             # Script triển khai Azure (mặc định dry-run)
│   └── cleanup-azure.ps1            # Script xóa Resource Group an toàn
├── docs/
│   ├── architecture.svg / .png
│   ├── erd.svg / .png
│   ├── request-flow.svg / .png
│   ├── rpo-rto.svg / .png
│   ├── test-results.md              # Kết quả kiểm thử T1-T7 + Lab DB
│   ├── cloud-database-report.md     # Báo cáo chuyên đề Cloud Database (§14.1 & §14.3)
│   ├── cost-and-cleanup.md          # Dự toán chi phí tháng & checklist dọn tài nguyên
│   ├── SLIDE-THUYET-TRINH.md        # Dàn ý slide thuyết trình
│   ├── KICH-BAN-VIDEO-DEMO.md       # Kịch bản quay video demo 5-7 phút
│   └── BAO-CAO-CLOUD-COMPUTING.pdf  # Báo cáo tổng hợp PDF (10-20 trang)
├── .env.example
├── .gitignore
├── .dockerignore
├── Dockerfile
├── docker-compose.yml
└── README.md
```

---

## 5. Cách chạy trên máy cá nhân

### Cách 1: Chạy trực tiếp với Docker Compose (khuyến nghị)

```bash
cp .env.example .env
# Sửa các giá trị CHANGE_ME_* trong .env bằng mật khẩu/secret mạnh của riêng bạn
docker compose up -d --build
docker compose logs -f app
```

- Web UI: `http://localhost:8080`
- Health check: `http://localhost:8080/health`
- Metrics: `http://localhost:8080/api/metrics`
- PostgreSQL (chỉ bind loopback trên laptop): `127.0.0.1:55432`

Nạp tài khoản & dữ liệu mẫu cho giảng viên kiểm thử (không hardcode mật khẩu trong code):
```bash
docker compose exec -e DEMO_USER_PASSWORD="MatKhauDemoManh123!" app node backend/src/seed.js
```

### Cách 2: Chạy kiểm thử tự động Node.js (không cần cài Docker/PostgreSQL)

```bash
cd backend
npm install
npm test
```

---

## 6. Cách build Docker image

```bash
docker build -t nhom03/cloud-task-manager:v1.0 .
docker run --rm --env-file .env -p 8080:8080 nhom03/cloud-task-manager:v1.0
```

> Luôn gắn tag phiên bản cụ thể (`v1.0`, `v1.1`, ...), không dùng `latest`.

---

## 7. Các bước triển khai lên cloud (Microsoft Azure)

> **Trạng thái hiện tại:** **ĐÃ TRIỂN KHAI LIVE** trên Microsoft Azure (`rg-cloud-task-manager-24110903`, region `eastasia`), hoàn toàn tách biệt với các RG/VM sẵn có.
> - Public HTTPS URL: `https://ctm24110903-app.ambitiousdune-77848fb1.eastasia.azurecontainerapps.io/`
> - Docker image (build & push qua GitHub Actions): `ghcr.io/mkii3184/cloud-task-manager:v1.0`
> - PostgreSQL 17 Flexible Server: `ctm24110903-pg.postgres.database.azure.com` (database `studydb`, TLS `verify-full`, least-privilege `app_user`)

### Phương án A: Azure CLI Script (`scripts/deploy-azure.ps1`)
```powershell
# 1. Đặt secret vào session (KHÔNG ghi vào Git)
$env:DB_ADMIN_PASSWORD = "<strong-admin-password>"
$env:APP_DB_PASSWORD   = "<strong-app-password>"
$env:JWT_SECRET        = (node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")

# 2. Xem trước (dry-run)
.\scripts\deploy-azure.ps1 -ContainerImage "ghcr.io/<your-user>/cloud-task-manager:v1.0"

# 3. Triển khai thật (chỉ chạy khi đã sẵn sàng dùng credit)
.\scripts\deploy-azure.ps1 -ContainerImage "ghcr.io/<your-user>/cloud-task-manager:v1.0" -Execute
```

### Phương án B: Terraform IaC (`infra/terraform/`)
```bash
cd infra/terraform
cp terraform.tfvars.example terraform.tfvars
# Điền giá trị thật vào terraform.tfvars (đã được .gitignore)
terraform init
terraform plan
terraform apply
```

Sau khi database cloud tạo xong:
1. Chạy `db/01-schema.sql` và `db/03-app-user.sql` bằng tài khoản admin (`pgadmin`), đặt mật khẩu cho `app_user` tương tác (`\password app_user`).
2. Kiểm tra TLS từ máy có `psql`:
   ```bash
   psql "host=<PG_FQDN> port=5432 dbname=studydb user=app_user sslmode=verify-full sslrootcert=/path/to/ca.pem" -W
   ```
3. Mở URL HTTPS do Azure Container Apps cấp và kiểm tra `/health`.

---

## 8. Các biến môi trường cần cấu hình

Xem đầy đủ mẫu tại [`.env.example`](.env.example).

| Biến | Bắt buộc | Mô tả |
|---|---|---|
| `NODE_ENV` | Có | `production` trên cloud/Docker, `development` khi dev local |
| `PORT` | Không (8080) | Cổng HTTP server lắng nghe |
| `APP_VERSION` | Không (`v1.0`) | Nhãn phiên bản trả về ở `/health` và `/api/metrics` |
| `JWT_SECRET` | Có (prod) | Khóa ký token HMAC-SHA256, tối thiểu 24 ký tự ngẫu nhiên |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Docker DB | Khởi tạo container PostgreSQL 17 lần đầu |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Có | Kết nối runtime bằng tài khoản ít quyền `app_user` |
| `DB_SSL_MODE` | Có (cloud) | `disable` (local), `require`, hoặc `verify-full` (khuyến nghị cloud) |
| `DB_SSL_CA_PATH` | Tùy chọn | Đường dẫn chứng chỉ CA khi dùng `verify-full` |
| `DB_POOL_MAX`, `DB_TIMEOUT_MS` | Không | Giới hạn pool (10) và timeout kết nối/truy vấn (5000ms) |
| `DEMO_USER_PASSWORD` | Khi seed | Mật khẩu tài khoản mẫu `demo@example.test` |

---

## 9. Cách kiểm thử, xem log và Lab Database

- **Unit & HTTP integration tests:** `cd backend && npm test`
- **Kiểm thử tải (bonus):** `node scripts/load-test.js http://127.0.0.1:8080/health 200 20`
- **Lab B (thay container, giữ volume):** `bash scripts/lab-db-persistence.sh`
- **Lab C (backup/restore):** `bash scripts/lab-db-backup-restore.sh`
- **SQL Lab A/B + overdue index benchmark:** chạy `db/04-lab-exercises.sql` trong `psql`
- **Xem log local:** `docker compose logs -f app`
- **Xem log trên Azure:**
  ```bash
  az containerapp logs show --name ctmnhom03-app --resource-group rg-cloud-task-manager --follow
  ```
- **Chi tiết kết quả kiểm thử:** xem [`docs/test-results.md`](docs/test-results.md).

---

## 10. Cách xóa tài nguyên cloud

Xem trước các tài nguyên rồi xóa toàn bộ Resource Group (xóa cả Compute, PostgreSQL, Log Analytics và Budget Alert):

```powershell
# 1. Xem danh sách tài nguyên (an toàn, chưa xóa)
.\scripts\cleanup-azure.ps1 -ResourceGroup rg-cloud-task-manager-24110903

# 2. Xóa toàn bộ sau khi đã sao lưu dump/minh chứng
.\scripts\cleanup-azure.ps1 -ResourceGroup rg-cloud-task-manager-24110903 -ConfirmDelete
```

Hoặc nếu triển khai bằng Terraform:
```bash
cd infra/terraform
terraform destroy
```

Xem chi tiết dự toán chi phí và checklist dọn tài nguyên tại [`docs/cost-and-cleanup.md`](docs/cost-and-cleanup.md).

---

## 11. Nguồn tham khảo

- Tài liệu môn học: `Project-Cloud-Computing (2).pdf` và `Cloud-Database.pdf`
- PostgreSQL 17 Documentation (Constraints, Transactions, Indexes, Privileges, SSL Support, `pg_dump`)
- Docker Volumes & Official `postgres:17` Image Documentation
- Azure Container Apps & Azure Database for PostgreSQL Flexible Server Documentation
