#!/bin/sh
# Menyusun alertmanager.yml saat container start. Kredensial dibaca dari berkas di /secrets
# (tidak pernah masuk Git). Receiver hanya dibuat bila berkas rahasianya ada dan tidak kosong.
set -eu
CFG=/alertmanager/config.yml

{
  echo "route:"
  echo "  receiver: notif"
  echo "  group_by: [alertname]"
  echo "  group_wait: 10s"
  echo "  group_interval: 1m"
  echo "  repeat_interval: 30m"
  echo "receivers:"
  echo "  - name: notif"
} > "$CFG"

if [ -s /secrets/discord_webhook_url ]; then
  {
    echo "    discord_configs:"
    echo "      - webhook_url_file: /secrets/discord_webhook_url"
    echo "        send_resolved: true"
  } >> "$CFG"
  echo "[entrypoint] receiver Discord aktif"
else
  echo "[entrypoint] Discord dilewati (berkas discord_webhook_url kosong)"
fi

if [ -s /secrets/telegram_bot_token ] && [ -n "${TELEGRAM_CHAT_ID:-}" ]; then
  {
    echo "    telegram_configs:"
    echo "      - bot_token_file: /secrets/telegram_bot_token"
    echo "        chat_id: ${TELEGRAM_CHAT_ID}"
    echo "        send_resolved: true"
  } >> "$CFG"
  echo "[entrypoint] receiver Telegram aktif"
else
  echo "[entrypoint] Telegram dilewati (token atau TELEGRAM_CHAT_ID kosong)"
fi

exec /bin/alertmanager --config.file="$CFG" --storage.path=/alertmanager
