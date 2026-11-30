# ADR-0005: Despliegue en un servidor propio

**Estado:** Propuesto
**Fecha:** 30/11/2026 · **Reescrito:** 01/12/2026
**Deciden:** Sergio (dueño del proyecto) y el arquitecto. La aprobación del kraal está pendiente

Nada de esto está montado todavía: no hay servidor preparado, ni imágenes, ni Compose de producción.

## Contexto

Hay que alojar la web estática, el backoffice, `auth-service` y PostgreSQL.

La primera versión de este documento ([PR #10](https://github.com/zergiales/scout_nadino/pull/10)) proponía la web en Cloudflare Pages y el backend en un VPS. **Sergio ha decidido el 01/12/2026:**

- Nada de Cloudflare Pages.
- Cero cuotas.
- Todo en un servidor Debian propio, con Docker Compose, en su casa, con fibra Movistar y accesible desde internet.
- `auth-service` se desarrolla ya, sin esperar al kraal.

Este ADR fija cómo se hace. Lo marcado **(sin verificar)** no se ha comprobado en documentación oficial ni probado.

## Decisión

### 1. Arquitectura: un solo dominio

```
internet ─▶ router Movistar (TCP 80 y 443) ─▶ servidor Debian
                                              docker compose
                                              ├─ caddy          único con puertos publicados
                                              │    ├─ /api/*, /cms/*  ─▶ auth-service
                                              │    └─ el resto        ─▶ web
                                              ├─ web            ficheros estáticos y backoffice
                                              ├─ auth-service   Java 25, Spring Boot 4.1
                                              └─ postgres:18    volumen persistente
```

La web, `/api` y `/cms` comparten dominio. **No hay subdominio `api.`**, en contra de lo previsto en el ADR-0004.

| | Mismo dominio (elegido) | Subdominio `api.` |
|---|---|---|
| CORS | No hace falta | CORS con credenciales |
| CSRF | [Angular manda el token solo](https://angular.dev/best-practices/security) en peticiones del mismo origen | Hay que entregarlo y mandarlo a mano |
| Cookie de sesión | Solo para ese nombre; admite el [prefijo `__Host-`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie) | Igual, pero con peticiones entre orígenes |
| DNS dinámico y certificados | Un nombre | Dos |
| Plan B con Funnel (un solo nombre) | Funciona igual | No encaja |

**En contra:** un script malicioso en la web o en el backoffice estaría en el mismo origen que la API. Un subdominio protegería poco, porque la contraseña se escribe en una página de la web. Se mitiga con una política de seguridad de contenido (CSP) en Caddy y la versión de Sveltia fijada con su hash.

Reglas:

- Caddy solo reenvía `/api/*` y `/cms/*`. `/actuator` no se publica; el estado se expone como `/api/salud`, sin detalles.
- **La web no depende del backend.** Caddy y `web` arrancan y responden aunque `auth-service` o PostgreSQL estén caídos: en el Compose no dependen de ellos.
- PostgreSQL y `auth-service` no publican puertos. [Docker se salta `ufw`](https://docs.docker.com/engine/network/packet-filtering-firewalls/) en los puertos publicados.
- `web` va en una [red `internal`](https://docs.docker.com/reference/compose-file/networks/), sin salida al exterior, que solo comparte con Caddy. PostgreSQL, igual, solo con `auth-service`.
- Caddy [ignora las cabeceras `X-Forwarded-*` que mande el cliente](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy); `auth-service` tiene que fiarse solo de las de Caddy para limitar por IP.

### 2. Acceso desde internet

**Principal: abrir TCP 80 y 443 en el router y que Caddy gestione el HTTPS.** Caddy [obtiene los certificados solo](https://caddyserver.com/docs/automatic-https) si el DNS apunta al servidor, los puertos llegan desde fuera y su directorio de datos es persistente. Si el router solo deja redirigir el 443, vale la validación TLS-ALPN; el 80 se pierde para la redirección a HTTPS.

Antes hay que comprobar:

- Que no hay CG-NAT: la IP WAN del router tiene que coincidir con la IP pública vista desde fuera. En [un hilo del foro de Movistar](https://comunidad.movistar.es/discussions/hogar/proceso-para-solicitar-exclusi%C3%B3n-de-cg-nat-y-otras-dudas/5348782), un cliente dice estar tras CG-NAT y la compañía solo menciona en público una IP fija de pago, descartada aquí. Si afecta a esta línea **(sin verificar)**.
- Que el router deja redirigir 80 y 443, que usa también para su gestión **(sin verificar en este router)**.
- Que el contrato de Movistar permite alojar un servicio **(sin verificar)**.

**Plan B: [Tailscale Funnel](https://tailscale.com/docs/features/tailscale-funnel)**, si hay CG-NAT o no se pueden abrir puertos.

- No necesita abrir puertos. El TLS termina en el servidor propio; los repetidores de Tailscale no descifran el tráfico.
- Está en beta, solo usa nombres `*.ts.net` (no `scoutsnadino.es`), solo los puertos 443, 8443 y 10000, y tiene límites de ancho de banda sin cifra publicada.
- El [plan gratuito es solo para uso no comercial](https://tailscale.com/pricing). Que un grupo scout encaje **(sin verificar)**. Requiere una cuenta nueva: la decide Sergio.
- Caddy atiende en local sin TLS propio. Cómo llega la IP del visitante **(sin verificar)**: hasta saberlo, el límite por IP no es fiable y valen los límites globales.

### 3. Dominio y DNS dinámico

**No se sabe quién controla el DNS de `scoutsnadino.es`.** La IP de casa se trata como dinámica. Según el caso:

| Situación | Qué se hace |
|---|---|
| El proveedor de DNS tiene API de actualización | Un actualizador en el servidor mantiene el registro `A` |
| Se controla el dominio, pero sin API | Mover el DNS a un proveedor gratuito con API; candidato, [deSEC](https://desec.io/), que [actualiza por dynDNS dominios propios](https://desec.readthedocs.io/en/latest/dyndns/update-api.html) |
| Solo se puede añadir un registro | `www` como `CNAME` a un nombre de DNS dinámico gratuito. La web vive en `www`; el dominio sin `www` necesita una redirección del proveedor actual **(sin verificar que la haya)** |
| No hay control | Funnel (`*.ts.net`) mientras se recupera el dominio |

**Antes de tocar nada** hay que anotar todos los registros actuales. El correo del grupo depende del dominio: se conservan `MX`, SPF, DKIM y DMARC, y **si el correo está en la misma máquina que la web actual, cambiar el registro `A` puede romperlo**. No se publica registro `AAAA` mientras IPv6 no esté configurado y probado.

### 4. Cómo se actualiza la web al publicar

```
backoffice ─▶ commit en main ─▶ GitHub Actions: pruebas, build y accesibilidad
                               ─▶ si pasan, imagen en ghcr.io
servidor: tarea programada cada 5 minutos ─▶ docker compose pull web ─▶ up -d web
```

El servidor **tira** de GitHub; GitHub no entra en casa. Desde que se publica hasta que se ve pasarán varios minutos **(sin medir)**.

| Alternativa | Por qué no |
|---|---|
| Compilar en el servidor | Ejecuta en casa código del repositorio y obliga a mantener Node |
| Webhook hacia el servidor | Otro punto de entrada público y otro secreto |
| Runner propio de Actions | GitHub [desaconseja usarlos en repositorios públicos](https://docs.github.com/en/actions/reference/security/secure-use) |

**El token con el que publica el backoffice puede escribir en todo el repositorio**: [crear ramas, etiquetas y fusiones](https://docs.github.com/en/rest/authentication/permissions-required-for-github-apps) (ADR-0004). Una sesión robada podría cambiar lo que se despliega. Por eso:

- Solo `web` se actualiza sola, y únicamente desde `main` con las comprobaciones en verde. Esas comprobaciones también viven en el repositorio: no son una barrera contra quien pueda cambiar código.
- En el workflow, el paso que publica la imagen (`packages: write`) va separado del que ejecuta código del proyecto.
- El contenedor `web` va sin root, con el sistema de ficheros de solo lectura, sin capacidades, sin secretos, sin volúmenes del servidor y sin salida a internet.
- `auth-service` **no** se actualiza solo: lo hace una persona, fijando la imagen por su huella (`@sha256:…`), porque una etiqueta se puede mover.
- El Compose de producción, el `Caddyfile` y los scripts del servidor se copian a mano. El servidor nunca hace `git pull` automático.
- Si la imagen nueva no pasa su comprobación de salud, o hay que volver atrás, se fija la anterior en `.env`. Cómo se automatiza la vuelta atrás se decide al implementarlo.

**Imágenes públicas.** El [registro de contenedores de GitHub es hoy gratuito](https://docs.github.com/en/billing/concepts/product-billing/github-packages) y un [paquete público se descarga sin credenciales](https://docs.github.com/en/packages/learn-github-packages/configuring-a-packages-access-control-and-visibility), así que el servidor no guarda ningún token de GitHub para descargar. Nacen privados, hay que hacerlos públicos una vez y **no se pueden volver a hacer privados**. No pueden contener secretos. Las versiones antiguas de `web` conservan las fotos retiradas: retirar una foto incluye borrar esas versiones. Esto vale aunque el repositorio pase a privado (ADR-0003); privados, el servidor necesitaría un [token personal clásico](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry).

Para esto hace falta el CI de la [PR #9](https://github.com/zergiales/scout_nadino/pull/9) en `main`.

### 5. Preinscripciones

`POST /api/preinscripcion` en `auth-service`, que envía un correo al buzón del grupo **sin guardar nada**. Detalle en el [ADR-0002](0002-destino-de-las-preinscripciones.md).

### 6. Sin previews por PR

No habrá una URL por cada PR. Ejecutar en el servidor de casa el código de una PR sin integrar, en un repositorio público, lo expone; y mantener otro entorno no compensa. En su lugar: el CI comprueba cada PR, quien revisa ejecuta `npm run build && npm run preview`, y para enseñarla sirve el [túnel temporal](../frontend/compartir-con-tunel.md).

### 7. Estructura del repositorio

- **Sin pom padre.** `auth-service` es el único módulo Maven y hereda de `spring-boot-starter-parent`. Se añadirá cuando haya un segundo módulo.
- Un `Dockerfile` junto a cada pieza (`frontend/`, `backend/auth-service/`), multietapa y sin root.
- Producción en `despliegue/`: `compose.prod.yaml`, `Caddyfile`, `.env.example` y scripts. Sin secretos.
- `backend/auth-service/compose.yaml` sigue siendo **solo de desarrollo**.

### 8. Secretos

| Secreto | Quién lo usa |
|---|---|
| Contraseña de PostgreSQL | `postgres` y `auth-service` |
| Clave privada de la GitHub App | `auth-service` |
| Credencial SMTP del buzón | `auth-service` |
| Token del DNS dinámico | El actualizador, si lo hay |

- En una carpeta del servidor fuera del repositorio, con permisos restringidos, montados como secretos de Compose. Spring Boot los lee con [`configtree:`](https://docs.spring.io/spring-boot/reference/features/external-config.html) y PostgreSQL con [`POSTGRES_PASSWORD_FILE`](https://hub.docker.com/_/postgres). Hay que comprobar que el usuario sin root del contenedor puede leerlos **(sin verificar)**.
- Nunca en el repositorio, en una imagen, en `.env` versionado ni en logs. Copia en un gestor de contraseñas.
- Si se filtra uno, se revoca y se cambia.
- El volumen de PostgreSQL 18 se monta en [`/var/lib/postgresql`](https://hub.docker.com/_/postgres).

### 9. Copias de seguridad

- `pg_dump` diario, cifrado en el servidor con clave pública (por ejemplo, `age`). La clave privada no está en el servidor.
- Dos destinos: otro disco y un equipo fuera de casa que **recoja** la copia, para que el servidor no pueda borrarla.
- Retención de 30 días.
- La configuración y los secretos, aparte. La web y el contenido ya están en Git.
- Aviso si falta la copia del día.
- Restauración probada antes de abrir y cada seis meses.

### 10. Antes de exponer el servidor

Todas, sin excepción:

- [ ] Debian actualizado, con [versión admitida por Docker](https://docs.docker.com/engine/install/debian/), `unattended-upgrades` y reinicio en franja fija. Las imágenes y paquetes de Docker se actualizan a mano cada mes.
- [ ] SSH solo con clave, sin `root` y solo desde la red local. Los puertos 22 y 5432 no se redirigen.
- [ ] UPnP y la gestión remota del router desactivados; servidor aislado del resto de la casa si el router lo permite.
- [ ] Desde fuera de la red solo responden 80 y 443.
- [ ] Contenedores sin root; ninguna contraseña de ejemplo.
- [ ] HTTPS válido desde fuera, cabeceras de seguridad y CSP. HSTS sin `includeSubDomains`.
- [ ] Límite de intentos y de tamaño de petición en `/api/acceso` y `/api/preinscripcion`.
- [ ] Revisión de seguridad hecha (configuración, imágenes y puertos) y sin hallazgos graves abiertos.
- [ ] Copia y restauración probadas.
- [ ] Reinicio del servidor: todo vuelve solo.
- [ ] Aviso de caída desde fuera de casa, de la web y de `/api/salud`. Con qué servicio, **pendiente**.
- [ ] Textos legales publicados, con el responsable del tratamiento y los plazos de conservación.
- [ ] Responsable del servidor y suplente, permiso del titular de la conexión y una página con cómo apagarlo, restaurarlo y traspasarlo.

## Opciones descartadas

| Opción | Motivo |
|---|---|
| Cloudflare Pages y VPS | Decisión de Sergio: sin Cloudflare Pages y sin cuotas |
| Todo en un VPS | Cuota anual |
| Oracle Always Free, Cloud Run + Neon | No cumplen «en un servidor propio» |

El análisis de costes y límites de esas opciones está en la primera versión (PR #10).

## Consecuencias y riesgos

| Riesgo | Qué implica o cómo se reduce |
|---|---|
| Un corte de luz o de internet, o una avería, deja **toda la web** caída | Es el precio de esta decisión: antes solo habría caído el backoffice. Salida: la web es estática y se puede publicar en otro alojamiento |
| Se expone la red doméstica | Condiciones del punto 10 y aislamiento |
| Depende de una persona y de su casa | Suplente y relevo documentado; sin eso, el grupo no puede sostenerlo |
| Nadie parchea | Actualizaciones automáticas del sistema y revisión mensual |
| IP dinámica | Cortes hasta que se actualiza el DNS |
| Sin cuotas no es sin coste | Luz, equipo, disco y renovación del dominio |

Máquina orientativa **(estimado, sin medir)**: 2 núcleos de 64 bits, 4 GB de memoria (mejor 8), 40 GB de SSD, cable Ethernet y un segundo disco o equipo para copias. Conviene un SAI y que arranque sola tras un corte.

## Preguntas abiertas

1. ¿Quién controla el DNS de `scoutsnadino.es` y dónde está el correo?
2. ¿La conexión tiene IP pública o CG-NAT? ¿El router deja abrir 80 y 443?
3. ¿Qué máquina se va a usar?
4. ¿Quién es el suplente?
5. ¿Quién aloja el buzón del grupo y permite enviar por SMTP?

## Acciones

1. [ ] Responder a las preguntas abiertas.
2. [ ] Prueba del ADR-0004: GitHub App con Sveltia.
3. [ ] `Dockerfile` de la web y del servicio.
4. [ ] `despliegue/`: Compose de producción, `Caddyfile`, `.env.example`, actualización de la web, copias y restauración.
5. [ ] Workflow que publica las imágenes.
6. [ ] Preparar el servidor y cumplir el punto 10. Nada se expone ni se despliega sin la aprobación de Sergio.
