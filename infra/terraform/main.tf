locals {
  project = "order-processing-engine"
  labels = {
    project     = local.project
    environment = var.environment
    managed_by  = "terraform"
  }
}

# Penyimpanan persisten data transaksi orders PostgreSQL.
# prevent_destroy menolak terraform destroy sebelum perlindungan dicabut secara sah.
resource "docker_volume" "postgres_data" {
  name = "order_pg_data"

  dynamic "labels" {
    for_each = local.labels
    content {
      label = labels.key
      value = labels.value
    }
  }

  lifecycle {
    prevent_destroy = true
  }
}
