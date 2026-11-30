# ADR-0005: Despliegue: qué se aloja dónde

**Estado:** Propuesto
**Fecha:** 30/11/2026
**Deciden:** el arquitecto del proyecto; el gasto, Sergio + kraal del grupo

## Contexto

Hay dos cosas que alojar y no se parecen en nada:

| Pieza | Qué es | Si se cae |
|---|---|---|
| Web pública y backoffice | HTML estático ([ADR-0001](0001-arquitectura-frontend.md)). Previsto en Cloudflare Pages ([ADR-0002](0002-destino-de-las-preinscripciones.md)), todavía sin desplegar | Las familias no ven la web |
| `auth-service` y PostgreSQL | Spring Boot 4.1 sobre Java 25 y PostgreSQL 18 ([ADR-0004](0004-servicio-de-usuarios.md)). Hoy es un esqueleto sin endpoints, sin `Dockerfile` y solo se ejecuta en local | Solo falla el acceso al backoffice |

El ADR-0004 dejó el alojamiento sin decidir y lo señaló como su riesgo principal. **No se sabe si Sergio o el grupo tienen un servidor o presupuesto**, así que este documento cubre los dos casos.

Restricciones: coste lo más cercano a 0 € salvo el dominio, voluntariado con relevo, nadie de guardia, 20-30 usuarios y pocos accesos a la semana.

Los precios y límites se consultaron el 30/11/2026. Lo marcado como **(sin verificar)** no se ha comprobado en documentación oficial. Las cifras con IVA de Hetzner son cálculo propio al 21 %. El dominio no se incluye: es igual en todas las opciones.

## Propuesta

1. **La web estática se queda en Cloudflare Pages** en cualquier caso. No comparte máquina con el backend.
2. **Con presupuesto (unos 55-105 € al año) y dos personas que se comprometan a mantenerlo:** opción A, `auth-service` y PostgreSQL con Docker Compose en un VPS en la UE.
3. **Sin presupuesto o sin esas dos personas:** **no desplegar todavía `auth-service`**. Se publica con el login de GitHub del [ADR-0003](0003-cms-y-acceso-de-editores.md), que cuesta 0 € y no añade servidor. El backend sigue en local.
4. **Si es imprescindible tener backend a 0 €:** opción D2 (Cloud Run + Neon), solo tras una prueba. No se recomienda depender de la opción D1 (Oracle).

## Resumen

| Opción | Al mes | Al año | Copias | TLS | Mantenimiento | Datos |
|---|---|---|---|---|---|---|
| **A.** Pages + VPS | 4,61-8,70 € | 55-104 € | Del proveedor + `pg_dump` externo | Pages y Caddy, automático | Sistema, Docker, aplicación | UE (backend) |
| **B.** Todo en un VPS | 4,61-8,70 € | 55-104 € | Igual que A | Caddy | Lo de A y además la web | UE |
| **C.** Equipo propio | ~1-6 € (estimado) | ~9-76 € (estimado) | Todo a mano | Caddy o túnel | Lo de A y además hardware, luz y red | En casa o en el local |
| **D1.** Oracle Always Free | 0 € | 0 € | A mano, fuera de la cuenta | Caddy | Como A | Región elegida al crear la cuenta |
| **D2.** Cloud Run + Neon | 0 € dentro de los límites | 0 € dentro de los límites | `pg_dump` programado | Gestionado | Imagen y aplicación; sin sistema operativo | Regiones UE, empresas de EE. UU. |

## Opciones consideradas

### Opción A: web estática gratuita + backend en un VPS con Docker (recomendada si hay presupuesto)

```
scoutsnadino.es      ──▶ Cloudflare Pages (web y backoffice)
api.scoutsnadino.es  ──▶ VPS en la UE
                          ├─ Caddy         (80/443, único contenedor con puertos publicados)
                          ├─ auth-service  (red interna)
                          └─ postgres:18   (red interna, volumen)
                         copia diaria cifrada ──▶ almacenamiento de otro proveedor
```

**Coste**

