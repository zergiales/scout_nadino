# Imagen de la web estática y el backoffice (ADR-0005). Se construye desde
# frontend/. Para actualizar una imagen base se cambian a la vez la etiqueta y
# la huella: ver despliegue/README.md.

# ---- Compilación -----------------------------------------------------------
FROM node:24.22.3-bookworm-slim@sha256:873f586f3794f52281bd039bf02c048a0be08fde619338f9941bad1eb6b34530 AS compilacion
WORKDIR /app
RUN chown node:node /app
USER node
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY --chown=node:node . .
RUN npm run build && node docker/generar-csp.mjs dist/analog/public > csp.caddy

# ---- Servidor de ficheros --------------------------------------------------
FROM caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0
# El binario oficial trae una capacidad para abrir puertos bajos y, con
# «cap_drop: ALL», Linux se niega a ejecutarlo. Copiarlo la quita; aquí se
# escucha en el 8080 y no hace falta.
RUN cp /usr/bin/caddy /tmp/caddy && mv -f /tmp/caddy /usr/bin/caddy
COPY docker/Caddyfile /etc/caddy/Caddyfile
COPY --from=compilacion /app/csp.caddy /etc/caddy/csp.caddy
COPY --from=compilacion /app/dist/analog/public /srv
# Caddy no necesita guardar nada: todo va a /tmp (el resto es de solo lectura).
ENV XDG_CONFIG_HOME=/tmp XDG_DATA_HOME=/tmp
USER 10001:10001
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --start-interval=2s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
