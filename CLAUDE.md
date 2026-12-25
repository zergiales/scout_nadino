# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Estado del repositorio

El frontend compila a HTML estático: `npm run build` genera **13 rutas prerenderizadas**. `backend/` tiene `auth-service` (fase 3) sobre Spring Boot 4.1 y Java 25: las migraciones Flyway de las tablas del ADR-0004 (`usuario`, `emision_token`) y de las sesiones de Spring Session, y sus tests con Testcontainers. **Todavía no tiene endpoints propios**: solo el estado, que Caddy publica como `/api/salud`. `despliegue/` tiene el Compose de producción (Caddy, `web`, `auth-service` y PostgreSQL), sin desplegar.

Lo que **ya existe** en `frontend/`: el proyecto Analog con su configuración, el layout completo (`layout/header.ts` y `layout/footer.ts`, con el shell en `app.ts`), las 13 páginas prerenderizadas (portada, Conócenos, Ramas, Preinscripción, Contacto, Calendario, Jota-Joti 2026, Documentos, Acceso (puerta del backoffice) y los cuatro legales) más el 404 (`[...not-found].page.ts`, que no va en la lista de prerender), tokens **provisionales** en `src/styles.css`, dos componentes en `shared/ui/` (`mapa-conexiones` y `texto-rico`) y la capa `core/` con modelos (`Seccion`, `Evento`, `Documento`, `Noticia`, `Album` y los de `pagina.ts`) y sus servicios. Todo el contenido sale de `src/content/`: secciones, eventos, documentos, noticias, álbumes (enlaces a Google Drive que salen en Documentos) y, en `paginas/`, los textos de portada, Conócenos, Contacto, Preinscripción, Jota-Joti y los cuatro legales, que lee `PaginasService`. En esos textos, `**negrita**` y `[enlace](/ruta)` los pinta `texto-rico` (no es Markdown completo), y `{horario}` y `{anyoFundacion}` se sustituyen por los valores de `core/grupo.ts`. Siguen escritos en el componente la cabecera y el pie, Ramas, Calendario, Documentos, Acceso, el 404, `mapa-conexiones` y los textos ligados al funcionamiento de cada página: la lista al día está en la «Deuda consciente» de `docs/frontend/plan-trabajo.md`. **Las noticias no tienen página propia**: las tres últimas salen en la portada, debajo de la foto, y su texto completo se despliega dentro de la tarjeta (decisión del grupo, 25/10/2026). Si no hay ninguna noticia, la sección no sale en la portada. El **backoffice** (Sveltia CMS) está en `public/backoffice/` y es una aplicación aparte, no parte de Angular: en local se abre en `/backoffice/index.html` con `npm run dev` (en `/backoffice/` sale el 404 de Analog) y, en Chrome o Edge, «Trabajar con el repositorio local» escribe los `.md` directamente en el proyecto, sin login. Sus colecciones están en `public/backoffice/config.yml`: si cambias el frontmatter de un modelo, cambia también ahí el campo correspondiente.

Lo que **todavía no**: `core/seo`, el resto de `shared/ui/`, el login real del backoffice (lo dará `auth-service`, [ADR-0004](docs/adr/0004-servicio-de-usuarios.md)) y el despliegue: las imágenes y el Compose de producción de `despliegue/` se prueban en el CI, pero no se publican y no hay servidor montado. Antes de dar por hecho un fichero o un comando, comprueba que existe.

El idioma del proyecto es el español: documentación, commits, rutas (`/conocenos`, `/inscripcion`), nombres de modelos (`Noticia`, `Evento`, `Seccion`) y contenido. Solo los identificadores propios del framework quedan en inglés.

## Entorno

Para el backend hacen falta **Java 25** y **Docker** (arranque y tests). Maven no: se usa el wrapper.

Angular 22 exige Node `^22.22.3 || ^24.15.0 || >=26.0.0`; el proyecto se desarrolla sobre **Node 24 LTS con npm 11**. Con un Node anterior la instalación falla, así que comprueba `node -v` antes de depurar un error de dependencias.

