# Kebijakan jaringan default-deny:
# - hanya port publik esensial yang dipublikasikan ke host
# - jaringan backend bersifat internal (postgres, redis, worker tidak terjangkau dari luar)
locals {
  public_ports   = distinct(concat([22, 80, 443], [var.frontend_port]))
  internal_ports = [3000, 5432, 6379]
}

check "internal_ports_not_public" {
  assert {
    condition     = length(setintersection(toset(local.public_ports), toset(local.internal_ports))) == 0
    error_message = "Port internal (3000, 5432, 6379) tidak boleh masuk daftar port publik."
  }
}

resource "docker_network" "frontend" {
  name = "order_frontend"
}

resource "docker_network" "backend" {
  name     = "order_backend"
  internal = true
}
