#!/usr/bin/env bash
# Igual que el paso «Preparar» del workflow original, con contraseña de usar y tirar.
set -euo pipefail
base="$RUNNER_TEMP/nadino"
sudo install -d -m 700 "$base/secretos"
sudo install -d -m 700 -o 10001 -g 10001 "$base/caddy"
openssl rand -hex 32 | sudo tee "$base/secretos/clave_postgres" > /dev/null
sudo chown root:10100 "$base/secretos/clave_postgres"
sudo chmod 440 "$base/secretos/clave_postgres"
sed -e "s|/srv/nadino|$base|" despliegue/.env.example > despliegue/.env
