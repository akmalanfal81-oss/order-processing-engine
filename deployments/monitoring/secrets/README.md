# Rahasia notifikasi (JANGAN di-commit)

Isi berkas berikut secara lokal. Semua berkas selain README ini diabaikan Git.

- `discord_webhook_url` : satu baris, URL Webhook Discord milikmu.
- `telegram_bot_token`  : satu baris, token bot dari @BotFather.

`TELEGRAM_CHAT_ID` ditulis di `.env` (juga tidak di-commit). Setelah mengisi,
buat berkas terbaca container: `chmod 644 deployments/monitoring/secrets/*`.
