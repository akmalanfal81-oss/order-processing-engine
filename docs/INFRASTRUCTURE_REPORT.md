# Laporan Infrastruktur: order-processing-engine

Mata kuliah DevOps (MK40), Kelompok 3, S1 Teknologi Informasi, UNDIKNAS.
Penugasan Terstruktur Pertemuan 11: Infrastructure as Code dengan Terraform dan Ansible.

| Anggota | GitHub | Peran |
| --- | --- | --- |
| Akmal (ketua) | akmalanfal81-oss | Repo, Terraform, orkestrasi, eksekusi dan drill, laporan |
| Yosua | yosuatheo10-svg | Reviewer PR #1 dan #2 (lihat bagian 10) |
| Daniel | danielcilboy | Reviewer PR #3, #4, dan #5 (lihat bagian 10) |

Server target: `188.166.181.95` (DigitalOcean, Ubuntu 24.04, 1 vCPU, RAM 458 MB, disk 10 GB), disediakan dosen.

## 1. Ringkasan

Seluruh infrastruktur aplikasi `order-processing-engine` (lima container: api, worker, frontend, postgres, redis) dibangun dan dikonfigurasi dari kode. Terraform membuat sumber daya Docker yang persisten (volume PostgreSQL dan dua network), sedangkan Ansible mengeraskan server, memasang Docker Engine dan Compose v2, lalu menjalankan aplikasi dari `deployments/docker-compose.yml`. Satu skrip (`infra/scripts/orchestrate.sh`) menyambungkan keduanya. Hasil akhirnya: lima container berjalan, `/healthz/ready` mengembalikan HTTP 200, dan tiga drill (idempotensi, drift healing, `prevent_destroy`) terbukti lewat log.

## 2. Arsitektur

```mermaid
flowchart TB
  subgraph CN["Control node: WSL Ubuntu (menjangkau server lewat SSH, garis putus-putus)"]
    direction LR
    SH["orchestrate.sh"]
    TF["Terraform<br/>volume + network"]
    AN["Ansible + Vault<br/>hardening, Docker, deploy"]
    SH --> TF
    SH --> AN
  end
  U(["Pengguna / Internet"])
  subgraph SRV["Server 188.166.181.95 | UFW default deny, port publik: 22, 80, 443, 8088"]
    subgraph NF["network order_frontend"]
      FE["frontend nginx<br/>:8088 ke :80"]
    end
    API["api :3000<br/>terhubung ke kedua network"]
    subgraph NB["network order_backend (internal, tidak bisa dijangkau dari luar)"]
      WK["worker"]
      PG[("postgres :5432<br/>volume order_pg_data<br/>prevent_destroy")]
      RD["redis :6379"]
    end
  end
  CN -.-> SRV
  U -->|"HTTP 8088"| FE
  FE -->|"/api, /healthz"| API
  API --> PG
  API --> RD
  WK --> PG
  WK --> RD
```

![Diagram arsitektur infrastruktur](architecture.png)

Diagram di atas digambar dengan Mermaid (tampil otomatis di GitHub); gambar `architecture.png` di bawahnya adalah salinan statis dengan isi yang sama.

Hanya port 22, 80, 443, dan 8088 yang dibuka oleh UFW. Port 3000, 5432, dan 6379 hanya ada di jaringan Docker. Network `order_backend` bersifat `internal`, sehingga postgres, redis, dan worker tidak dapat dijangkau dari luar.

## 3. Terraform (`infra/terraform/`)

- `versions.tf`: provider `kreuzwerker/docker ~> 3.0` terhubung ke server lewat SSH.
- `variables.tf`: validasi pada `environment` (development, staging, production) dan `frontend_port` (tidak boleh 3000, 5432, 6379); `ssh_private_key_path` ditandai `sensitive`.
- `main.tf`: volume `order_pg_data` dengan `lifecycle { prevent_destroy = true }`.
- `security.tf`: daftar port publik dan internal, blok `check` agar port internal tidak pernah masuk daftar publik, serta network `order_frontend` dan `order_backend` (`internal = true`).
- `outputs.tf`: `server_ip`, `ssh_user`, `public_ports`, `internal_ports`, `frontend_port`, `volume_name`, `networks`, dibaca oleh skrip orkestrasi.
- `.terraform.lock.hcl` di-commit (checksum linux_amd64 dan windows_amd64).

## 4. Ansible (`infra/ansible/`)

- Role `hardening`: membuat user `deploy` dengan kunci publik SSH dan sudo tervalidasi `visudo`; menonaktifkan login root dan autentikasi password SSH (tervalidasi `sshd -t`, dengan handler restart); UFW membuka port dari `public_ports` dan aktif dengan default deny.
- Role `docker_runtime`: repositori resmi Docker, Docker Engine, Compose v2, `daemon.json` (rotasi log json-file 10 MB x 3) dari template Jinja2 dengan handler restart, serta user `deploy` di grup docker.
- Role `order_app`: clone repositori, render `.env` dari `env.j2` (`no_log`), jalankan `community.docker.docker_compose_v2`, lalu tunggu `/healthz/ready` = 200.
- Rahasia (`vault_db_password`, `vault_redis_password`) disimpan di `group_vars/all/vault.yml` yang dienkripsi Ansible Vault. File password vault (`.vault_pass`), `*.tfvars`, `*.tfstate`, dan folder `.terraform/` tidak masuk Git (`.gitignore`).
- Tidak ada modul `shell` atau `command`; semua langkah memakai modul deklaratif.