## Comandos

### Frontend

Desde `frontend/`:

| Comando | Qué hace |
|---|---|
| `npm install` | Instala dependencias |
| `npm run dev` | Servidor de desarrollo (Vite) |
| `npm run build` | Build de producción → `dist/analog/public/` |
| `npm run preview` | Sirve ese `dist/` en `localhost:4173` (el resultado real del build) |
| `npm test -- --run` | Tests con vitest, una pasada (sin `--run` queda en modo watch) |
| `npm run lint` | ESLint sobre los `.ts` y sus plantillas, con las reglas de accesibilidad de angular-eslint |
| `npm run ng` | Angular CLI local |

Para ejecutar **un solo test**: `npm test -- --run src/app/app.spec.ts`, o `-t "<nombre del test>"` para filtrar por nombre.

`npm run dev` y `npm run ng -- serve` son equivalentes: `angular.json` enruta sus targets a los builders de Analog, así que los dos levantan el mismo Vite en el 5173. Para compilar, usa `npm run build`: el target `build` de `angular.json` declara otro `outputPath` y no está comprobado que produzca la misma salida.

El CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) pasa el lint, los tests, el build, axe (`frontend/ci/axe.mjs`, sin ninguna infracción) y Lighthouse (accesibilidad ≥ 95) en cada PR y push a `main` y `Develop`; sus herramientas de accesibilidad no están en `package.json`. El lint (`frontend/eslint.config.js`) usa las reglas recomendadas de ESLint, typescript-eslint y angular-eslint, sin reglas con información de tipos, y en las plantillas las de accesibilidad. Los specs pueden usar `any` para probar miembros `protected`; cualquier otra excepción va en la línea, con un comentario que diga por qué. En `core/services/contenido.spec.ts`, sobre el contenido real solo van comprobaciones por fichero que admitan colecciones vacías (el backoffice puede borrar y cambiar ficheros); el comportamiento se prueba con datos fijos.

Para enseñar la web sin desplegarla (build + `preview` + túnel de `cloudflared`), sigue [`docs/frontend/compartir-con-tunel.md`](docs/frontend/compartir-con-tunel.md).

### Backend

Desde `backend/auth-service/` (en Windows, `mvnw.cmd`):

| Comando | Qué hace |
|---|---|
| `./mvnw spring-boot:run` | Arranca el servicio; Spring Boot levanta el PostgreSQL de `compose.yaml` |
| `./mvnw test` | Tests, con un PostgreSQL de Testcontainers |

Para un solo test: `./mvnw test -Dtest=MigracionesTests`. Detalles en [`backend/README.md`](backend/README.md).

En cada PR que toca esas carpetas, `.github/workflows/backend.yml` ejecuta `./mvnw verify` y `.github/workflows/despliegue.yml` construye las imágenes, levanta el Compose de producción y lo comprueba con `despliegue/pruebas/` (no publica nada).

## Arquitectura

Tres fases, con la fase 1 en curso:

1. **Web pública estática** — Angular 22 + Analog prerenderizado a HTML, contenido en Markdown bajo `frontend/src/content`, servida desde un servidor Debian propio con Docker Compose, sin Cloudflare ni cuotas ([ADR-0005](docs/adr/0005-despliegue.md), propuesto; no hay nada montado todavía): Caddy delante, un contenedor `web` con los estáticos y el backoffice, y `/api` y `/cms` hacia `auth-service`, todo en un solo dominio. La puesta en marcha está en [`despliegue/README.md`](despliegue/README.md).
2. **CMS Git** sobre ese mismo Markdown, para que el kraal edite sin PRs. El ADR-0001 y el plan de trabajo dicen Decap, pero el [ADR-0003](docs/adr/0003-cms-y-acceso-de-editores.md) eligió **Sveltia** (misma `config.yml`; Decap queda de plan B).
3. **Backend** Spring Boot 4 + Java 25 (decisión del grupo, no se discute), con Maven: **un solo servicio**, `auth-service`, con los usuarios del kraal en PostgreSQL, sesión en cookie y un token de GitHub de una hora para que el backoffice publique sin que el monitor tenga cuenta de GitHub ([ADR-0004](docs/adr/0004-servicio-de-usuarios.md)). Inscripciones y área privada entrarán como módulos de ese mismo servicio. **Dónde está cada cosa:** el `pom.xml` y el `compose.yaml` (PostgreSQL de desarrollo) viven en `backend/auth-service/`. No hay pom padre en `backend/` ni se crea mientras haya un solo módulo (ADR-0004, enmienda 1). El ADR-0004 está propuesto, no aceptado, pero Sergio ha decidido desarrollar el servicio ya (01/12/2026). También recibirá las preinscripciones y las enviará por correo sin guardarlas ([ADR-0002](docs/adr/0002-destino-de-las-preinscripciones.md)).

