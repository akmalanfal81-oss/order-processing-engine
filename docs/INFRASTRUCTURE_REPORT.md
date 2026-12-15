# Laporan Rekayasa Infrastruktur – Kelompok 3 (Pertemuan 11)

> Kerangka. Daniel melengkapi setelah semua PR merge. Minimal 400 kata, berisi diagram, analisis, dan bukti log.

## 1. Arsitektur infrastruktur
(Tempel diagram: Terraform -> Ansible -> 5 kontainer di server 188.166.181.95)

## 2. Pembagian tanggung jawab Terraform vs Ansible
(Analisis: Terraform = volume, jaringan, port publik; Ansible = OS, hardening, Docker, .env, compose)

## 3. Bukti pengujian
### 3.1 Idempotensi (changed=0)
### 3.2 Drift healing
### 3.3 Proteksi prevent_destroy
## 4. Validasi 5 kontainer dan /healthz/ready (HTTP 200)
## 5. Kendala dan solusi
