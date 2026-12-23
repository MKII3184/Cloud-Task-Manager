<#
.SYNOPSIS
  Triển khai Cloud Task Manager lên Microsoft Azure (Container Apps + PostgreSQL 17 Flexible Server + Log Analytics + Budget Alert).
  Mặc định chỉ xem trước lệnh nếu truyền -WhatIfMode. KHÔNG lưu mật khẩu trong script!
#>
[CmdletBinding()]
param(
  [string]$ResourceGroup = "rg-cloud-task-manager",
  [string]$Location = "eastasia",
  [string]$Prefix = "ctmnhom03",
  [string]$ContainerImage = "ghcr.io/your-org/cloud-task-manager:v1.0",
  [string]$DbAdminUser = "pgadmin",
  [string]$AppDbUser = "app_user",
  [switch]$Execute
)

$ErrorActionPreference = "Stop"

$PgName = "$Prefix-pg"
$LogsName = "$Prefix-logs"
$EnvName = "$Prefix-env"
$AppName = "$Prefix-app"
$DbName = "studydb"

if (-not $Execute) {
  Write-Host "[DRY-RUN] Thêm cờ -Execute để thực sự tạo tài nguyên Azure (có thể phát sinh chi phí)." -ForegroundColor Yellow
  Write-Host "ResourceGroup : $ResourceGroup ($Location)"
  Write-Host "PostgreSQL 17 : $PgName (B_Standard_B1ms, 32GB, backup 7d)"
  Write-Host "Log Analytics : $LogsName"
  Write-Host "Container App : $AppName ($EnvName) -> $ContainerImage"
  exit 0
}

if (-not $env:DB_ADMIN_PASSWORD -or -not $env:APP_DB_PASSWORD -or -not $env:JWT_SECRET) {
  throw "Vui lòng đặt biến môi trường DB_ADMIN_PASSWORD, APP_DB_PASSWORD và JWT_SECRET trước khi chạy với -Execute."
}

Write-Host "==> 1. Kiểm tra đăng nhập Azure"
az account show --query "{name:name, state:state}" -o table

Write-Host "==> 2. Tạo Resource Group: $ResourceGroup ($Location)"
az group create --name $ResourceGroup --location $Location -o none

Write-Host "==> 3. Tạo Log Analytics Workspace: $LogsName"
az monitor log-analytics workspace create `
  --resource-group $ResourceGroup `
  --workspace-name $LogsName `
  --location $Location `
  -o none

$LogsId = az monitor log-analytics workspace show `
  --resource-group $ResourceGroup `
  --workspace-name $LogsName `
  --query customerId -o tsv

$LogsKey = az monitor log-analytics workspace get-shared-keys `
  --resource-group $ResourceGroup `
  --workspace-name $LogsName `
  --query primarySharedKey -o tsv

Write-Host "==> 4. Tạo Azure Database for PostgreSQL Flexible Server 17: $PgName"
az postgres flexible-server create `
  --resource-group $ResourceGroup `
  --name $PgName `
  --location $Location `
  --admin-user $DbAdminUser `
  --admin-password $env:DB_ADMIN_PASSWORD `
  --version 17 `
  --sku-name Standard_B1ms `
  --tier Burstable `
  --storage-size 32 `
  --backup-retention 7 `
  --yes `
  -o none

az postgres flexible-server db create `
  --resource-group $ResourceGroup `
  --server-name $PgName `
  --database-name $DbName `
  -o none

az postgres flexible-server firewall-rule create `
  --resource-group $ResourceGroup `
  --name $PgName `
  --rule-name AllowAzureServices `
  --start-ip-address 0.0.0.0 `
  --end-ip-address 0.0.0.0 `
  -o none

$PgFqdn = az postgres flexible-server show `
  --resource-group $ResourceGroup `
  --name $PgName `
  --query fullyQualifiedDomainName -o tsv

Write-Host "==> 5. Tạo Container Apps Environment & App: $AppName"
az containerapp env create `
  --name $EnvName `
  --resource-group $ResourceGroup `
  --location $Location `
  --logs-workspace-id $LogsId `
  --logs-workspace-key $LogsKey `
  -o none

az containerapp create `
  --name $AppName `
  --resource-group $ResourceGroup `
  --environment $EnvName `
  --image $ContainerImage `
  --target-port 8080 `
  --ingress external `
  --cpu 0.25 `
  --memory 0.5Gi `
  --min-replicas 1 `
  --max-replicas 2 `
  --secrets "jwt-secret=$env:JWT_SECRET" "db-password=$env:APP_DB_PASSWORD" `
  --env-vars `
    NODE_ENV=production `
    PORT=8080 `
    APP_VERSION=v1.0 `
    "JWT_SECRET=secretref:jwt-secret" `
    "DB_HOST=$PgFqdn" `
    DB_PORT=5432 `
    "DB_NAME=$DbName" `
    "DB_USER=$AppDbUser" `
    "DB_PASSWORD=secretref:db-password" `
    DB_SSL_MODE=verify-full `
    DB_POOL_MAX=10 `
  -o none

$AppFqdn = az containerapp show `
  --name $AppName `
  --resource-group $ResourceGroup `
  --query properties.configuration.ingress.fqdn -o tsv

Write-Host "==> Hoàn tất tạo hạ tầng!" -ForegroundColor Green
Write-Host "PostgreSQL FQDN : $PgFqdn"
Write-Host "Public HTTPS URL: https://$AppFqdn"
Write-Host "Health check    : https://$AppFqdn/health"
Write-Host "Bước tiếp theo  : Chạy db/01-schema.sql và db/03-app-user.sql bằng tài khoản admin ($DbAdminUser), sau đó kiểm tra /health."
