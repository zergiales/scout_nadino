#!/usr/bin/env bash
# Sigue despliegue/README.md con las rutas del servidor, y ensaya actualizacion
# (imagen sin migraciones -> con migraciones), down/up, reinicio de Docker y vuelta atras.
set -uo pipefail
raiz=$(cd "$(dirname "$0")/.." && pwd)
r() { echo "QA $1 | $2"; }
c() { curl -sk --max-time 60 "$@"; }
estado() { c -o /dev/null -w '%{http_code}' "$@"; }
# auth-service tal como esta en la PR #18, sin las migraciones
git -C "$raiz" worktree add --detach /tmp/pr18 6df9f200ad24bb59fd18048d85d5a792148dc4ab
( cd "$raiz/despliegue" && cp .env.example .env && docker compose -f compose.prod.yaml -f compose.build.yaml build web ) || exit 1
docker build -q -t nadino-auth:local /tmp/pr18/backend/auth-service || exit 1
docker build -q -t nadino-auth:nueva "$raiz/backend/auth-service" || exit 1
# 1 y 2 del README
sudo mkdir -p /srv/nadino/app
sudo cp "$raiz"/despliegue/{compose.prod.yaml,Caddyfile,.env.example} /srv/nadino/app/
sudo install -d -m 700 /srv/nadino/secretos
sudo install -d -m 700 -o 10001 -g 10001 /srv/nadino/caddy
openssl rand -hex 32 | sudo tee /srv/nadino/secretos/clave_postgres > /dev/null
sudo chown root:10100 /srv/nadino/secretos/clave_postgres
sudo chmod 440 /srv/nadino/secretos/clave_postgres
cd /srv/nadino/app
sudo cp .env.example .env
dc() { sudo docker compose -f compose.prod.yaml "$@"; }
sql() { dc exec -T postgres psql -U nadino -d nadino -Atc "$1"; }
comprobar() {
  dc ps --format '{{.Service}} {{.Image}} {{.Status}}'
  r "$1" "/=$(estado https://localhost/) salud=$(estado https://localhost/api/salud) sesion=$(estado -H 'Accept: text/html' https://localhost/cms/auth) marca=$(sql 'select v from qa_marca' 2>&1 | head -1)"
}
dc up -d --wait --wait-timeout 300; r ARRANQUE "README, imagen sin migraciones: exit=$?"
sql "create table qa_marca(v text); insert into qa_marca values ('sigue')"
comprobar ANTES
huella() { echo | openssl s_client -connect localhost:443 -servername localhost 2>/dev/null | openssl x509 -noout -issuer 2>/dev/null; sudo sha256sum $(sudo find /srv/nadino/caddy -name root.crt) | cut -c1-16; }
r CERT "$(huella | tr '\n' ' ')"
sudo sed -i 's|^AUTH_IMAGE=.*|AUTH_IMAGE=nadino-auth:nueva|' .env
dc up -d --wait --wait-timeout 300; r ACTUALIZAR "exit=$?"
comprobar ACTUALIZADO
sql "select version, success from flyway_schema_history order by installed_rank"
dc down; dc up -d --wait --wait-timeout 300; r DOWNUP "exit=$?"
comprobar TRAS_DOWN
r CERT "$(huella | tr '\n' ' ')"
sudo systemctl restart docker
for i in $(seq 1 60); do
  [ "$(sudo docker ps --filter label=com.docker.compose.project=nadino --filter health=healthy -q | wc -l)" = 4 ] && break; sleep 5
done
r REINICIO "sanos sin intervenir=$(sudo docker ps --filter label=com.docker.compose.project=nadino --filter health=healthy -q | wc -l)/4 tras $i intentos"
comprobar TRAS_REINICIO
sudo sed -i 's|^AUTH_IMAGE=.*|AUTH_IMAGE=nadino-auth:local|' .env
dc up -d --wait --wait-timeout 300; r VUELTA_ATRAS "imagen sin migraciones sobre base migrada: exit=$?"
comprobar ATRAS
dc logs --no-color auth-service | grep -E ' ERROR ' | cut -c1-250 | head
docker version --format 'Engine {{.Server.Version}}'; docker compose version
dc down