## 5. Integrasi (`infra/scripts/orchestrate.sh`)

Skrip menjalankan `terraform init` dan `apply`, menulis `inventory.ini` dan `group_vars/all/terraform.yml` dari output Terraform (`server_ip`, `public_ports`, `frontend_port`), lalu menjalankan `ansible-playbook`. Bootstrap pertama memakai `root` (`ROOT_KEY`), setelah hardening semua eksekusi memakai user `deploy`.

## 6. Bukti eksekusi

Semua log ada di folder `evidence/` hasil `tee` dari terminal WSL.

**Lima container sehat** (`06-docker-ps-5-containers.log`):

```
order-processing-engine-frontend-1   Up   0.0.0.0:8088->80/tcp
order-processing-engine-api-1        Up   3000/tcp
order-processing-engine-worker-1     Up
order-processing-engine-redis-1      Up (healthy)   6379/tcp
order-processing-engine-postgres-1   Up (healthy)   5432/tcp
```

**Migrasi database** (`06b-api-migration.log`): `migrasi diterapkan: 001_init.sql`, lalu `api listening on 3000`.

**Health check** (`17-healthz-final.log`): `HTTP/1.1 200 OK` dengan isi `{"status":"ready","db":"ok","redis":"ok"}`.

### Drill 1: idempotensi

Playbook dijalankan berturut-turut setelah bootstrap (`07-orchestrate-run2.log`, `08-orchestrate-run3-idempotent.log`). Keduanya menghasilkan:

```
188.166.181.95 : ok=22 changed=0 unreachable=0 failed=0 skipped=0 rescued=0 ignored=0
```

Terraform pada langkah yang sama menjawab `No changes. Your infrastructure matches the configuration.`

### Drill 2: drift healing

1. Drift dibuat manual di server: container `api` dan `frontend` dihapus lalu `docker network rm order_frontend` (`10-drift-manual-delete.log`).
2. Deteksi: `terraform plan` menampilkan `docker_network.frontend will be created` dan `Plan: 1 to add, 0 to change, 0 to destroy.` (`11-drift-plan.log`).
3. Pemulihan: `terraform apply` menghasilkan `Creation complete after 3s` dan `Apply complete! Resources: 1 added, 0 changed, 0 destroyed.` (`12-drift-apply.log`).
4. Aplikasi dipulihkan oleh Ansible: `ok=22 changed=1 failed=0` (`13-after-drift-orchestrate.log`), lalu `/healthz/ready` kembali HTTP 200 (`14-healthz-after-drift.log`).

### Drill 3: guardrail `prevent_destroy`

`terraform destroy` merencanakan penghapusan tiga resource, lalu ditolak (`15-prevent-destroy.log`):

```
Error: Instance cannot be destroyed
  on main.tf line 12:
  12: resource "docker_volume" "postgres_data" {
Resource docker_volume.postgres_data has lifecycle.prevent_destroy set, but the plan calls for this resource to be destroyed.
```

Setelah percobaan, volume `order_pg_data`, kedua network, dan kelima container tetap ada, dan `terraform plan` kembali `No changes` (`16-after-destroy-attempt.log`).

## 7. Analisis: Terraform vs Ansible

Terraform bersifat deklaratif dan menyimpan state. Ia unggul untuk sumber daya yang punya siklus hidup jelas (dibuat, diubah, dihapus) dan perlu dilindungi: volume data dan network. Dengan state, `terraform plan` dapat mendeteksi drift dan menunjukkan apa yang akan berubah sebelum apply, dan `prevent_destroy` memberi pengaman yang tidak dimiliki skrip biasa.

Ansible tidak memakai state terpisah, tetapi memeriksa keadaan nyata server pada setiap task. Ia unggul untuk konfigurasi di dalam server: paket, berkas konfigurasi, user, layanan, dan firewall. Idempotensi dicapai karena setiap modul hanya mengubah apa yang berbeda, terbukti dengan `changed=0`.

Pembagian tugas di proyek ini: Terraform memegang apa yang harus ada dan tidak boleh hilang tanpa sengaja (data PostgreSQL, jaringan), Ansible memegang apa yang berjalan dan bagaimana server dikonfigurasi. Keduanya dihubungkan lewat output Terraform sehingga port dan alamat hanya didefinisikan satu kali. Kekurangannya: Terraform tidak melihat isi server, dan Ansible tidak menyimpan riwayat sumber daya, sehingga drift pada container baru terlihat setelah playbook dijalankan, bukan lewat `plan`.