La decisión clave que explica casi todo el diseño: **la capa de servicios de `core/services` es la única frontera con el origen de datos.** Hoy esos servicios leen Markdown de `src/content`; en la fase 3 llamarán a la API de Spring Boot con `HttpClient`. Por eso ningún componente ni página lee contenido directamente — siempre `inject(NoticiasService)` y similares. Si una página importa contenido por su cuenta, el cambio de fase deja de ser local y el diseño se rompe.

Esto es fácil de incumplir sin darse cuenta: los ejemplos de Analog llaman a `injectContentFiles()` / `injectContent()` **dentro de la página**. Aquí esas llamadas van en `core/services/contenido.ts` (`leerColeccion`), que solo usan los servicios, y la página solo inyecta el servicio. Los servicios exponen `Signal`, no arrays, para que en la fase 3 se puedan respaldar con una petición HTTP sin tocar las páginas.

**Contenido en `npm run dev`: lo mantiene al día el plugin `contenidoSiempreAlDia` de `vite.config.ts`. No lo quites.** Analog mete la lista de ficheros de `src/content` dentro de su propio módulo, que Vite servía con caché «immutable»: el navegador se quedaba con la lista vieja y, al arrancar Angular, las ramas, los eventos y las noticias desaparecían, sin ningún error. Además, un `.md` nuevo no salía hasta reiniciar. El plugin sirve esos módulos sin caché y, al crear o borrar un `.md`, rehace la lista y recarga la página. Si alguna vez el contenido sale en el HTML del servidor pero desaparece en el navegador, mira primero la caché (Ctrl+Mayús+R).

Cómo se prueba: los tests de una página le dan un servicio falso (`{ provide: SeccionesService, useValue: … }`); `core/services/contenido.spec.ts` prueba los servicios con ficheros fijos en memoria y revisa los `.md` reales. En vitest el plugin de Analog no carga la lista de ficheros, así que ese spec sustituye `injectContentFiles` con `vi.mock`.

**Textos de página: en `src/content/paginas/`, nunca en el componente.** Cada página lee su `.md` a través de `PaginasService` y su modelo de `core/models/pagina.ts`; el backoffice los edita como colección `paginas` de `config.yml`, así que un campo nuevo va en los tres sitios (modelo, servicio y `config.yml`). `pages/textos.page.spec.ts` prueba esas páginas con un servicio falso. Las páginas ya no llevan un aviso visible de borrador (el grupo lo quitó porque desentonaba): que una página parezca terminada no significa que lo esté. Los textos pendientes del kraal siguen siendo provisionales, y las cuatro páginas legales solo tienen un párrafo de «estamos preparando este texto».

Consecuencia operativa: **la web pública no depende del backend** y debe funcionar con él caído o inexistente. En la fase 1 el contacto es correo y dirección (sin formulario) y la preinscripción es un formulario propio que todavía no envía nada (enmienda 1 del ADR-0001).

