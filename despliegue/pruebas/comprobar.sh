#!/usr/bin/env bash
# Levanta el Compose de producción con las imágenes ya construidas y comprueba
# healthchecks, rutas, usuarios y aislamiento. Lo usa el CI; en local necesita
# despliegue/.env con DOMINIO=localhost y las carpetas del README.
#
# Para, borra y vuelve a crear contenedores y escribe en la base de datos: solo
# funciona con DOMINIO=localhost.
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

dominio=$(dc config --environment | sed -n 's/^DOMINIO=//p')
[ "$dominio" = localhost ] ||
  fallo "DOMINIO es «$dominio»: estas pruebas solo se lanzan con DOMINIO=localhost"

# La versión de Sveltia que permite la CSP es la que carga el backoffice.
sveltia=$(grep -oE '@sveltia/cms@[0-9]+\.[0-9]+\.[0-9]+' ../frontend/public/backoffice/index.html | head -n1)
[ -n "$sveltia" ] && grep -qF "https://unpkg.com/$sveltia/ " Caddyfile ||
  fallo "la versión de Sveltia del Caddyfile no es la de backoffice/index.html ($sveltia)"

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
# No hay ningún usuario: unas credenciales cualesquiera tampoco entran.
espera 401 /api/no-existe "${json[@]}" --user user:cualquiera
# /actuator no se publica: responde la web, que no lo tiene.
espera 404 /actuator
espera 404 /actuator/health

paso "HTTP redirige a HTTPS"
redireccion=$(curl --silent --max-time 20 --output /dev/null \
  --write-out '%{http_code} %{redirect_url}' http://localhost/conocenos)
echo "$redireccion"
[ "$redireccion" = "308 https://localhost/conocenos" ] || fallo "redirección inesperada"

paso "Cabeceras"
cabeceras() { # cabeceras <ruta> [opciones de curl]
  local ruta=$1
  shift
  pedir --head "$@" "https://localhost$ruta" | tr -d '\r'
}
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
# La entrada admite scripts en línea; quien los limita a sus huellas es la
# política de la imagen «web». Sin ella no queda ese límite.
cabeceras / | grep -i '^content-security-policy:' | grep -F "'sha256-" |
  grep -qvF "'unsafe-inline'" || fallo "la política de la web no limita los scripts a sus huellas"
cabeceras /backoffice/ | grep -i '^content-security-policy:'
[ "$(cabeceras /backoffice/ | grep -ci '^content-security-policy:')" = 1 ] ||
  fallo "el backoffice debe llevar solo la política de entrada"
grep -qi '^cache-control: no-cache' <<<"$portada" || fallo "la portada se guarda en caché"
asset=$(pedir https://localhost/ | grep -oE '/assets/[A-Za-z0-9._-]+\.js' | head -n1)
[ -n "$asset" ] || fallo "la portada no carga ningún /assets/*.js"
cabeceras "$asset" | grep -qi '^cache-control:.*immutable' || fallo "$asset sin caché larga"

paso "Límite de tamaño en /api y /cms"
grande=$(head -c 16385 /dev/zero | tr '\0' a)
justo=${grande%a}
for ruta in /api/no-existe /cms/auth; do
  for version in --http1.1 --http2; do
    espera 413 "$ruta" "$version" "${json[@]}" --data-binary "$grande"
  done
  # En el límite pasa al servicio, que la rechaza por no tener sesión.
  obtenido=$(codigo "${json[@]}" --data-binary "$justo" "https://localhost$ruta")
  # Sin las tablas de sesión (DEV-13), un POST puede acabar en 500.
  case $obtenido in
    401 | 403 | 500) echo "ok  $obtenido $ruta con 16384 bytes" ;;
    *) fallo "$ruta con 16384 bytes respondió $obtenido" ;;
  esac
  # Sin tamaño anunciado también se corta.
  obtenido=$(head -c 1000000 /dev/zero | codigo --http1.1 "${json[@]}" \
    --header 'Transfer-Encoding: chunked' --data-binary @- "https://localhost$ruta") || true
  echo "info $ruta, 1 MB sin tamaño anunciado: $obtenido"
done

paso "Cabeceras de seguridad en el servicio y en los errores"
comprobar_seguridad() { # comprobar_seguridad <ruta> [opciones de curl]
  local ruta=$1 h c
  shift
  h=$(cabeceras "$ruta" "$@")
  for c in strict-transport-security x-content-type-options x-frame-options referrer-policy; do
    [ "$(grep -ci "^$c:" <<<"$h")" = 1 ] || fallo "$ruta: la cabecera $c no sale una sola vez"
  done
  if grep -qiE '^(server|via):' <<<"$h"; then fallo "$ruta anuncia el servidor"; fi
  if grep -qi 'includeSubDomains' <<<"$h"; then fallo "$ruta: HSTS con includeSubDomains"; fi
  echo "ok  cabeceras en $ruta"
}
comprobar_seguridad /api/salud
comprobar_seguridad /api/no-existe "${json[@]}"
comprobar_seguridad /cms/auth "${json[@]}"

