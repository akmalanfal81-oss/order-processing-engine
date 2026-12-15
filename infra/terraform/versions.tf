terraform {
  required_version = ">= 1.5.0"
  required_providers {
    docker = {
      source  = "kreuzwerker/docker"
      version = "~> 3.0"
    }
  }
}

# Terraform mengelola sumber daya Docker pada server target lewat SSH.
provider "docker" {
  host     = "ssh://${var.ssh_user}@${var.server_ip}:22"
  ssh_opts = ["-o", "StrictHostKeyChecking=accept-new", "-i", var.ssh_private_key_path]
}