| Proveedor | Plan (2 vCPU, 4 GB, 40 GB) | Al mes | Al año | Nota |
|---|---|---|---|---|
| [OVHcloud](https://www.ovhcloud.com/es-es/vps/) | VPS-1 | 4,61 € con IVA (3,81 € sin) | 55 € | Precio «desde». Incluye copia diaria de las últimas 24 h. Condiciones de permanencia **(sin verificar)** |
| [Hetzner](https://www.hetzner.com/cloud/cost-optimized/) | CX23 | 7,25 € (5,99 € sin IVA, con IPv4) | 87 € | El 30/11/2026 la página lo mostraba **no disponible** |
| Hetzner con copias | CX23 + [Backups, 20 % del precio](https://docs.hetzner.com/cloud/billing/faq/) | 8,70 € | 104 € | [7 huecos de copia](https://docs.hetzner.com/cloud/servers/backups-snapshots/faq/) |

Los precios de VPS se están moviendo: Hetzner [los subió el 15/06/2026](https://www.hetzner.com/pressroom/standardization-and-price-adjustment-of-our-server-products/) para pedidos nuevos. Hay que confirmarlos en el momento de contratar. Que 4 GB basten es una estimación razonable para este servicio, **sin medir**.

**Copias de seguridad.** La copia del proveedor no es suficiente: depende de la misma cuenta y, hecha con la máquina encendida, [Hetzner no garantiza la consistencia](https://docs.hetzner.com/cloud/servers/backups-snapshots/faq/).

- `pg_dump` diario, cifrado en el servidor con clave pública (por ejemplo, `age`). La clave privada la guardan dos personas fuera del servidor.
- Destino en otro proveedor: [Cloudflare R2](https://developers.cloudflare.com/r2/pricing/) (10 GB al mes gratis; si exige método de pago, **sin verificar**) en un [bucket con jurisdicción UE](https://developers.cloudflare.com/r2/reference/data-location/). Alternativa de pago: [Hetzner Storage Box BX11](https://www.hetzner.com/storage/storage-box/), 3,20 € al mes sin IVA, con posible cuota de alta.
- Retención propuesta: 30 días, con borrado automático.
- Aviso al buzón del grupo si un día no llega la copia. Prueba de restauración cada seis meses.
- Los secretos (clave de la GitHub App, contraseña de la base de datos) van aparte, en un gestor de contraseñas del grupo. Nunca en el repositorio.

**TLS.** [Caddy obtiene y renueva los certificados solo](https://caddyserver.com/docs/automatic-https). Necesita el DNS apuntando al servidor, los puertos 80 y 443 abiertos y un volumen persistente.

**Base del servidor**

- [Debian 13](https://www.debian.org/releases/trixie/): soporte completo hasta el 09/08/2028 y LTS hasta el 30/06/2030.
- `unattended-upgrades` con reinicio automático en una franja fija.
- SSH solo con clave, sin acceso de `root`, una cuenta por persona.
- Cortafuegos: 80, 443 y SSH. Ojo: [Docker publica puertos saltándose `ufw`](https://docs.docker.com/engine/network/packet-filtering-firewalls/), así que PostgreSQL y `auth-service` **no publican puertos**, y conviene el cortafuegos del proveedor si lo ofrece.
- El `compose.yaml` actual es **solo de desarrollo** (contraseña de ejemplo y puerto publicado). Producción necesita su propio fichero.
- La imagen se construye fuera del servidor (CI) y se despliega con `docker compose pull` y `up -d`.
- Versiones: [PostgreSQL 18](https://www.postgresql.org/support/versioning/) tiene soporte hasta el 14/11/2030. El soporte abierto de [Spring Boot 4.1 acaba el 31/07/2027](https://api.spring.io/projects/spring-boot/generations) (el `pom.xml` usa 4.1.2): habrá que subir de versión más o menos cada año.

**Quién lo mantiene y relevo.** Dos personas con acceso, nunca una. Cuenta del proveedor a nombre del grupo, con su correo, 2FA y el pago desde el grupo, no desde una tarjeta personal. Un documento de operación de una página: entrar, desplegar, restaurar, dar de baja. Estimación de trabajo, **sin medir**: 1-2 horas al mes más las subidas de versión. Si nadie lo recoge en un relevo, se apaga el servidor y se vuelve al login de GitHub.

**Riesgos:** servidor sin parchear; impago de la cuota y pérdida del servidor; una sola persona que sabe cómo funciona; subidas de precio.

**Datos en la UE.** Eligiendo centro de datos en la UE. Hetzner: [el DPA se firma desde el panel](https://docs.hetzner.com/general/company-and-policy/data-protection-at-hetzner/) y los datos se quedan en la UE si se eligen Falkenstein, Núremberg o Helsinki. OVHcloud: [ofrece DPA y declara no tratar fuera de la UE o países adecuados lo alojado en una zona UE](https://www.ovhcloud.com/es-es/personal-data-protection/faq/); dónde guarda la copia incluida, **(sin verificar)**.

### Opción B: todo en un VPS

El mismo servidor de A sirve también los estáticos con Caddy.

- **Coste, TLS, copias, datos:** como A. La web ya está en Git; no necesita copia propia.
- **A favor:** un solo proveedor; web y API en la misma máquina; menos transferencias fuera de la UE.
- **En contra:** la web pública pasa a caer con el servidor, y se pierde lo que la hacía mantenerse sola. Sin CDN. Se pierden las previews por PR de Pages (tarea 0.8) y hay que montar el despliegue. Obliga a rehacer el envío de preinscripciones del ADR-0002, que usa Pages Functions. No ahorra dinero, porque Pages ya es gratis.
- **Relevo:** el peor caso es que la web entera desaparezca.

Descartada.

### Opción C: equipo propio en casa o en el local

Un mini PC o una Raspberry Pi con la misma composición de A. Se publica abriendo puertos o con [Cloudflare Tunnel](https://developers.cloudflare.com/tunnel/), que solo hace conexiones salientes y no necesita IP pública.

**Coste (estimación propia, sin verificar):** consumo supuesto de 5-15 W a 0,20 €/kWh, de 9 a 26 € al año. Un equipo nuevo, supuesto en 100-200 € y repartido en cuatro años, suma 25-50 € al año. La memoria está encareciendo estos equipos: Raspberry Pi anunció [subidas en febrero](https://www.raspberrypi.com/news/more-memory-driven-price-rises/) y [abril de 2026](https://www.raspberrypi.com/news/a-new-3gb-raspberry-pi-4-for-83-75-and-more-memory-driven-price-increases/). Con un equipo nuevo apenas se ahorra frente a un VPS.

- **Copias:** las de A, y son la única red: si falla el disco o hay un robo, no hay copia del proveedor.
- **TLS:** Caddy con puertos 80 y 443 abiertos, o el túnel. Con el túnel, el TLS del navegador termina en Cloudflare, que ve las contraseñas en tránsito **(deducido del diseño, sin verificar en su documentación)**.
- **Quién lo mantiene:** quien tenga el equipo cerca. El relevo implica mover una máquina física y una conexión. En una casa particular, el servicio del grupo depende de una persona.
- **Riesgos:** cortes de luz y de red, IP dinámica o CG-NAT y condiciones del operador **(sin verificar)**; tarjeta SD o disco que se estropea; acceso físico; un equipo expuesto en una red doméstica.
- **Datos:** no salen de España salvo lo que pase por el túnel y las copias externas. La seguridad física pasa a ser responsabilidad del grupo.

Solo tiene sentido si **ya existe** el equipo, hay un sitio estable con red y dos personas con acceso. No recomendada.

### Opción D1: Oracle Cloud Always Free (máquina virtual gratuita)

[Límites](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm): ARM con 2 OCPU y 12 GB, 200 GB de disco y 20 GB de almacenamiento de objetos. Sobra para este servicio.

El problema es que Oracle [puede recuperar las instancias inactivas](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm): si durante 7 días el percentil 95 de CPU, la red y la memoria (en ARM) quedan por debajo del 20 %. **Con 20-30 usuarios es previsible que este servicio cumpla las tres** (estimación propia).

Además ([preguntas frecuentes](https://www.oracle.com/cloud/free/faq/)): sin SLA ni soporte; las cuentas inactivas (cita 30 días o más) pueden suspenderse o cerrarse; puede no haber capacidad en la región. El alta [pide móvil y tarjeta](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier.htm). Pasar a pago por uso mantiene gratis lo que esté dentro de los límites, pero deja la cuenta expuesta a cargos; si evita la recuperación por inactividad, **(sin verificar)**.

- **Coste:** 0 €. **Copias:** las de A, siempre fuera de Oracle. **TLS:** Caddy.
- **Mantenimiento y relevo:** el mismo trabajo que A, con más probabilidad de tener que reconstruir.
- **Datos:** la instancia gratuita se crea en la región de origen de la cuenta, así que hay que elegir una de la UE al darse de alta. DPA de Oracle **(sin verificar)**.

No recomendada.

### Opción D2: Cloud Run + Neon (contenedor y PostgreSQL gestionados)

`auth-service` como contenedor que escala a cero en Google Cloud Run; la base de datos en Neon, región [Fráncfort](https://neon.com/docs/introduction/regions).

- **Límites de Cloud Run:** [2 millones de peticiones, 180.000 vCPU-segundo y 360.000 GiB-segundo al mes](https://cloud.google.com/run/pricing). Hace falta [cuenta de facturación](https://docs.cloud.google.com/free/docs/free-cloud-features): superar los límites **cobra**. El tráfico de salida gratuito es solo desde Norteamérica; desde la UE se esperan céntimos **(sin verificar)**.
- **Límites de Neon:** [1 GB y 100 CU-hora por proyecto, suspensión a los 5 minutos](https://neon.com/docs/introduction/plans), [sin tarjeta](https://neon.com/pricing). Al agotar las horas, [la base de datos queda suspendida hasta el mes siguiente](https://neon.com/faqs/free-plan-limits-and-quotas).
- **Trampa a evitar:** el ADR-0004 pide un ping contra un health que consulte PostgreSQL. Si se hace cada pocos minutos, la base no se suspende nunca: 0,25 CU durante 720 horas son 180 CU-hora, más que las 100 gratuitas (cálculo propio). El ping externo tendría que ir contra un health que no toque la base de datos. La [limpieza de sesiones de Spring Session JDBC corre cada minuto](https://docs.spring.io/spring-session/reference/configuration/jdbc.html) mientras haya una instancia con CPU: conviene espaciarla.
- **Arranque en frío:** Java y la base suspendida suman espera en el primer acceso, **sin medir**. Google publica [cómo reducirlo](https://docs.cloud.google.com/run/docs/tips/java).
- **Dominio:** el ADR-0004 exige `api.` bajo el dominio de la web. La [asignación de dominios de Cloud Run está en Preview, no recomendada para producción](https://docs.cloud.google.com/run/docs/mapping-custom-domains), y solo en algunas regiones (entre ellas `europe-west1`). La alternativa que recomienda Google, un balanceador, no entra en esos límites gratuitos **(coste sin verificar)**. Es el punto que hay que probar antes de elegir esta opción.
- **Copias:** Neon gratis solo permite [volver 6 horas atrás](https://neon.com/docs/introduction/plans). Hace falta `pg_dump` programado a otro sitio.
- **TLS:** gestionado.
- **Mantenimiento y relevo:** no hay sistema operativo que parchear, pero sí imagen y dependencias. Dos cuentas más que traspasar.
- **Riesgos:** cambios en los planes gratuitos; cargos inesperados (poner alertas de presupuesto); tres proveedores.
- **Datos:** regiones en la UE, pero Google y Neon son proveedores de fuera: DPA y mecanismo de transferencia **(sin verificar)**.

### Descartadas sin más análisis

| Servicio | Motivo |
|---|---|
| [Render gratis](https://render.com/docs/free) | La base de datos caduca a los 30 días y no tiene copias; el propio Render desaconseja usarlo en producción |
| Máquina `e2-micro` gratuita de Google | [Solo en tres regiones de EE. UU.](https://docs.cloud.google.com/free/docs/free-cloud-features) |
| Supabase gratis, como base de datos | [Pausa los proyectos con poca actividad en 7 días](https://supabase.com/docs/guides/platform/free-project-pausing) y hay que reactivarlos a mano |
| Netlify gratis, para la web | [300 créditos al mes como límite duro](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/); al agotarlos [se pausan todos los proyectos](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/) |

## La web estática

Cloudflare Pages en plan gratuito: [500 builds al mes, 20.000 ficheros por sitio y 25 MiB por fichero](https://developers.cloudflare.com/pages/platform/limits). Las Pages Functions consumen la cuota de Workers.

Cloudflare [recomienda ahora Workers para los proyectos nuevos](https://developers.cloudflare.com/pages/), también estáticos; [servir estáticos es gratis e ilimitado](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/). Como aún no se ha desplegado nada, **conviene decidir entre Pages y Workers antes de la tarea 0.8**. Este ADR no cambia el ADR-0002; las previews por PR y la función de preinscripción habría que revisarlas si se elige Workers.

Copias: el repositorio (los álbumes de Google Drive quedan fuera y son cosa aparte). TLS: gestionado por Cloudflare. Datos: el [DPA va incluido en las condiciones y las transferencias se apoyan en el Data Privacy Framework y cláusulas tipo](https://www.cloudflare.com/trust-hub/gdpr/); no es un alojamiento solo en la UE.

## Tratamiento de datos (todas las opciones)

`auth-service` guardará nombres de usuario, hashes de contraseña, sesiones, el registro de tokens emitidos y direcciones IP en los logs. No guarda datos de menores. Antes de abrirlo hace falta: identificar al responsable (datos legales pendientes del kraal), aceptar el contrato de encargado con cada proveedor, declararlos en la política de privacidad y fijar la retención de logs y copias (propuesta: 30 días). Esto no es asesoramiento legal. Si llegan inscripciones al backend, hay que revisar este ADR.

## Consecuencias de la propuesta

- **Más fácil:** la web pública sigue a 0 € y sin servidor; la opción A usa Docker estándar y se puede mover de proveedor o a un equipo propio.
- **Más difícil:** con A hay una cuota que pagar y un servidor que alguien tiene que cuidar. Sin presupuesto, los editores siguen necesitando cuenta de GitHub, que es lo que el ADR-0004 quería evitar.
- **Para el ADR-0004:** con web y API en subdominios distintos, la cookie es del mismo sitio pero las peticiones son de otro origen: hay que configurar CORS con credenciales y comprobar cómo lee Angular el token CSRF. El acceso no funcionará desde las previews en `pages.dev`, porque son otro sitio.

## Qué hay que decidir y saber antes

1. ¿Hay presupuesto anual? ¿Quién lo paga y desde qué cuenta?
2. ¿Qué dos personas lo mantienen?
3. ¿Tiene ya Sergio o el grupo un servidor, un equipo o un alojamiento (incluido el de la web actual)?
4. ¿Quién controla el DNS de `scoutsnadino.es`?
5. ¿Pages o Workers para la web?

## Acciones (si se acepta)

1. [ ] Responder a las preguntas anteriores.
2. [ ] Prueba pendiente del ADR-0004 (GitHub App con Sveltia): no necesita servidor y condiciona todo lo demás.
3. [ ] Con opción A: confirmar precio y disponibilidad, crear la cuenta del grupo y firmar el DPA.
4. [ ] `Dockerfile`, Compose de producción, Caddy y script de copia y restauración en el repositorio, sin secretos.
5. [ ] Health, ping externo y aviso de copia fallida; probar una restauración antes de abrir al kraal.
6. [ ] Documento de operación y relevo.