paso "Endurecimiento de los contenedores"
inspeccionar() { docker inspect -f "$2" "$(dc ps -q "$1")"; }
for s in caddy web auth-service postgres; do
  uid=$(dc exec -T "$s" sh -c "awk '/^Uid:/ {print \$2}' /proc/1/status")
  [ "$uid" != 0 ] || fallo "$s se ejecuta como root"

  # PostgreSQL es el único que escribe en su sistema de ficheros.
  esperado=true
  [ "$s" != postgres ] || esperado=false
  [ "$(inspeccionar "$s" '{{.HostConfig.ReadonlyRootfs}}')" = "$esperado" ] ||
    fallo "$s: read_only distinto de $esperado"
  [ "$(inspeccionar "$s" '{{.HostConfig.Privileged}}')" = false ] || fallo "$s es privilegiado"
  [ "$(inspeccionar "$s" '{{join .HostConfig.CapDrop " "}}')" = ALL ] || fallo "$s sin cap_drop ALL"
  anadidas=$(inspeccionar "$s" '{{join .HostConfig.CapAdd " "}}' | sed 's/CAP_//g')
  permitidas=
  [ "$s" != caddy ] || permitidas=NET_BIND_SERVICE
  [ "$anadidas" = "$permitidas" ] || fallo "$s añade capacidades: $anadidas"
  [[ $(inspeccionar "$s" '{{join .HostConfig.SecurityOpt " "}}') == *no-new-privileges:true* ]] ||
    fallo "$s sin no-new-privileges"

  memoria=$(inspeccionar "$s" '{{.HostConfig.Memory}}')
  procesos=$(inspeccionar "$s" '{{.HostConfig.PidsLimit}}')
  [[ $memoria =~ ^[1-9][0-9]*$ ]] || fallo "$s sin límite de memoria"
  [[ $procesos =~ ^[1-9][0-9]*$ ]] || fallo "$s sin límite de procesos"

  # PortBindings es lo que pide el Compose, esté o no activo el puerto.
  puertos=$(inspeccionar "$s" \
    '{{range $p, $b := .HostConfig.PortBindings}}{{range $b}}{{.HostPort}}->{{$p}} {{end}}{{end}}')
  permitidos=
  [ "$s" != caddy ] || permitidos='80->8080/tcp 443->8443/tcp '
  [ "$puertos" = "$permitidos" ] || fallo "$s publica puertos: $puertos"
  [ "$(inspeccionar "$s" '{{.HostConfig.PublishAllPorts}}')" = false ] || fallo "$s publica todos"

  # Las contraseñas solo llegan como ficheros.
  if inspeccionar "$s" '{{range .Config.Env}}{{println .}}{{end}}' |
    grep -E '^(POSTGRES_PASSWORD|SPRING_DATASOURCE_PASSWORD)=' >/dev/null; then
    fallo "$s tiene una contraseña en una variable de entorno"
  fi
  echo "ok  $s uid=$uid memoria=$memoria procesos=$procesos puertos=${puertos:-ninguno}"
done
docker stats --no-stream --format 'table {{.Name}}\t{{.MemUsage}}\t{{.PIDs}}'

paso "Aislamiento de redes"
for red in web datos; do
  [ "$(docker network inspect -f '{{.Internal}}' "nadino_$red")" = true ] ||
    fallo "la red $red no es interna"
done
# Una red «internal» no tiene ruta por defecto.
for s in web postgres; do
  rutas=$(dc exec -T "$s" cat /proc/net/route)
  [ -z "$(awk '$2 == "00000000"' <<<"$rutas")" ] || fallo "$s tiene ruta de salida"
  echo "ok  $s sin salida"
done
resuelve() { dc exec -T "$1" getent hosts "$2" >/dev/null 2>&1; }
# Cada nombre por separado. Los positivos demuestran que la prueba funciona.
for par in caddy:web caddy:auth-service web:caddy auth-service:postgres postgres:auth-service; do
  resuelve "${par%:*}" "${par#*:}" || fallo "${par%:*} no resuelve ${par#*:}"
done
for par in web:auth-service web:postgres caddy:postgres postgres:web postgres:caddy; do
  if resuelve "${par%:*}" "${par#*:}"; then fallo "${par%:*} ve ${par#*:}"; fi
  echo "ok  ${par%:*} no ve ${par#*:}"
