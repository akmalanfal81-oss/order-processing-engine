# order-processing-engine

Mesin pemrosesan pesanan (API Express, Worker antrian, Frontend) dengan siklus DevOps end-to-end:
Git, Docker, CI/CD, Terraform + Ansible, DevSecOps, dan observability.
Praktikum Individu Pertemuan 14 (DevOps MK40, UNDIKNAS). Dokumen operasional: [`RUNBOOK.md`](RUNBOOK.md).

```
Push / PR -> CI & Vitest -> Security Gate -> Docker Build -> Registry (GHCR) -> CD & Migration -> Live Metrics & Alert
```

## Struktur repositori

```
.github/workflows/   ci.yml, devsecops.yml, cd.yml
backend/             API Express + Worker, migrasi SQL, tes Vitest, Dockerfile
frontend/            SPA statis + Nginx (reverse proxy ke API)
deployments/         docker-compose.yml, monitoring/ (Prometheus, Alertmanager, Grafana)
infra/               terraform/ dan ansible/ (Pertemuan 11)
docs/evidence/       4 bukti PNG Pertemuan 14 (iac-lama/ berisi log IaC Pertemuan 11)
RUNBOOK.md           panduan operasional dan disaster recovery
```

## Menjalankan secara lokal

```bash
cp .env.example .env              # isi nilai sesuai kebutuhan (jangan di-commit)
cp .env deployments/.env   # salinan agar docker compose membaca variabel (ulangi cp bila .env berubah)
docker network create order_frontend; docker network create order_backend; docker volume create order_pg_data
echo "ENABLE_DIAGNOSTICS=true" >> .env     # hanya untuk lab, mengaktifkan simulasi beban
docker compose -f deployments/docker-compose.yml up -d
curl -i http://localhost:3000/healthz/ready
```

| Layanan | Alamat lokal |
| --- | --- |
| Frontend | http://localhost:8088 |
| API | http://localhost:3000 |
| Prometheus | http://localhost:9090 |
| Grafana | http://localhost:3001 |
| Alertmanager | http://localhost:9093 |

Notifikasi alert: lihat `deployments/monitoring/secrets/README.md`.

## Tes

```bash
npm --prefix backend ci
npm --prefix backend run lint
npm --prefix backend run test:coverage   # ambang coverage 70%
```

## Hasil uji operasional (Pertemuan 14)

| Ukuran | Hasil |
| --- | --- |
| MTTD (beban dimulai sampai alert *Firing*) | 2 menit 0 detik |
| MTTR (rollback v1.1.0 ke v1.0.0 sampai `/healthz/ready` 200) | 27 detik |
| Rilis | `v1.1.0` (rollback ke `v1.0.0`) |

Rincian, kronologi, dan pelajaran ada di [`RUNBOOK.md`](RUNBOOK.md) bagian 5.

## Infrastruktur

Terraform dan Ansible ada di `infra/`. Lihat [`docs/INFRASTRUCTURE_REPORT.md`](docs/INFRASTRUCTURE_REPORT.md).
