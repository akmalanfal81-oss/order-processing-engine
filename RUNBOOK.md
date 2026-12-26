# OPERATIONAL RUNBOOK - ORDER PROCESSING ENGINE

Pemilik: Mochammad Akmal Anfal (42430041). Repositori: https://github.com/akmalanfal81-oss/order-processing-engine

## 1. Peta Arsitektur & Inventaris Port

| Layanan | Image / Sumber | Port Internal | Port Eksternal |
| --- | --- | --- | --- |
| frontend | order-frontend:<tag> (nginx-unprivileged) | 8080 | 8088 (`FRONTEND_PORT`) |
| api | order-api:<tag> | 3000 | 127.0.0.1:3000 |
| worker | order-api:<tag> (`node src/worker.js`) | - | - |
| postgres | postgres:16-alpine | 5432 | - (internal) |
| redis | redis:7-alpine | 6379 | - (internal) |
| prometheus | prom/prometheus:v3.5.0 | 9090 | 127.0.0.1:9090 |
| grafana | grafana/grafana:11.6.0 | 3000 | 127.0.0.1:3001 |
| alertmanager | prom/alertmanager:v0.28.1 | 9093 | 127.0.0.1:9093 |
| cadvisor | gcr.io/cadvisor/cadvisor:v0.52.1 | 8080 | - (internal) |
| node-exporter | prom/node-exporter:v1.9.1 | 9100 | - (internal) |

Alur data: frontend (Nginx) meneruskan `/api/` dan `/healthz/` ke api. Api menulis ke PostgreSQL dan mengantrekan id order ke Redis (`orders:queue`). Worker mengambil antrian dan menandai order `PROCESSED`. Prometheus men-scrape `api:3000/metrics`, cAdvisor, dan node-exporter. Aturan di `deployments/monitoring/alert_rules.yml` dikirim ke Alertmanager, lalu diteruskan ke Discord dan Telegram.

Jaringan `order_frontend` dan `order_backend` serta volume `order_pg_data` bersifat external (dibuat Terraform di server, atau `docker network create` / `docker volume create` di lokal). Volume ini menyimpan data PostgreSQL dan tidak boleh dihapus saat rollback.

## 2. Prosedur Deployment Standar (Rilis SemVer)

1. Buka Pull Request ke `main`, lalu **tunggu sampai** **CI Gate** dan **DevSecOps Gate** (Gitleaks, npm audit + Trivy + Semgrep, Trivy Image) berstatus hijau. Jangan menekan Merge sebelum seluruh pemeriksaan selesai.
2. Lakukan **Squash and Merge**, lalu buat tag: `git tag -a vX.Y.Z -m "chore(release): <ringkasan>"` dan `git push origin vX.Y.Z`. Tag memicu workflow **CD Release** (build image dan push ke GHCR; deploy SSH bila `ENABLE_DEPLOY=true`).
3. Jalankan stack dengan tag baru: `cd deployments && IMAGE_TAG=X.Y.Z docker compose up -d --build`. Migrasi SQL berjalan otomatis saat container `api` start (`node src/migrate.js`).
4. Pantau migrasi dan pastikan `GET /healthz/ready` mengembalikan HTTP 200: `curl -i http://localhost:3000/healthz/ready`. Konfirmasi versi: `curl -s http://localhost:3000/healthz/live`.
5. Setelah rilis terbukti stabil, perbarui `.last_good_release` ke versi tersebut lewat PR.

## 3. Prosedur Disaster Recovery & Rollback (< 3 Menit)

1. Cek versi stabil terakhir pada `.last_good_release` (contoh: `1.0.0`) dan pastikan image-nya ada: `docker images | grep "order-api"`.
   Bila image belum ada di mesin ini, ambil dari registry lalu beri nama lokal:
   `docker pull ghcr.io/akmalanfal81-oss/order-api:1.0.0 && docker tag ghcr.io/akmalanfal81-oss/order-api:1.0.0 order-api:1.0.0` (ulangi untuk `order-frontend`).
