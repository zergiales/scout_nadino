#!/usr/bin/env bash
# Levanta el Compose de producción con las imágenes ya construidas y comprueba
# healthchecks, rutas, usuarios y aislamiento. Lo usa el CI; en local necesita
# despliegue/.env con DOMINIO=localhost y las carpetas del README.
#
# Para y arranca servicios: no lanzarlo contra el servidor en uso.
set -euo pipefail
cd "$(dirname "$0")/.."

dc() { docker compose -f compose.prod.yaml "$@"; }
fallo() { echo "FALLO: $*" >&2; exit 1; }
paso() { echo; echo "== $*"; }

# Certificado propio de Caddy para «localhost»: de ahí --insecure.
pedir() { curl --silent --show-error --insecure --max-time 60 "$@"; }
codigo() { pedir --output /dev/null --write-out '%{http_code}' "$@"; }
espera() { # espera <código> <ruta> [opciones de curl]
  local esperado=$1 ruta=$2 obtenido
  shift 2
  obtenido=$(codigo "$@" "https://localhost$ruta") || true
  [ "$obtenido" = "$esperado" ] || fallo "$ruta respondió $obtenido y se esperaba $esperado"
  echo "ok  $esperado $ruta"
}

rutas_publicas=(/ /conocenos /ramas /preinscripcion /contacto /eventos /eventos/joti-2026
  /documentos /acceso /legal/aviso-legal /legal/privacidad /legal/cookies /legal/accesibilidad)

comprobar_web() {
  for ruta in "${rutas_publicas[@]}"; do espera 200 "$ruta"; done
  espera 200 /backoffice/
  espera 200 /backoffice/config.yml
}

paso "Sin backend: caddy y web arrancan solos"
dc up -d --wait --wait-timeout 90 caddy web
[ -z "$(dc ps -q auth-service postgres)" ] || fallo "caddy o web han arrancado el backend"
comprobar_web
espera 502 /api/salud

paso "Todo arriba y sano"
dc up -d --wait --wait-timeout 240
dc ps

paso "Rutas"
comprobar_web
espera 404 /no-existe
espera 404 /assets/no-existe.js
espera 308 /backoffice
espera 200 /api/salud
salud=$(pedir https://localhost/api/salud)
echo "$salud"
grep -q '"status":"UP"' <<<"$salud" || fallo "/api/salud no dice UP"
if grep -qE '"(components|details)"' <<<"$salud"; then fallo "/api/salud da detalles"; fi
# Sin sesión, Spring Security responde 401: la petición ha llegado al servicio.
# Con «Accept: application/json» no intenta abrir sesión; las tablas de sesión
# llegan con las migraciones de Flyway (DEV-13).
json=(-H 'Accept: application/json')
espera 401 /api/no-existe "${json[@]}"
espera 401 /cms/auth "${json[@]}"
# /actuator no se publica: responde la web, que no lo tiene.
espera 404 /actuator
espera 404 /actuator/health

paso "HTTP redirige a HTTPS"
redireccion=$(curl --silent --max-time 20 --output /dev/null \
  --write-out '%{http_code} %{redirect_url}' http://localhost/conocenos)
echo "$redireccion"
[ "$redireccion" = "308 https://localhost/conocenos" ] || fallo "redirección inesperada"

paso "Cabeceras"
cabeceras() { pedir --head "https://localhost$1" | tr -d '\r'; }
portada=$(cabeceras /)
echo "$portada"
for c in strict-transport-security x-content-type-options x-frame-options referrer-policy; do
  grep -qi "^$c:" <<<"$portada" || fallo "falta la cabecera $c"
done
if grep -qiE '^(server|via):' <<<"$portada"; then fallo "se anuncia el servidor"; fi
if grep -qi 'includeSubDomains' <<<"$portada"; then fallo "HSTS con includeSubDomains"; fi
for ruta in / /no-existe; do
  [ "$(cabeceras "$ruta" | grep -ci '^content-security-policy:')" = 2 ] ||
    fallo "$ruta no lleva las dos políticas (entrada y web)"
done
cabeceras /backoffice/ | grep -i '^content-security-policy:'
[ "$(cabeceras /backoffice/ | grep -ci '^content-security-policy:')" = 1 ] ||
  fallo "el backoffice debe llevar solo la política de entrada"
grep -qi '^cache-control: no-cache' <<<"$portada" || fallo "la portada se guarda en caché"
asset=$(pedir https://localhost/ | grep -oE '/assets/[A-Za-z0-9._-]+\.js' | head -n1)
[ -n "$asset" ] || fallo "la portada no carga ningún /assets/*.js"
cabeceras "$asset" | grep -qi '^cache-control:.*immutable' || fallo "$asset sin caché larga"

paso "Sin root, sin puertos de más y aislados"
for s in caddy web auth-service postgres; do
  id=$(dc ps -q "$s")
  uid=$(dc exec -T "$s" sh -c "awk '/^Uid:/ {print \$2}' /proc/1/status")
  [ "$uid" != 0 ] || fallo "$s se ejecuta como root"
  puertos=$(docker inspect -f '{{range $p, $b := .NetworkSettings.Ports}}{{if $b}}{{$p}} {{end}}{{end}}' "$id")
  echo "ok  $s uid=$uid puertos publicados: ${puertos:-ninguno}"
  if [ "$s" != caddy ] && [ -n "${puertos// /}" ]; then fallo "$s publica puertos"; fi
  # La contraseña solo llega como fichero.
  if docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$id" |
    grep -E '^(POSTGRES_PASSWORD|SPRING_DATASOURCE_PASSWORD)=' >/dev/null; then
    fallo "$s tiene la contraseña en una variable de entorno"
  fi
done
# Una red «internal» no tiene ruta por defecto.
for s in web postgres; do
  if dc exec -T "$s" sh -c "awk '\$2 == \"00000000\"' /proc/net/route | grep -q ."; then
    fallo "$s tiene ruta de salida"
  fi
  echo "ok  $s sin salida"
done
if dc exec -T web sh -c 'touch /srv/prueba' >/dev/null 2>&1; then fallo "web puede escribir en /srv"; fi
if dc exec -T web getent hosts auth-service postgres >/dev/null 2>&1; then fallo "web ve el backend"; fi
if dc exec -T caddy getent hosts postgres >/dev/null 2>&1; then fallo "caddy ve postgres"; fi

paso "Con PostgreSQL caído"
dc stop postgres
espera 503 /api/salud
comprobar_web
dc up -d --wait --wait-timeout 120 postgres

paso "Con auth-service caído, y reiniciando la web"
dc stop auth-service postgres
dc restart caddy web
dc up -d --wait --wait-timeout 90 caddy web
espera 502 /api/salud
comprobar_web

paso "Vuelve todo, con los datos de antes"
dc up -d --wait --wait-timeout 240
espera 200 /api/salud

echo
echo "Todas las comprobaciones correctas."