Capas, de dentro a fuera: `core/` (modelos, servicios, SEO — sin UI) → `layout/` (shell con skip link, header con la navegación y el menú móvil, footer) → `shared/ui/` (componentes tontos: solo `input()`/`output()`, nunca inyectan servicios) → `pages/` (rutas por ficheros de Analog: `index.page.ts`, `[slug].page.ts`, `[...not-found].page.ts`).

### Configuración que importa

Todo vive en `frontend/vite.config.ts`:

- **`static: true`** — el build prerenderiza sin producir servidor Nitro, conforme a la decisión 5 del ADR. No lo quites: sin él el despliegue dejaría de ser estático y habría un proceso Node que mantener.
- **`prerender.routes`** — las 13 rutas actuales. **Hay que añadir cada ruta nueva aquí**, o la página existirá en desarrollo pero no se prerenderizará en el build. Es el fallo más fácil de cometer, y no da ningún error.
- **`content.highlighter: 'shiki'`** y el plugin de Tailwind.

### Decisiones de implementación que no hay que deshacer sin motivo

- **El menú móvil no usa el CDK**, sino un `signal` con `aria-expanded` y cierre con Escape. Para cinco enlaces no hace falta overlay ni foco atrapado, y evita una dependencia (enmienda la decisión 2 del ADR).
- **El mapa de Contacto es de OpenStreetMap, no de Google Maps.** El iframe de Google instala cookies: obligaría a un banner de consentimiento en todo el sitio y contradiría la página de cookies.
- **`/acceso` es una puerta, no un login** (ADR-0003, enmienda 2). El formulario valida el formato y manda al backoffice a través de `AccesoService`, que hoy dice siempre que sí; quien protege es la cuenta de GitHub del backoffice. No metas usuarios ni contraseñas en el código para «simularlo»: se leerían desde el navegador. En la fase 3 solo cambia `AccesoService`.
- **El formulario de preinscripción pide los datos mínimos** y no envía nada todavía. No añadas campos sin leer la Enmienda 1 del ADR-0001 y el [ADR-0002](docs/adr/0002-destino-de-las-preinscripciones.md), que decide el canal de envío: el recorte de datos (sin nombre del menor, sin fecha exacta, sin domicilio) es justo lo que hace defendible tener formulario propio en una web estática.
- **El tema oscuro es el de por defecto**, con botón para pasar al claro. Funciona solo redefiniendo tokens bajo `:root[data-tema='oscuro']` en `src/styles.css`, así que **nunca uses `bg-white`/`text-white`**: el fondo de tarjeta es `superficie` y el texto sobre morado es `sobre-marca` (en oscuro la marca se aclara y ese texto pasa a oscuro). Para lo que no se arregla con tokens existe la variante `oscuro:`. El script en línea de `index.html` aplica el tema guardado antes de pintar; no lo saques a un fichero aparte.
- **La navegación está en el tope de 6 elementos.** Para meter uno hay que sacar otro; la tabla manda está en `docs/frontend/paginas.md`.

El árbol de carpetas objetivo, el formato del frontmatter de cada tipo de contenido y las reglas de estilo están en [`frontend/README.md`](frontend/README.md). El razonamiento y las alternativas descartadas (SPA + backend desde el día 1, WordPress), en [`docs/adr/0001-arquitectura-frontend.md`](docs/adr/0001-arquitectura-frontend.md).

## Convenciones vinculantes

