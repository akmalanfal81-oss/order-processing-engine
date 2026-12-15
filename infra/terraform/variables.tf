variable "server_ip" {
  description = "Alamat IP server target (disediakan dosen)"
  type        = string
  default     = "188.166.181.95"
}

variable "ssh_user" {
  description = "Akun SSH yang boleh mengakses Docker di server target"
  type        = string
  default     = "deployer"
}

variable "ssh_private_key_path" {
  description = "Lokasi kunci privat SSH untuk Terraform (kredensial, jangan di-commit)"
  type        = string
  sensitive   = true
}

variable "environment" {
  description = "Lingkungan target"
  type        = string
  default     = "production"
  validation {
    condition     = contains(["development", "staging", "production"], var.environment)
    error_message = "environment harus salah satu: development, staging, production."
  }
}

variable "frontend_port" {
  description = "Port host untuk frontend Nginx (80 bila bebas; 8088 bila port 80 sudah dipakai)"
  type        = number
  default     = 8088
  validation {
    condition     = var.frontend_port >= 1 && var.frontend_port <= 65535 && !contains([3000, 5432, 6379], var.frontend_port)
    error_message = "frontend_port harus 1-65535 dan tidak boleh port internal 3000, 5432, atau 6379."
  }
}
