variable "resource_group_name" {
  description = "Azure Resource Group name (deleting it cleans up all project resources)"
  type        = string
  default     = "rg-cloud-task-manager"
}

variable "location" {
  description = "Azure region closest to users in Vietnam"
  type        = string
  default     = "southeastasia"
}

variable "project_prefix" {
  description = "Globally unique lowercase prefix (letters/numbers only, 4-14 chars)"
  type        = string
  default     = "ctmnhom03"
}

variable "container_image" {
  description = "Container image tag to deploy (do not use latest)"
  type        = string
  default     = "ghcr.io/your-org/cloud-task-manager:v1.0"
}

variable "db_admin_user" {
  description = "PostgreSQL Flexible Server admin user (for migrations only)"
  type        = string
  default     = "pgadmin"
}

variable "db_admin_password" {
  description = "PostgreSQL admin password (pass via TF_VAR_db_admin_password or tfvars)"
  type        = string
  sensitive   = true
}

variable "app_db_user" {
  description = "Least-privilege runtime DB user for the backend"
  type        = string
  default     = "app_user"
}

variable "app_db_password" {
  description = "Password for least-privilege app_user"
  type        = string
  sensitive   = true
}

variable "jwt_secret" {
  description = "Signing secret for auth tokens (>= 32 random chars)"
  type        = string
  sensitive   = true
}

variable "budget_amount_usd" {
  description = "Monthly budget alert threshold in USD"
  type        = number
  default     = 20
}

variable "budget_alert_email" {
  description = "Email address to receive Azure budget alerts"
  type        = string
}

variable "budget_start_date" {
  description = "First day of the month in RFC3339 format (e.g. 2027-01-01T00:00:00Z)"
  type        = string
  default     = "2027-01-01T00:00:00Z"
}