- **Componentes standalone + signals.** Sin NgModules.
- **Colores y tamaños solo desde los tokens `@theme` de `src/styles.css`.** Nada de valores sueltos como `#990000` en los componentes. Hay tokens del grupo y uno por sección (castores, lobatos, scouts, pioneros, rutas). Los valores que hay ahora son **provisionales**, elegidos solo por contraste: los oficiales del grupo siguen pendientes del kraal (tarea 0.2).
- **Accesibilidad = criterio de aceptación, no mejora posterior.** La web actual se rehace precisamente porque la auditoría encontró 14 incidencias WCAG 2.1 AA. Objetivo: WCAG 2.1 AA, axe sin errores, Lighthouse accesibilidad ≥ 95, un solo `<h1>` por página, foco visible, sin scroll horizontal a 320 px, legible con zoom 200 %, contraste ≥ 4,5:1 en texto y ≥ 3:1 en componentes. La checklist completa está en la "Definición de hecho" de [`docs/frontend/plan-trabajo.md`](docs/frontend/plan-trabajo.md) y en la plantilla de issue.
- **Datos de menores (RGPD).** Fotos de educandos solo con autorización de imagen firmada; ante la duda, fotos de grupo de espaldas o sin caras. Nunca nombres completos, colegios ni otros datos personales de educandos. Todas las imágenes con `alt` descriptivo, o `alt=""` si son decorativas.
- **Restricción de fondo:** el grupo es voluntariado con kraal rotatorio y presupuesto ≈ 0 € salvo el dominio, sin cuotas. El servidor propio ([ADR-0005](docs/adr/0005-despliegue.md)) es una decisión tomada; dentro de ella, al elegir entre opciones, prefiere la que se mantenga sola: menos dependencias, menos servidores, menos cosas que caducan.

## Qué construir y en qué orden

El Sprint 0 (fundaciones) **bloquea todo lo demás** y lo hace una sola persona. Hechas: 0.1 (proyecto), 0.3 (layout) y 0.4 (modelos y servicios). A medias: 0.2 (tokens provisionales), 0.5 (dos componentes) y 0.6 (títulos sí, meta description no). El CI (0.7) está hecho. El despliegue (0.8) está a medias: hay imágenes y Compose de producción, pero falta publicar las imágenes, preparar el servidor y las copias de seguridad. El despliegue hace falta para tener el backoffice en producción (con `auth-service`) y enviar las preinscripciones. Nada se despliega ni se expone sin la aprobación de Sergio y las condiciones del ADR-0005.

Prioridades: **P0** = MVP (Inicio, Conócenos, Ramas, Preinscripción, Contacto, los cuatro legales y el 404) · **P1** = Noticias, Eventos, Documentos · **P2** = requiere backend (área privada, formulario de contacto real). La tabla de rutas, fuente de datos de cada página y la navegación principal (máx. 6 elementos) están en [`docs/frontend/paginas.md`](docs/frontend/paginas.md).

**Datos ya confirmados** (en `core/grupo.ts`): el correo del grupo, `info@scoutsnadino.es`; el año de fundación, 2011; y el horario de reuniones, todos los sábados de 11:30 a 13:35. Lugares de campamento: Fuente la Teja, Fuente el Berro y la sierra de Gredos.

**Datos pendientes del kraal** que bloquean contenido real: colores oficiales del grupo y de cada sección, redes sociales, edades definitivas de cada sección (las del plan no coinciden con las de la web antigua), datos legales del titular, y a dónde deben llegar las preinscripciones.

## Flujo de trabajo

- **Las ramas salen de `Develop` y las PR van hacia `Develop`.** Una rama por tarea o issue (`feat/<pagina>`, `docs/…`, `chore/…`). Nada de push directo a `Develop` ni a `main`. La regla «Ramas permanentes» de GitHub impide borrar esas dos ramas y hacerles `push --force`.
- Cada PR la revisa otra persona. En las páginas, con la checklist de accesibilidad completa (plantilla «Nueva página»).
- `main` recibe `Develop` mediante una PR.
- **Excepción: el backoffice publica directamente en `main`** (`backend.branch` en `config.yml`), así que `main` puede tener contenido que `Develop` no tiene. Antes de integrar `Develop` en `main`, comprueba qué hay de más en `main` y llévalo a `Develop` con una PR.
- **No hay preview por PR** (ADR-0005, decisión 6): quien revisa ejecuta `npm run build && npm run preview`, y para enseñarla está el túnel temporal.
- Cuando exista la 0.8, cada push a `main` con el CI en verde publicará una imagen de `web` en `ghcr.io` y el servidor la descargará solo cada pocos minutos; `auth-service` se actualiza a mano.
