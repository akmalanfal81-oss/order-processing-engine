#!/usr/bin/env bash
# Terraform -> inventaris Ansible -> playbook, tanpa intervensi manual.
# Jalankan dari WSL/Linux:  ROOT_KEY=~/.ssh/<kunci-root> bash infra/scripts/orchestrate.sh
set -euo pipefail
INFRA="$(cd "$(dirname "$0")/.." && pwd)"
DEPLOY_KEY="${DEPLOY_KEY:-$HOME/.ssh/order_deploy_key}"

echo "==> [1/3] Terraform"
terraform -chdir="$INFRA/terraform" init -input=false
terraform -chdir="$INFRA/terraform" apply -auto-approve -input=false
IP="$(terraform -chdir="$INFRA/terraform" output -raw server_ip)"

echo "==> [2/3] Menulis inventaris dan variabel Ansible dari output Terraform"
sed "s/__SERVER_IP__/${IP}/" "$INFRA/ansible/inventory.ini.example" > "$INFRA/ansible/inventory.ini"
terraform -chdir="$INFRA/terraform" output -json public_ports | python3 -c '
import json,sys
ports=json.load(sys.stdin)
print("# Dihasilkan otomatis oleh orchestrate.sh dari output Terraform")
print("public_ports:")
for p in ports: print(f"  - {p}")'  > "$INFRA/ansible/group_vars/all/terraform.yml"
echo "frontend_port: $(terraform -chdir="$INFRA/terraform" output -raw frontend_port)" >> "$INFRA/ansible/group_vars/all/terraform.yml"

echo "==> [3/3] Ansible"
cd "$INFRA/ansible"
if ansible all -m ping -u deploy --private-key "$DEPLOY_KEY" >/dev/null 2>&1; then
  ansible-playbook site.yml -u deploy --private-key "$DEPLOY_KEY" "$@"
else
  : "${ROOT_KEY:?Bootstrap pertama butuh ROOT_KEY (kunci SSH untuk root)}"
  echo "(bootstrap pertama sebagai root)"
  ansible-playbook site.yml -u root --private-key "$ROOT_KEY" -e ansible_user=root -e ansible_ssh_private_key_file="$ROOT_KEY" "$@"
fi