## 8. Keamanan

- Firewall default deny (UFW), hanya port yang perlu dibuka; port internal tidak pernah dipublikasikan.
- Login root dan autentikasi password SSH dinonaktifkan; akses hanya dengan kunci SSH untuk user `deploy`.
- Kredensial aplikasi dienkripsi dengan Ansible Vault; `.env` dibuat dengan izin 0600 dan `no_log`.
- Kunci SSH server, `.vault_pass`, `terraform.tfvars`, dan `tfstate` tidak ada di repositori.
- Volume PostgreSQL dilindungi `prevent_destroy`.

## 9. Penyimpangan dan catatan jujur

- **Port 8088 untuk frontend**, bukan 80. Port 80 di server sudah dipakai Nginx dari Modul 4. Daftar port publik menjadi 22, 80, 443, 8088. Setelah Modul 4 selesai, frontend dapat dipindah ke 80 dengan mengubah `frontend_port`.
- **Terraform tidak membuat droplet atau cloud firewall.** Server sudah disediakan dosen dan tidak ada token DigitalOcean. Terraform mengelola volume dan network Docker di server lewat SSH; firewall dikelola Ansible (UFW).
- **RAM sempit.** Server hanya punya 458 MB RAM; setiap container diberi batas memori dan sisa RAM tersedia sekitar 232 MB setelah semua berjalan.
- **Insiden tumpukan ganda.** Saat verifikasi ditemukan tumpukan container kedua bernama `deployments-*` (dibuat manual di server, bukan oleh Ansible) yang berbagi volume `order_pg_data` dan menahan port 8088. Tumpukan itu dihapus dengan `docker compose -p deployments down --remove-orphans` tanpa `-v`, sehingga data tidak hilang. Efek sampingnya, PostgreSQL restart dan API sempat terputus sebentar.
- **Bug orkestrasi yang ditemukan dan diperbaiki.** Pada bootstrap pertama, variabel `ansible_user=deploy` di inventory menimpa opsi `-u root`, sehingga Ansible gagal `UNREACHABLE`. Perbaikan (PR #4 dan #5): skrip memaksa `-e ansible_user=root -e ansible_ssh_private_key_file=$ROOT_KEY` pada mode bootstrap.
- **Instalasi provider Terraform manual.** Jaringan WSL tidak punya rute IPv6 sehingga `terraform init` gagal mengunduh provider; provider diunduh manual dengan `curl -4` ke folder plugin lokal, tetap diverifikasi oleh `.terraform.lock.hcl`.
- **Gangguan laptop.** Laptop mati saat run bootstrap pertama. Karena Ansible idempoten, run berikutnya menyelesaikan sisanya; bukti idempotensi diambil dari run kedua dan ketiga.
- **Kelemahan aplikasi yang teramati.** Saat PostgreSQL dimatikan, API sempat berhenti karena kesalahan koneksi pool yang tidak ditangani (`Unhandled 'error' event`), lalu dipulihkan oleh `restart: unless-stopped`. Perbaikan yang disarankan: tangani event `error` pada pool koneksi.

## 10. Git dan pembagian kerja

Riwayat `main` berisi 5 Pull Request pada `infra/` dengan merge linear (squash). Kolom reviewer mengikuti catatan review di GitHub.

| PR | Isi | Penulis | Reviewer |
| --- | --- | --- | --- |
| #1 | Modul Terraform, lock file, `orchestrate.sh` | Akmal | Yosua |
| #2 | Role `docker_runtime`, `order_app`, kerangka laporan | Akmal | Yosua |
| #3 | Role `hardening`, `site.yml`, Ansible Vault | Akmal | Daniel |
| #4 | Perbaikan bootstrap `orchestrate.sh` | Akmal | Daniel |
| #5 | Perbaikan bootstrap `orchestrate.sh` (branch `fix/orchestrate-bootstrap`) | Akmal | Daniel |

PR #4 dan #5 memuat perbaikan yang sama: #4 terbuat dari branch `feat/hardening-vault` yang sudah memuat perbaikan itu setelah #3 di-merge, sedangkan #5 dari branch `fix/orchestrate-bootstrap`. Hasil akhirnya hanya satu perubahan pada `infra/scripts/orchestrate.sh`.

Seluruh kode ditulis dan dijalankan dari laptop Akmal; Yosua dan Daniel bertugas sebagai reviewer dari akun GitHub masing-masing. Pembagian ini dicatat apa adanya.

## 11. Cara mengulang

```bash
cp infra/terraform/terraform.tfvars.example infra/terraform/terraform.tfvars   # isi server_ip, ssh_user, ssh_private_key_path
echo "<password-vault>" > infra/ansible/.vault_pass && chmod 600 infra/ansible/.vault_pass
ROOT_KEY=~/.ssh/<kunci-root> bash infra/scripts/orchestrate.sh                  # bootstrap pertama
bash infra/scripts/orchestrate.sh                                               # run berikutnya sebagai deploy
curl -i http://<ip-server>:8088/healthz/ready
```