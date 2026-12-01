# Puesta en marcha en Debian

Decisiones y motivos: [ADR-0005](../docs/adr/0005-despliegue.md) (propuesto, en la [PR #17](https://github.com/zergiales/scout_nadino/pull/17)).

> **No abras los puertos del router hasta cumplir todo el punto 10 del ADR-0005** y tener la aprobación de Sergio. Estos pasos se han probado en el CI (Ubuntu), **no en un servidor Debian**.

## Qué hay aquí

| Fichero | Para qué |
|---|---|
| `compose.prod.yaml` | Producción: `caddy`, `web`, `auth-service` y `postgres` |
| `Caddyfile` | Entrada: HTTPS, reparto de rutas y cabeceras |
| `.env.example` | Dominio, imágenes y carpetas. Sin secretos |
| `compose.build.yaml` | Construye las imágenes desde el repositorio |
| `postgres/10-nadino.sh` | Crea el rol y la base de datos del servicio |
| `pruebas/` | Comprobaciones del workflow «Imágenes y Compose» |

El `compose.yaml` de `backend/auth-service/` es solo para desarrollar.

## 1. Preparar el servidor

Instala Docker Engine con el complemento Compose siguiendo la [guía oficial para Debian](https://docs.docker.com/engine/install/debian/) (hace falta Engine 25 o posterior) y comprueba que arranca solo: `sudo systemctl enable docker`.

Copia a `/srv/nadino/app` estos ficheros, con la misma estructura: `compose.prod.yaml`, `Caddyfile`, `.env.example` y `postgres/10-nadino.sh` (legible por todos: `chmod 755 postgres postgres/10-nadino.sh`).

## 2. Carpetas y secretos

```bash
sudo install -d -m 700 /srv/nadino/secretos
sudo install -d -m 700 -o 10001 -g 10001 /srv/nadino/caddy
for clave in clave_postgres clave_auth; do
  openssl rand -hex 32 | sudo tee /srv/nadino/secretos/$clave > /dev/null
  sudo chown root:10100 /srv/nadino/secretos/$clave
  sudo chmod 440 /srv/nadino/secretos/$clave
done
```

| Fichero | Contraseña de | La leen |
|---|---|---|
| `clave_postgres` | `postgres`, superusuario: solo para administrar | `postgres` |
| `clave_auth` | `nadino`, el rol sin privilegios del servicio | `postgres` y `auth-service` |

- `10001` es el usuario de `caddy`, `web` y `auth-service` dentro de los contenedores; `postgres` usa el `999`. El grupo `10100` solo sirve para leer los secretos. No hace falta crearlos en Debian.
- Guarda una copia de las contraseñas en el gestor de contraseñas.
- PostgreSQL **solo usa estos ficheros y `10-nadino.sh` la primera vez**, con la base de datos vacía. Para cambiar una contraseña después hay que cambiarla también dentro (`ALTER USER … PASSWORD …`).
- Si ese primer arranque falla, la base queda a medias: corrige la causa, borra el volumen `nadino_datos-postgres` (solo entonces, que aún no tiene datos) y vuelve a arrancar.

## 3. Imágenes

Todavía no se publican en `ghcr.io`, y el servidor no compila (ADR-0005). Para probar, constrúyelas en otro equipo con el repositorio y pásalas al servidor:

```bash
cd despliegue
cp .env.example .env
docker compose -f compose.prod.yaml -f compose.build.yaml build
docker save -o nadino-web.tar nadino-web:local
docker save -o nadino-auth.tar nadino-auth:local
scp nadino-web.tar nadino-auth.tar usuario@servidor:
```

En el servidor, desde la carpeta donde han llegado:

```bash
sudo docker load -i nadino-web.tar
sudo docker load -i nadino-auth.tar
```

## 4. Arrancar

En el servidor:

```bash
cd /srv/nadino/app
cp .env.example .env      # y revísalo
sudo docker compose -f compose.prod.yaml up -d --wait
sudo docker compose -f compose.prod.yaml ps
```

Todos tienen que salir `healthy`. Con `DOMINIO=localhost`, desde el propio servidor:

```bash
curl -k https://localhost/             # la web
curl -k https://localhost/api/salud    # {…"status":"UP"}
```

`-k` es porque el certificado de `localhost` es propio. Desde otro equipo no sirve: se entra por el nombre puesto en `DOMINIO`.

**Con el dominio real:** el DNS debe apuntar a casa y los puertos 80 y 443 llegar al servidor. Cambia `DOMINIO` y repite `up -d --wait`; Caddy pide el certificado solo. Los certificados quedan en `/srv/nadino/caddy`: no la borres.

## Día a día

Todos los comandos, desde `/srv/nadino/app` y con `sudo docker compose -f compose.prod.yaml …`:

| Tarea | Orden |
|---|---|
| Estado | `ps` |
| Registros | `logs --tail 100 auth-service` |
| Parar | `down` (**nunca `down -v`: borra la base de datos**) |
| Tras cambiar el `Caddyfile` | `up -d --force-recreate caddy` |
| Actualizar Sveltia (backoffice) | La versión está en `backoffice/index.html` **y en el `Caddyfile`**: hay que copiar el nuevo a la vez que se actualiza `web` |
| Actualizar o volver atrás la web o el servicio | cambiar la imagen en `.env` y `up -d --wait` |

Los contenedores vuelven solos tras reiniciar el servidor.

**Si cae el backend**, la web sigue respondiendo y `/api/salud` devuelve 502 (servicio parado) o 503 (sin base de datos). Docker marca un contenedor como `unhealthy`, pero **no lo reinicia**; solo reinicia los que se cierran. El aviso desde fuera de casa está por decidir.

Cada servicio tiene un tope de memoria y de procesos (`mem_limit`, `pids_limit`). Son estimaciones: si un contenedor se reinicia solo, mira `docker inspect` por si ha sido por memoria (`OOMKilled`).

## Actualizar las imágenes base

Van fijadas con etiqueta y huella en los dos `Dockerfile` y en `compose.prod.yaml`. Cada mes, mira la versión nueva y su huella, cambia las dos a la vez y abre una PR: el workflow la comprueba.

```bash
docker buildx imagetools inspect caddy:2.11.9-alpine --format '{{.Manifest.Digest}}'
```

Pasar PostgreSQL a otra versión mayor (19) necesita volcar y restaurar los datos: no basta con cambiar la etiqueta.

## Pendiente

- Publicar las imágenes y actualizar `web` sola.
- Copias de seguridad cifradas y restauración probada. **Hoy no hay ninguna.**
- Límite de intentos en `/api/acceso` y `/api/preinscripcion`: lo pone `auth-service`, que aún no tiene esas rutas.
- Secretos de la GitHub App, SMTP y DNS dinámico: se añadirán igual que los dos actuales cuando se usen.
- Hasta que estén las migraciones de Flyway (DEV-13), una petición a `/api` o `/cms` que intente abrir sesión responde 500.
- `/eventos/joti-2026` sale en blanco con el código actual de `Develop`; lo arregla la [PR #9](https://github.com/zergiales/scout_nadino/pull/9). El workflow solo avisa.
- La política del backoffice solo deja ejecutar scripts de `@sveltia/cms`. Sveltia pide además a unpkg.com, cuando los necesita, `@sveltia/ui`, `@shikijs` (resaltado de código), `pdfjs-dist` (PDF) y `leaflet` (mapas): **hoy quedan bloqueados**.
- El límite de 16 KB vale también para `/cms/*`. Si `auth-service` llega a reenviar las subidas a GitHub (ADR-0004, opción 3C), habrá que subirlo.
- Probar el backoffice publicando de verdad con la política de seguridad de contenido puesta.
- Plan B sin abrir puertos (Tailscale Funnel): no está preparado.