2. Jalankan (TANPA flag `-v`, volume PostgreSQL tetap utuh):
   `cd deployments && IMAGE_TAG=1.0.0 docker compose up -d --no-deps api worker frontend`
3. Verifikasi `curl -i http://localhost:3000/healthz/ready` mengembalikan HTTP 200, `docker volume ls | grep order_pg_data` masih menampilkan volume, dan `curl -s http://localhost:3000/healthz/live` menampilkan versi stabil.
4. Catat waktu mulai perintah rollback sampai HTTP 200 sebagai MTTR pada bagian 5.

Larangan: jangan memakai `docker compose down -v`, `docker volume rm order_pg_data`, atau `--force-recreate` pada postgres saat insiden.

## 4. Panduan Triage Alert (Incident Response)

- **HighCpuUtilization (> 80%)**: buka panel RPS dan CPU di Grafana (http://localhost:3001). Bila RPS melonjak, itu beban sah (pertimbangkan scale out atau batasi laju). Bila RPS normal tetapi CPU tinggi, curigai loop tak wajar: `docker compose logs --tail=100 api`. Bila perlu, rollback sesuai bagian 3.
- **HighMemoryHeap (> 850 MB)**: cek indikasi memory leak pada panel Memory Heap (naik terus tanpa turun). Mulai ulang layanan dengan `docker compose restart api`, lalu pantau. Bila berulang setelah rilis baru, rollback.
- **ApiServiceDown**: jalankan `docker compose ps` dan `docker compose logs --tail=100 api`. Periksa `curl -i http://localhost:3000/healthz/ready`; 503 berarti PostgreSQL atau Redis bermasalah (`docker compose ps postgres redis`). Bila penyebabnya rilis baru, rollback sesuai bagian 3.
- **Alert tidak terkirim**: buka http://localhost:9093 (apakah alert tercatat?), lalu `docker compose logs alertmanager` (baris `[entrypoint] receiver ... aktif`). Pastikan berkas di `deployments/monitoring/secrets/` terisi dan dapat dibaca.

## 5. Pencatatan Insiden & Post-Mortem (Blameless)

- Tanggal Pengujian : Sabtu, 26 Desember 2026 (WITA, UTC+8), lingkungan lokal WSL Ubuntu + Docker
- Versi yang diuji  : v1.1.0 (commit `b3933c6`), rollback ke v1.0.0 (commit `711b0ba`)
- Skenario beban    : `POST /api/v1/diagnostics/cpu-stress` (300 detik) dan `autocannon` (100 koneksi paralel selama 60 detik) ke endpoint `/api/v1/orders` melalui jaringan Docker `order_backend` (70 ribu permintaan, rata-rata 1.162 req/detik, latensi rata-rata 85,5 ms, maksimum 330 ms)
- MTTD (Deteksi)    : **2 menit 0 detik**. Beban dimulai 12:49:35, alert `HighCpuUtilization` berstatus *Firing* di Prometheus pukul 12:51:35 (resolusi kueri 5 detik), dan pesan `[FIRING:1]` diterima di Discord pukul 12:51
- MTTR (Pemulihan)  : **27 detik**. Perintah rollback dijalankan 13:28:23, `GET /healthz/ready` kembali HTTP 200 pukul 13:28:50 (target < 3 menit)
- Akar Penyebab     : Lonjakan beban sintetis (simulasi Flash Sale). Worker thread `cpu-stress` membakar CPU sementara autocannon menghasilkan hingga sekitar 1,8 ribu permintaan/detik, sehingga `rate(process_cpu_seconds_total[1m])` mencapai sekitar 200% (lebih dari satu inti) dan melewati ambang 80% selama lebih dari 1 menit. Memory Heap tetap rendah (di bawah 30 MiB), jadi bukan kebocoran memori
- Tindakan Perbaikan: lihat daftar di bawah

### Kronologi

| Waktu (WITA) | Kejadian |
| --- | --- |
| 12:49:35 | Beban dimulai (`cpu-stress` 300 detik), lalu autocannon 60 detik |
| 12:51:35 | `HighCpuUtilization` *Firing* (CPU sekitar 167%); pesan `[FIRING:1]` masuk di Discord pukul 12:51 |
| 12:54:35 | Beban `cpu-stress` selesai; CPU kembali normal; pesan `[RESOLVED]` terkirim |
| 13:28:23 | Rollback dimulai: `IMAGE_TAG=1.0.0 docker compose up -d --no-deps api worker frontend` |
| 13:28:50 | `/healthz/ready` HTTP 200, `/healthz/live` hanya `{"status":"alive"}` (ciri v1.0.0). Volume PostgreSQL utuh, postgres/redis/prometheus/grafana tidak dimulai ulang |

### Bukti (folder `docs/evidence/`)

| Berkas | Isi |
| --- | --- |
| `01-pipeline-green.png` | PR #10: CI Gate dan DevSecOps Gate hijau |
| `02-prometheus-up.png` | Prometheus Targets: order-api, cadvisor, node-exporter berstatus UP |
| `03-grafana-spike.png` | Grafana: lonjakan CPU %, Memory Heap, dan RPS |
| `04-alert-firing.png` | Notifikasi `[FIRING:1] HighCpuUtilization` di Discord |

Log IaC dari Pertemuan 11 dipindahkan ke `docs/evidence/iac-lama/`.

### Tindakan perbaikan dan pelajaran

1. **Tunggu semua pemeriksaan hijau sebelum Merge.** PR #7 dan #9 sempat digabung saat pemeriksaan belum selesai. Akibatnya DevSecOps Gate merah di `main` (image frontend memuat CVE HIGH/CRITICAL pada `nginx` 1.28.2-r1). Tindak lanjut: aktifkan ruleset `protect-main` (wajib PR, wajib status `CI Gate` dan seluruh job DevSecOps Gate, blokir force push).
2. **Perbaikan CVE nginx (PR #10).** Paket `nginx` di image dasar `nginx-unprivileged` dikunci ke versi tertentu sehingga `apk upgrade` tidak menaikkannya. `frontend/Dockerfile` kini menghapus modul nginx yang tidak dipakai dan menjalankan `apk add --upgrade nginx` (menjadi 1.28.3-r12); hasil pindai Trivy: 0 kerentanan. Tag `v1.1.0` dipindahkan ke commit hijau `b3933c6` supaya rilis tidak memuat image yang rentan.
3. **Worker memakai image `order-api`.** Service `worker` tidak lagi membangun image sendiri (menghindari bentrok tag saat build) sehingga rollback `IMAGE_TAG` konsisten untuk `api`, `worker`, dan `frontend`.
4. **Panel memori cAdvisor.** Di WSL, cAdvisor tidak memberi label nama kontainer sehingga panel per-kontainer kosong. Panel diganti menjadi total memori host (`container_memory_working_set_bytes{id="/"}`). Di server Linux biasa, panel per-kontainer dapat dikembalikan.
5. **Pemulihan image yang rusak.** Setelah laptop dimatikan paksa, image `postgres:16-alpine` rusak (`exec format error`). Pemulihan: `docker rmi -f postgres:16-alpine` lalu `docker pull`. Data volume tidak terpengaruh.
6. **Rahasia notifikasi.** URL webhook Discord dan token bot Telegram hanya disimpan di `deployments/monitoring/secrets/` (diabaikan git). Rotasi segera bila terpapar: hapus dan buat ulang webhook, atau `/revoke` di BotFather, lalu `docker compose restart alertmanager`.
7. **Produksi.** Endpoint `cpu-stress` hanya aktif bila `ENABLE_DIAGNOSTICS=true` dan wajib `false` di produksi. Untuk kampanye nyata, pertimbangkan batas laju (rate limit) dan skala horizontal pada `api`.

### Catatan pelaksanaan

Versi v1.0.0 belum ada di repositori kelompok, sehingga dibuat sebagai baseline terlebih dahulu (PR #7, tag `v1.0.0`) agar ada target rollback. Setelah itu fitur metadata rilis (PR #9) dan perbaikan CVE (PR #10) menghasilkan `v1.1.0`.
