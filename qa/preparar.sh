#!/usr/bin/env bash
# Igual que el paso «Preparar» del workflow de la PR, con contraseñas de usar y tirar.
set -euo pipefail
base="$RUNNER_TEMP/nadino"
sudo install -d -m 700 "$base/secretos"
sudo install -d -m 700 -o 10001 -g 10001 "$base/caddy"
for clave in clave_postgres clave_auth; do
  openssl rand -hex 32 | sudo tee "$base/secretos/$clave" > /dev/null
  sudo chown root:10100 "$base/secretos/$clave"
  sudo chmod 440 "$base/secretos/$clave"
done
sed -e "s|/srv/nadino|$base|" despliegue/.env.example > despliegue/.env
