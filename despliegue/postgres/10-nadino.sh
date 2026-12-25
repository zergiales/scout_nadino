#!/usr/bin/env bash
# Lo ejecuta la imagen de PostgreSQL una sola vez, con el volumen vacío. Crea el
# rol con el que entra auth-service, sin privilegios de administración, y su base
# de datos. Al ser dueño de la base puede crear en ella las tablas (Flyway).
set -euo pipefail

[ -s /run/secrets/clave_auth ] || { echo "Falta la contraseña en clave_auth" >&2; exit 1; }

# La contraseña la lee psql del fichero: no pasa por la línea de órdenes.
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres <<'SQL'
\set clave `cat /run/secrets/clave_auth`
CREATE ROLE nadino LOGIN PASSWORD :'clave'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE DATABASE nadino OWNER nadino;
REVOKE ALL ON DATABASE nadino FROM PUBLIC;
SQL
