output "public_url" {
  description = "Managed HTTPS public URL for the deployed web app"
  value       = "https://${azurerm_container_app.web.ingress[0].fqdn}"
}

output "health_url" {
  description = "Health check endpoint"
  value       = "https://${azurerm_container_app.web.ingress[0].fqdn}/health"
}

output "postgres_fqdn" {
  description = "PostgreSQL Flexible Server hostname"
  value       = azurerm_postgresql_flexible_server.db.fqdn
}

output "log_analytics_workspace" {
  description = "Log Analytics workspace name for logs and metrics"
  value       = azurerm_log_analytics_workspace.main.name
}
