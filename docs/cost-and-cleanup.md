# Dự Toán Chi Phí 1 Tháng & Hướng Dẫn Dọn Tài Nguyên (Microsoft Azure)

> **Lưu ý:** Đơn giá dưới đây là **ước tính tham khảo** cho region **Southeast Asia (Singapore)** nhằm lập kế hoạch học tập — không phải báo giá cam kết. Nhóm cần kiểm tra lại trên **Azure Pricing Calculator** tại ngày tạo tài nguyên.

---

## 1. Giả định vận hành

- Đối tượng sử dụng: nhóm 5 sinh viên và giảng viên chấm bài (~500–1.000 người dùng giả định/tháng, tải nhẹ ~10.000–50.000 HTTP requests/tháng).
- Thời gian chạy: **730 giờ/tháng** (bật liên tục 24/7 trong tháng chấm bài).
- Dung lượng database: **≤ 1 GB dữ liệu thực** (cấp phát tối thiểu **32 GB** lưu trữ trên Flexible Server).
- Sao lưu: **7 ngày retention** (đã bao gồm trong gói dung lượng backup bằng dung lượng DB cấp phát của Azure Database for PostgreSQL Flexible Server).
- High Availability: **Tắt (Single-AZ)** — phù hợp phạm vi môn học nhập môn, tiết kiệm chi phí.
- Tài khoản sử dụng: **Azure for Students** (\$100 credit miễn phí/năm, không yêu cầu thẻ tín dụng).

---

## 2. Bảng ước tính chi phí hàng tháng

| Thành phần | Dịch vụ Azure | Cấu hình | Đơn vị tính | Chi phí ước tính/tháng |
|---|---|---|---|---|
| Compute | Azure Container Apps (Consumption) | 0.25 vCPU, 0.5 GiB RAM, `min=1, max=2` | Grants 180.000 vCPU-s & 360.000 GiB-s free/tháng | ~\$0 – \$5 |
| Managed DB | Azure DB for PostgreSQL Flexible Server | `B_Standard_B1ms` (1 vCore, 2 GiB RAM), 730h | Compute | ~\$12 – \$14 |
| DB Storage | SSD Storage (đi kèm Flexible Server) | 32 GB (minimum) | GB/tháng | ~\$3.5 – \$4 |
| Backup | Automated Backup | 7 ngày retention (trong hạn mức 32 GB) | Included | \$0 |
| Observability | Azure Log Analytics | < 5 GB ingestion/tháng (free tier) | GB/tháng | \$0 |
| Network / TLS | Managed HTTPS Ingress + Data Egress | < 5 GB egress/tháng | GB/tháng | \$0 – \$0.5 |
| **Tổng cộng** | | | | **~\$15.5 – \$23.5 / tháng** |

> Nếu nhóm chỉ bật tài nguyên trong **1 tuần để chấm bài** (~168 giờ thay vì 730 giờ), hoặc **dừng server PostgreSQL (`Stop`)** khi không dùng, chi phí thực tế chỉ khoảng **\$4 – \$7**.
> Budget alert được cấu hình sẵn trong Terraform ở mức **\$20/tháng**, cảnh báo email khi đạt **80%** (\$16). **Lưu ý:** Budget alert chỉ gửi email cảnh báo, **không tự ngắt tài nguyên**.

---

## 3. Checklist dọn tài nguyên sau khi chấm bài

1. **Sao lưu dữ liệu & minh chứng trước khi xóa:**
   - Xuất dump cuối cùng nếu cần lưu lại: `pg_dump -Fc` (không commit file `.dump` lên Git).
   - Lưu lại ảnh chụp giao diện web, `/health`, Log Analytics, biểu đồ CPU/RAM và trang Cost Analysis.
2. **Xem trước tài nguyên sẽ bị xóa:**
   ```powershell
   .\scripts\cleanup-azure.ps1 -ResourceGroup rg-cloud-task-manager
   ```
3. **Xóa toàn bộ Resource Group** (xóa đồng thời Container App, Environment, PostgreSQL Flexible Server, Disk/Backup liên kết, Log Analytics, Budget):
   ```powershell
   .\scripts\cleanup-azure.ps1 -ResourceGroup rg-cloud-task-manager -ConfirmDelete
   ```
   *(Nếu dùng Terraform: chạy `terraform destroy` trong `infra/terraform/`.)*
4. **Xác nhận không còn tài nguyên tính phí:**
   - Kiểm tra `az group exists --name rg-cloud-task-manager` trả về `false`.
   - Kiểm tra trên Azure Portal mục **Cost Management** sau 24 giờ để chắc chắn không còn chi phí phát sinh ẩn (IP tĩnh, snapshot, registry).