done
if dc exec -T web sh -c 'touch /srv/prueba' >/dev/null 2>&1; then fallo "web puede escribir en /srv"; fi

paso "El servicio no entra como superusuario"
admin() { dc exec -T postgres psql -v ON_ERROR_STOP=1 -U postgres -d nadino -tAc "$1"; }
atributos=$(admin "select rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls
  from pg_roles where rolname = 'nadino'")
[ "$atributos" = 'f|f|f|f|f' ] || fallo "el rol nadino tiene privilegios: $atributos"
[ "$(admin "select count(*) from pg_auth_members m join pg_roles r on r.oid = m.member
  where r.rolname = 'nadino'")" = 0 ] || fallo "el rol nadino pertenece a otros roles"
conectados=$(admin "select string_agg(distinct usename, ',') from pg_stat_activity
  where datname = 'nadino' and application_name = 'PostgreSQL JDBC Driver'")
[ "$conectados" = nadino ] || fallo "auth-service conecta como «$conectados»"
[ "$(dc exec -T auth-service ls /run/secrets)" = spring.datasource.password ] ||
  fallo "auth-service ve más secretos que su contraseña"
echo "ok  conecta como nadino, sin privilegios"

# Con migraciones en el repositorio (DEV-13): aplicadas por «nadino» y sesiones
# funcionando.
migraciones=$(find ../backend/auth-service/src/main/resources/db/migration -name 'V*.sql' 2>/dev/null | wc -l) ||
  migraciones=0
if [ "$migraciones" -gt 0 ]; then
  paso "Migraciones de Flyway"
  aplicadas=$(admin "select count(*) from flyway_schema_history where success and version is not null")
  [ "$aplicadas" = "$migraciones" ] || fallo "aplicadas $aplicadas de $migraciones migraciones"
  [ "$(admin "select string_agg(distinct tableowner, ',') from pg_tables
    where schemaname = 'public'")" = nadino ] || fallo "hay tablas que no son de nadino"
  espera 401 /api/no-existe
  espera 401 /cms/auth
  # Con tablas de sesión, un POST sin sesión no puede dar 500.
  obtenido=$(codigo "${json[@]}" --data '{}' https://localhost/api/no-existe)
  case $obtenido in
    401 | 403) ;;
    *) fallo "un POST sin sesión respondió $obtenido" ;;
  esac
  echo "ok  $aplicadas migraciones, tablas de nadino"
else
  echo "info sin migraciones de Flyway en esta rama"
fi

paso "Con PostgreSQL caído"
dc stop postgres
espera 503 /api/salud
comprobar_seguridad /api/salud
comprobar_web
dc up -d --wait --wait-timeout 120 postgres

paso "Con auth-service caído, y reiniciando la web"
dc stop auth-service postgres
dc restart caddy web
dc up -d --wait --wait-timeout 90 caddy web
espera 502 /api/salud
comprobar_seguridad /api/salud
comprobar_web

paso "Vuelve todo"
dc up -d --wait --wait-timeout 240
espera 200 /api/salud

sin_clave_en_registro() {
  local registro
  registro=$(dc logs --no-color auth-service)
  grep -q 'Started AuthServiceApplication' <<<"$registro" || fallo "no se lee el registro del servicio"
  if grep -qi 'generated security password' <<<"$registro"; then
    fallo "auth-service escribe una contraseña generada en el registro"
  fi
  echo "ok  sin contraseña generada en el registro"
}
paso "Registro del servicio"
sin_clave_en_registro

paso "Los datos sobreviven a borrar y crear los contenedores"
como_nadino() { dc exec -T postgres psql -v ON_ERROR_STOP=1 -U nadino -d nadino -qtAc "$1"; }
certificado() { dc exec -T caddy sha256sum /data/caddy/pki/authorities/local/root.crt; }
dato="persistencia-$RANDOM$RANDOM"
como_nadino "create schema prueba_ci;
  create table prueba_ci.dato (valor text);
  insert into prueba_ci.dato values ('$dato')"
antes=$(certificado)
dc down # sin --volumes
dc up -d --wait --wait-timeout 240
leido=$(como_nadino 'select valor from prueba_ci.dato')
[ "$leido" = "$dato" ] || fallo "el dato escrito en PostgreSQL se ha perdido"
[ "$(certificado)" = "$antes" ] || fallo "Caddy ha perdido sus certificados"
como_nadino 'drop schema prueba_ci cascade'
espera 200 /api/salud
echo "ok  se conservan la base de datos y los certificados"

paso "Registro del servicio recreado"
sin_clave_en_registro

echo
echo "Todas las comprobaciones correctas."
