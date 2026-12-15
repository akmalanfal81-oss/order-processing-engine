output "server_ip" {
  description = "IP server target, dikonsumsi Ansible"
  value       = var.server_ip
}

output "ssh_user" {
  value = var.ssh_user
}

output "public_ports" {
  description = "Port publik yang diizinkan UFW"
  value       = local.public_ports
}

output "internal_ports" {
  value = local.internal_ports
}

output "frontend_port" {
  value = var.frontend_port
}

output "volume_name" {
  value = docker_volume.postgres_data.name
}

output "networks" {
  value = [docker_network.frontend.name, docker_network.backend.name]
}
