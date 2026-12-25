# Plan de trabajo del frontend

Última revisión: 01/12/2026.

## Orden

```
Sprint 0 ─ Fundaciones (bloqueante, 1 persona)
   │
   ├─▶ Bloque A ─ Páginas institucionales   (Inicio, Conócenos, Ramas)
   ├─▶ Bloque B ─ Páginas de servicio       (Preinscripción, Contacto, Legal, 404)
   ├─▶ Bloque C ─ Contenido dinámico        (Noticias, Calendario, Documentos)   ← P1
   └─▶ Bloque D ─ Contenido real (kraal)    (textos, fotos, documentos)       ← en paralelo desde el día 1
   │
   ▼
Lanzamiento MVP (A + B + D)  →  Bloque C  →  Fase 2: CMS (Sveltia, ADR-0003)  →  Fase 3: auth-service / API
```

**Se empieza por el Sprint 0** porque todo lo demás depende de él: si cada persona monta su propio header o sus propios colores, la web acaba siendo incoherente.

## Próximos pasos

En este orden. Los dos primeros no dependen de nadie más que de quien programa.

1. **Terminar el CI (0.7).** Falta el lint. Tests, build, axe y Lighthouse ya se ejecutan en cada PR y en cada push a `main` y `Develop`.
2. **Despliegue (0.8)** en el servidor propio ([ADR-0005](../adr/0005-despliegue.md)) y repositorio privado, que se queda en la cuenta personal de Sergio, sin organización del grupo ([ADR-0003](../adr/0003-cms-y-acceso-de-editores.md), enmienda 5). El despliegue desbloquea el backoffice en producción y el envío de preinscripciones.
3. **En paralelo, mientras contesta el kraal:** mover a `src/content` el texto que aún está escrito a mano y terminar el SEO (0.6).
4. **Pedir al kraal, en un solo mensaje,** todo lo de la lista «Pendiente del kraal», empezando por el buzón de las preinscripciones.

## Sprint 0 — Fundaciones (una sola persona)

Estado: **✅** hecho · **⏳** empezado, falta algo · sin marca, sin empezar.

| # | Tarea | Hecho cuando… |
|---|---|---|
| ✅ 0.1 | Generar proyecto Analog + Angular 22 en `frontend/` | `npm run build` genera las rutas prerenderizadas en `dist/analog/public/` (hoy son 13, más el 404) |
| ⏳ 0.2 | Tailwind con tokens: colores del grupo y de cada sección, tipografía, espaciados | Tokens en `src/styles.css`, nada de colores sueltos en componentes. Hechos, con tema oscuro por defecto y claro opcional. Los colores son **provisionales**, elegidos solo por contraste: faltan los oficiales (Bloque D) |
| ⏳ 0.3 | Layout: skip link, header, navegación, footer | Navegable con teclado y lector de pantalla; sin scroll horizontal a 320 px. Hecho, con un `signal` en vez del CDK para el menú móvil. **Falta comprobarlo** con lector de pantalla y a 320 px |
| ✅ 0.4 | Modelos y servicios (`core/models`, `core/services`) | Hechos `Seccion`, `Evento`, `Documento`, `Noticia`, `Album` y las páginas, con sus servicios. Ramas, eventos, documentos, noticias, álbumes y los textos de nueve páginas salen de `src/content` |
| ⏳ 0.5 | Componentes base en `shared/ui`: botón, tarjeta, encabezado de sección, imagen responsive | Con estado de foco visible y contraste ≥ 4,5:1. Existen `mapa-conexiones` y `texto-rico`; faltan los cuatro de la lista |
| ⏳ 0.6 | SEO por página: `<title>`, meta description, `lang="es"` | Cada ruta con título único. Hechos los títulos (`routeMeta`) y el `lang="es"`; faltan `core/seo`, la meta description y Open Graph |
| ⏳ 0.7 | CI: lint + build + tests + axe + Lighthouse (umbral de accesibilidad ≥ 95) | La PR falla si baja la accesibilidad. También avisa si un commit del CMS rompe el build. Hechos tests, build, axe y Lighthouse (`.github/workflows/ci.yml`); el aviso (una issue) solo funcionará cuando el workflow llegue a `main`. **Falta el lint** |
| 0.8 | Despliegue en servidor propio con Docker Compose | La web se publica sola desde `main` y se cumplen las condiciones del [ADR-0005](../adr/0005-despliegue.md) antes de exponerla. Sin preview por PR |

**Deuda consciente.** Varias páginas se adelantaron para poder ver la web funcionando. Los textos de la portada, Conócenos, Contacto, Preinscripción, Jota-Joti y los cuatro legales ya salen de `src/content/paginas` (DEV-03) y se editan desde el backoffice. **Siguen escritos en componentes** la cabecera y el pie, Ramas, Calendario, Documentos, Acceso, el 404, `mapa-conexiones` y los textos ligados al funcionamiento de cada página (ver `frontend/README.md`). Las páginas ya no llevan un aviso visible de borrador (el grupo lo quitó), y que el texto esté en `src/content` no lo hace definitivo.

