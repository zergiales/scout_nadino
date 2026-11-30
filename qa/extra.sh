#!/usr/bin/env bash
# Comprobaciones de QA que la PR no hace. No se detiene: informa de todo.
cd "$(dirname "$0")/../despliegue"
dc() { docker compose -f compose.prod.yaml "$@"; }
r() { echo "QA $1 | $2"; }
t() { echo; echo "=== $*"; }
c() { curl -sk --max-time 60 "$@"; }
sql() { dc exec -T postgres psql -U nadino -d nadino -Atc "$1"; }
dc up -d --wait --wait-timeout 240

t "Flyway"
sql "select version, script, success from flyway_schema_history order by installed_rank"
sql "select tablename from pg_tables where schemaname='public' order by 1"

t "Peticiones que abren sesion"
for ruta in /api/no-existe /cms/auth /api/salud /login; do
  for acc in 'text/html' '*/*' 'application/json'; do
    r CODIGO "GET $ruta Accept=$acc -> $(c -o /dev/null -w '%{http_code} location=%header{location}' -H "Accept: $acc" https://localhost$ruta)"
  done
done
c -D - -o /dev/null -H 'Accept: text/html' https://localhost/cms/auth | sed -E 's/(SESSION=)[^;]+/\1<oculto>/'
r CODIGO "POST /api/no-existe -> $(c -o /dev/null -w '%{http_code}' -X POST -H 'Accept: text/html' https://localhost/api/no-existe)"
r SESIONES "filas en spring_session: $(sql 'select count(*) from spring_session')"

t "Limite de 16 KB"
head -c 20000 /dev/zero | tr '\0' a > /tmp/grande
head -c 1000000 /dev/zero | tr '\0' a > /tmp/enorme
for ruta in /api/no-existe /api/salud /cms/auth; do
  for f in grande enorme; do
    r LIMITE "POST $ruta $f -> $(c -o /dev/null -w '%{http_code}' -H 'Accept: application/json' -H 'Content-Type: text/plain' --data-binary @/tmp/$f https://localhost$ruta)"
    r LIMITE "POST $ruta $f chunked -> $(c -o /dev/null -w '%{http_code}' --http1.1 -H 'Transfer-Encoding: chunked' -H 'Accept: application/json' -H 'Content-Type: text/plain' --data-binary @/tmp/$f https://localhost$ruta)"
    r LIMITE "POST form $ruta $f -> $(c -o /dev/null -w '%{http_code}' -H 'Accept: application/json' --data-urlencode _csrf@/tmp/$f https://localhost$ruta)"
  done
done

t "Cabeceras en redireccion y errores"
echo "-- http"; curl -s -D - -o /dev/null http://localhost/
dc stop auth-service
echo "-- 502"; c -D - -o /dev/null https://localhost/api/salud
dc up -d --wait --wait-timeout 240
echo "-- 401"; c -D - -o /dev/null -H 'Accept: application/json' https://localhost/api/x
echo "-- 404 asset"; c -D - -o /dev/null https://localhost/assets/no.js

t "Endurecimiento"
for s in caddy web auth-service postgres; do
  id=$(dc ps -q $s)
  r INSPECT "$s $(docker inspect -f 'ro={{.HostConfig.ReadonlyRootfs}} capdrop={{.HostConfig.CapDrop}} capadd={{.HostConfig.CapAdd}} secopt={{.HostConfig.SecurityOpt}} priv={{.HostConfig.Privileged}} restart={{.HostConfig.RestartPolicy.Name}} bindings={{json .HostConfig.PortBindings}} mem={{.HostConfig.Memory}} redes={{range $k,$v := .NetworkSettings.Networks}}{{$k}} {{end}}' $id)"
  r MOUNTS "$s $(docker inspect -f '{{range .Mounts}}{{.Type}}:{{.Destination}}:rw={{.RW}} {{end}}' $id)"
  r PROC "$s $(dc exec -T $s sh -c 'for p in /proc/[0-9]*; do awk "/^(Uid|CapEff|CapBnd|NoNewPrivs):/{printf \"%s%s \",\$1,\$2} END{print \"\"}" $p/status 2>/dev/null; done | sort | uniq -c' | tr '\n' ';')"
done
echo "-- redes"; for n in nadino_frontal nadino_web nadino_datos; do docker network inspect -f '{{.Name}} internal={{.Internal}}' $n; done
echo "-- puertos en escucha en el runner"; sudo ss -ltnup | grep -E ':(80|443|5432|8080|8443|2000|2019)\b'
r GETENT "web: getent caddy auth-service (auth-service no resoluble) -> $(dc exec -T web sh -c 'getent hosts caddy auth-service >/dev/null; echo $?')"
r GETENT "web: getent caddy -> $(dc exec -T web sh -c 'getent hosts caddy >/dev/null; echo $?')"

t "Contrasena"
clave=$(sudo cat "$RUNNER_TEMP/nadino/secretos/clave_postgres")
echo "::add-mask::$clave"
for s in caddy web auth-service postgres; do
  n=$(docker inspect $(dc ps -q $s) | grep -cF "$clave"); r CLAVE "inspect $s apariciones=$n"
  n=$(dc exec -T $s sh -c 'cat /proc/1/environ | tr "\0" "\n"' 2>/dev/null | grep -cF "$clave"); r CLAVE "environ $s apariciones=$n"
  r CLAVE "$s lee el secreto: $(dc exec -T $s sh -c 'cat /run/secrets/* >/dev/null 2>&1 && echo si || echo no')"
done
r CLAVE "logs apariciones=$(dc logs --no-color | grep -cF "$clave")"
for i in nadino-web:local nadino-auth:local; do r CLAVE "history $i apariciones=$(docker history --no-trunc $i | grep -cF "$clave")"; done

t "Registros"
r LOG "contrasena generada por Spring: $(dc logs --no-color auth-service | grep -c 'Using generated security password') lineas"
dc logs --no-color auth-service | grep -E ' (ERROR|WARN) ' | sed -E 's/(password: ).*/\1<oculta>/' | cut -c1-250 | head -30
r LOG "ERROR en auth-service: $(dc logs --no-color auth-service | grep -c ' ERROR ')"

t "Contenido de las imagenes"
docker images --format '{{.Repository}}:{{.Tag}} {{.Size}}' | grep nadino
docker run --rm --entrypoint sh nadino-web:local -c 'ls -A /srv /srv/backoffice; find /srv -name ".env*" -o -name "*.map" -o -name "*.md" | head'
docker run --rm --entrypoint sh nadino-auth:local -c 'ls -A /app; id; find /app -name ".env*" -o -name compose.yaml | head'

t "Huellas de las imagenes base"
grep -rhoE '(node|caddy|eclipse-temurin|postgres):[A-Za-z0-9._-]+@sha256:[0-9a-f]{64}' ../frontend/Dockerfile ../backend/auth-service/Dockerfile compose.prod.yaml | sort -u |
while IFS=@ read -r tag dig; do
  act=$(docker buildx imagetools inspect "$tag" --format '{{.Manifest.Digest}}' 2>&1 | tr -d '"')
  r HUELLA "$tag fijada=$dig actual=$act"
done
exit 0
