# Nginx tanpa hak root (listen 8080) agar lolos pemeriksaan misconfig Trivy (DS002).
FROM nginxinc/nginx-unprivileged:1.28-alpine
ARG APP_VERSION=dev
LABEL org.opencontainers.image.version=${APP_VERSION}
USER root
# Paket nginx pada image dasar dikunci ke versi tertentu sehingga "apk upgrade" tidak menaikkannya.
# Modul tambahan tidak dipakai, jadi dihapus untuk memperkecil permukaan serangan,
# lalu nginx dipaksa naik ke versi terbaru yang sudah ditambal (CVE high/critical).
RUN apk upgrade --no-cache \
    && apk del --no-cache nginx-module-geoip nginx-module-image-filter nginx-module-njs nginx-module-xslt \
    && apk add --no-cache --upgrade nginx
USER 101
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html /usr/share/nginx/html/index.html
EXPOSE 8080