## Bloques en paralelo

### Bloque A — Institucional
- [ ] **Conócenos**: hecha la estructura, con texto provisional en `content/paginas`; la presentación del kraal está pendiente
- [ ] **Inicio**: foto del grupo, las tres últimas noticias, secciones y llamadas a la acción. El resto del texto es provisional, en `content/paginas`
- [x] **Ramas**: un desplegable por rama, leído de `src/content/secciones`. Sin página de detalle (decisión en [paginas.md](paginas.md)). Faltan las edades definitivas

### Bloque B — Servicio
- [ ] **Preinscripción**: formulario accesible y validado con los datos mínimos (Enmienda 1 del ADR-0001). El canal de envío ya está decidido ([ADR-0002](../adr/0002-destino-de-las-preinscripciones.md): `auth-service` → correo), pero **está bloqueado por el endpoint, el buzón del grupo y el despliegue (0.8)**. Todavía no envía nada
- [ ] **Contacto**: dirección, correo, horario de reuniones y mapa de OpenStreetMap. Faltan las redes sociales
- [ ] **Legal**: aviso legal, privacidad, cookies y declaración de accesibilidad. Las cuatro existen con un párrafo de «estamos preparando este texto»; los textos son del Bloque D
- [x] **404**, con enlaces útiles

### Bloque C bis — Jota-Joti (adelantado)
- [ ] **Jota-Joti 2026** (`/eventos/joti-2026`): **el evento ya pasó** (16-18 de octubre de 2026). Hay que decidir si la página se queda como crónica, se retira o se prepara la de 2027. Nunca llegaron el JID del grupo ni el enlace de registro

### Bloque C — Dinámico (P1)
- [x] **Noticias**: sin página propia; las tres últimas salen en la portada, con su texto desplegable. Si no hay ninguna noticia, la sección no sale
- [x] **Calendario** (`/eventos`): lista de próximos y celebrados, separados solos por la fecha
- [x] **Documentos**: plantillas por categoría y, al final, «Fotos» con los álbumes de Google Drive

### Fase 2 — CMS ([ADR-0003](../adr/0003-cms-y-acceso-de-editores.md))
- [x] Backoffice con Sveltia en `public/backoffice/`, funcionando en local sin login
- [x] `/acceso` como puerta hacia el backoffice
- [ ] GitHub App y acceso a través de `auth-service` ([ADR-0004](../adr/0004-servicio-de-usuarios.md))
- [x] El CMS publica directamente en `main`, exento del flujo de PR ([ADR-0003](../adr/0003-cms-y-acceso-de-editores.md), enmienda 3; pendiente de aprobar por el kraal)
- [ ] **Procedimiento para retirar una foto publicada por error**: revertir el commit no basta, porque la foto sigue en el historial de Git y en las versiones antiguas de la imagen de la web
- [ ] Guía de una página para quien edita
- [ ] Imágenes dentro del texto de una noticia: el editor no obliga a describirlas

### Bloque D — Pendiente del kraal (no hace falta saber programar)
- [ ] **Buzón del grupo para las preinscripciones**, con acceso transferible. Bloquea todo el ADR-0002
- [ ] Edades definitivas de cada sección (las del plan no coinciden con las de la web antigua)
- [ ] Textos de Conócenos, cada sección, preinscripción y contacto
- [ ] Fotos **con autorización de imagen** (mínimo 1 por sección + portada)
- [ ] Logos del grupo, la asociación y la federación en SVG/PNG
- [ ] Documentos PDF actuales (autorizaciones, circulares)
- [ ] Datos legales: titular (asociación), CIF, dirección
- [ ] Colores oficiales del grupo y de cada sección
- [ ] Redes sociales
- [x] Correo del grupo (`info@scoutsnadino.es`), año de fundación (2011) y horario de reuniones (sábados de 11:30 a 13:35)

## Cómo repartir

- **Una issue por página** (plantilla «Nueva página» en `.github/ISSUE_TEMPLATE`), asignada a una persona.
- **Una rama por issue**: `feat/conocenos`, `feat/contacto`…
- **PR hacia `Develop`**: la revisa otra persona, ejecutando la web en local, y la checklist de accesibilidad debe estar completa.
- Si sois **una sola persona de desarrollo**: sigue la lista de «Próximos pasos».

## Definición de hecho (todas las páginas)

- [ ] Contenido desde `src/content`, nunca escrito a mano en el componente
- [ ] Datos a través de un servicio de `core/services`
- [ ] Un solo `<h1>` y jerarquía de encabezados correcta
- [ ] Imágenes con `alt` adecuado
- [ ] Funciona con teclado y el foco es visible
- [ ] Sin scroll horizontal a 320px; legible con zoom al 200 %
- [ ] Contraste ≥ 4,5:1 (texto) y ≥ 3:1 (componentes)
- [ ] axe sin errores; Lighthouse accesibilidad ≥ 95
- [ ] Título y meta description propios
