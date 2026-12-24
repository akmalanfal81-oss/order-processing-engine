# Nginx tanpa hak root (listen 8080) agar lolos pemeriksaan misconfig Trivy (DS002).
FROM nginxinc/nginx-unprivileged:1.28-alpine
ARG APP_VERSION=dev
LABEL org.opencontainers.image.version=${APP_VERSION}
USER root
RUN apk upgrade --no-cache
USER 101
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html /usr/share/nginx/html/index.html
EXPOSE 8080
