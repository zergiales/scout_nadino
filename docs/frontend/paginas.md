# Mapa de páginas

Prioridad: **P0** = imprescindible para lanzar (MVP) · **P1** = justo después · **P2** = cuando haya backend.

| Página | Ruta | Prioridad | Contenido | Fuente de datos |
|---|---|---|---|---|
| Inicio | `/` | P0 | Presentación breve, secciones por edades, próximos eventos (si hay), llamada a inscribirse | `content/paginas/portada.md` + servicios |
| Conócenos | `/conocenos` | P0 | Historia del grupo, método scout, kraal, asociación (Scouts de Guadalajara / MSC), dónde está el local | `content/paginas/conocenos.md` |
| Ramas | `/ramas` | P0 | Un desplegable por rama: edades, color, qué hacen, horario de reuniones. Sin página de detalle por rama | `content/secciones/*.md` |
| Preinscripción | `/preinscripcion` | P0 | Formulario propio: adulto de contacto, correo, teléfono, año de nacimiento del educando y observaciones. Más plazos, cuotas y documentación | `content/paginas/preinscripcion.md` + formulario |
| Contacto | `/contacto` | P0 | Correo, dirección del local, horario, redes sociales. Sin formulario en fase 1 | `content/paginas/contacto.md` |
| Aviso legal | `/legal/aviso-legal` | P0 | Obligatorio | `content/paginas/aviso-legal.md` |
| Privacidad | `/legal/privacidad` | P0 | Obligatorio (RGPD) | `content/paginas/privacidad.md` |
| Cookies | `/legal/cookies` | P0 | Obligatorio si hay cookies; si no, declararlo | `content/paginas/cookies.md` |
| Accesibilidad | `/legal/accesibilidad` | P0 | Declaración de accesibilidad y contacto para incidencias | `content/paginas/accesibilidad.md` |
| No encontrada | `/**` | P0 | 404 con enlaces útiles | — |
| Noticias | — (sección de `/`) | P1 | **Sin página propia** (decisión del grupo, 25/10/2026): las tres últimas salen en la portada, debajo de la foto, con fecha, rama y resumen; el texto completo se despliega dentro de la tarjeta («Leer la noticia»). Sin listado ni detalle | `content/noticias/*.md` |
| Calendario | `/eventos` | P1 | Próximos eventos y ya celebrados, en lista (no rejilla de calendario: es más accesible) | `content/eventos/*.md` |
| Jota-Joti | `/eventos/joti-2026` | P0 | Fechas, JID del grupo, cómo participar y enlaces. Una página por edición | `content/paginas/joti-2026.md` (otra edición pide además página y colección en código); en el calendario, `content/eventos/<fecha>-joti-<año>.md` |
| Documentos | `/documentos` | P1 | Autorizaciones, circulares, listas de material (PDF) y, al final, «Fotos»: enlaces a las carpetas de Google Drive de cada actividad (`content/albumes/`) | `public/documentos/` + lista en la página; fase 3: base de datos vía API |
| Acceso al backoffice | `/acceso` | P0 (puerta) / P2 (login real) | Formulario de usuario y contraseña que manda a `/backoffice/index.html` (Sveltia CMS, fuera de Angular). **Hoy no comprueba la contraseña**: protege la cuenta de GitHub que pide el backoffice. En la fase 3, `AccesoService` llamará a `auth-service` (ADR-0003, enmienda 2). `noindex` | — (fase 3: `auth-service`) |
| Área privada | `/privado/**` | P2 | Gestión para monitores, tras el login | `auth-service` + API |
| Formulario de contacto | `/contacto` | P2 | Formulario real con envío | API |

## Navegación principal (máx. 6 elementos)

Inicio · Conócenos · Ramas · Calendario · Documentos · Contacto

**Preinscripción** (que iba destacada como botón) está quitada del menú por ahora: está comentada en `layout/header.ts` porque quedaba rara. Se llega desde la portada, Ramas, Conócenos y el footer. Su hueco lo ocupa ahora **Contacto**, que volvió al menú el 05/11/2026, así que el menú está **lleno**: si Preinscripción vuelve, algo tiene que salir.

Aparte, fuera del menú y sin contar para el tope: el botón con icono **Acceso Responsables**, que lleva a `/acceso` y de ahí al backoffice. Logo, menú, tema y acceso van en una sola línea; por debajo de 1024 px el menú se pliega tras el botón «Menú».

Los enlaces legales y los que vayan apareciendo van en el **footer**. Está en el tope de 6, así que **para meter algo hay que sacar algo**: al entrar Calendario (`/eventos`), el Jota-Joti dejó su sitio y ahora se llega a él desde el calendario. Después Documentos entró en lugar de Contacto, que se quedó solo en el footer hasta que volvió al hueco libre de Preinscripción. Noticias no ocupa hueco: no es una página, sino una sección de la portada.

Para comparar, el menú de la web antigua tenía 8 entradas: Inicio · Joti 2025 · Pre-Inscripción · Conócenos · Descargas · Contacto · Calendario · Downloads. `Downloads` era un duplicado de `Descargas`, y un evento de un año concreto no debería ocupar un hueco permanente.

## Dónde está el grupo

Parroquia de la Santa Cruz, Av. de la Constitución 1, 19200 Azuqueca de Henares (Guadalajara). Coordenadas `40.564693, -3.267574`, sacadas del mapa de la web antigua.

El **correo del grupo** es `info@scoutsnadino.es` (confirmado el 25/10/2026): sale como texto y enlace en Contacto y en el pie, no como imagen. El **horario de reuniones** es todos los sábados de 11:30 a 13:35 (confirmado el 01/11/2026, en `core/grupo.ts`). Faltan todavía las redes sociales.

## Secciones (confirmar nombres y edades con el kraal)

**Aviso:** las edades de abajo **no coinciden** con lo que dice el formulario de la web antigua, que habla de «Exploradores y Pioneros (12 a 17)» y «Castores y Lobatos (6 a 11)». Hay que resolverlo antes de publicar la portada y las páginas de sección, porque aparecen en las dos.

| Slug | Nombre | Edades orientativas |
|---|---|---|
| `castores` | Castores | 6–8 |
| `lobatos` | Lobatos | 8–11 |
| `scouts` | Scouts / Exploradores | 11–14 |
| `pioneros` | Pioneros | 14–17 |
| `rutas` | Rutas | 17–21 |

## Reglas de contenido

- **Fotos de menores solo con autorización de imagen firmada.** Ante la duda, fotos de grupo de espaldas o sin caras.
- Todas las imágenes con `alt` descriptivo (o `alt=""` si son decorativas).
- Nada de datos personales de educandos (nombres completos, colegios, etc.).
- Fechas y textos en español; nada de restos de plantilla en inglés.
