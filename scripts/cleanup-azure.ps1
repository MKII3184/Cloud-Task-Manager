<#
.SYNOPSIS
  Xóa toàn bộ tài nguyên Azure của đồ án (Container App, PostgreSQL, Log Analytics, Budget) bằng cách xóa Resource Group.
#>
[CmdletBinding()]
param(
  [string]$ResourceGroup = "rg-cloud-task-manager",
  [switch]$ConfirmDelete
)

$ErrorActionPreference = "Stop"

Write-Host "==> Tài nguyên hiện có trong Resource Group '$ResourceGroup':"
az resource list --resource-group $ResourceGroup --query "[].{Name:name, Type:type, Location:location}" -o table

if (-not $ConfirmDelete) {
  Write-Host "[AN TOÀN] Chưa xóa gì. Chạy lại với cờ -ConfirmDelete sau khi đã sao lưu dump/minh chứng." -ForegroundColor Yellow
  exit 0
}

Write-Host "==> Đang xóa Resource Group '$ResourceGroup'..." -ForegroundColor Red
az group delete --name $ResourceGroup --yes --no-wait
Write-Host "Đã gửi yêu cầu xóa. Kiểm tra lại bằng: az group exists --name $ResourceGroup"
