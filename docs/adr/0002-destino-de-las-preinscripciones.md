# ADR-0002: A dónde llegan las preinscripciones

**Estado:** Propuesto
**Fecha:** 20/10/2026 · **Revisado:** 30/11/2026
**Deciden:** Sergio + kraal del grupo

## Contexto

La [enmienda 1 del ADR-0001](0001-arquitectura-frontend.md#enmienda-1-formulario-de-preinscripción-propio-19102026) decidió que la preinscripción se hace con un formulario propio, con los datos recortados: nombre del adulto de contacto, correo, teléfono, año de nacimiento del educando y observaciones. El formulario ya está construido y validado, pero **no envía nada**: una web estática no puede recibir datos.

Falta decidir el canal. Las restricciones no son técnicas:

- **Coste 0 €** salvo el dominio.
- **Nadie vigila el sistema.** El kraal rota y no hay guardia: lo que falle en silencio, fallará en silencio durante meses.
- **Datos personales de un adulto y la edad de un menor.** Ya no viajan el nombre ni el domicilio del educando, así que el riesgo es bajo, pero no nulo: sigue siendo un dato que identifica a una familia.
- **Volumen real: decenas de preinscripciones al año**, concentradas en septiembre. Cualquier plan gratuito sobra por capacidad; el problema nunca va a ser el volumen.
- El hosting y el canal van juntos: el más simple es el del propio hosting. El hosting, Cloudflare Pages, se recoge en la enmienda 3 del [ADR-0001](0001-arquitectura-frontend.md).

## Decisión

**Opción A: formulario propio → Pages Function → Cloudflare Email Service → buzón del grupo. Sin base de datos nuestra.**

1. El formulario llama, desde un servicio de `core/services`, a una función en Cloudflare Pages.
2. La función valida los datos, comprueba **Turnstile** y un campo trampa, y envía el correo con la [API REST de Email Service](https://developers.cloudflare.com/email-service/api/send-emails/rest-api/) a **una única dirección verificada**: el buzón del grupo.
3. La función no guarda ni escribe en logs el contenido. El asunto no lleva datos personales.
4. En el dominio de envío, la [vista previa de correos](https://developers.cloudflare.com/email-service/observability/logs/) queda **desactivada**: activada, guarda el contenido unos siete días.

**Sin almacén propio no hay nada que mantener ni que purgar**, que es lo que piden la minimización y la limitación del plazo de conservación del RGPD. No significa que ningún proveedor conserve nada: ver [lo que se conserva](#datos-comprobados-30112026).

### Cambio en la revisión del 30/11/2026: Resend pasa a plan B

La primera versión elegía Resend y afirmaba que los envíos no se guardaban en ningún panel de proveedor. **Con Resend no es cierto:** [guarda los correos y sus registros 30 días, en Estados Unidos](https://resend.com/security/gdpr), y [desactivar el almacenamiento del contenido](https://resend.com/docs/knowledge-base/how-do-i-ensure-sensitive-data-isnt-stored-on-resend) es un extra de pago. Cloudflare Email Service es mejor para este caso porque:

- Enviar a [direcciones verificadas es gratis en cualquier plan](https://developers.cloudflare.com/email-service/platform/pricing/), y solo hace falta escribir al grupo.
- El contenido no se conserva salvo que se active la vista previa.
- Es un proveedor menos que declarar y mantener: Cloudflare ya aloja la web.
- En el plan gratuito [solo permite enviar a direcciones verificadas](https://developers.cloudflare.com/email-service/get-started/send-emails/): una clave filtrada no serviría para escribir a terceros.

A cambio, el envío [está en beta](https://developers.cloudflare.com/email-service/get-started/send-emails/) y [exige que el DNS del dominio lo gestione Cloudflare](https://developers.cloudflare.com/email-service/get-started/send-emails/).

### Condiciones antes de implementarlo

- [ ] El DNS de `scoutsnadino.es` puede pasar a Cloudflare sin perder el correo actual.
- [ ] **Antes de activar Email Sending, el dominio tiene un registro DMARC revisado.** Si no hay ninguno, Cloudflare [crea uno con `p=reject`](https://developers.cloudflare.com/email-service/configuration/domains/), que puede hacer que se rechace el correo legítimo del grupo.
- [ ] No activar Email Routing: [exige quitar los `MX` actuales](https://developers.cloudflare.com/email-service/configuration/domains/). Para enviar, los registros van en el subdominio `cf-bounce`.
- [ ] Prueba real: la API REST, en plan gratuito, entrega en el buzón del grupo una vez verificado. **Sin comprobar:** que la verificación y el envío funcionen sin Email Routing configurado; la documentación no lo exige, pero tampoco lo confirma.

Si alguna falla, se usa **Resend**, declarando en la política de privacidad la conservación de 30 días en Estados Unidos. La función y el formulario son los mismos; cambia la llamada de envío.

## Opciones consideradas

### Opción A: Pages Function → Cloudflare Email Service — ✅ elegida

| Dimensión | Valoración |
|---|---|
| Complejidad | Media: una función de ~30 líneas |
| Coste | 0 € |
| Mantenimiento | Bajo: nada que actualizar, nada que vaciar |
| Datos | Sin almacén propio; viven en el buzón del grupo |

**Pros:** el formulario es nuestro, accesible y ya está hecho; sin almacén que custodiar; estáticos sin medir y la función dentro del plan gratuito; un solo proveedor.
**Contras:** hay que escribir y desplegar código; envío en beta; obliga a llevar el DNS a Cloudflare; si el envío falla, la preinscripción se pierde salvo que el formulario lo diga.

### Opción A2: Pages Function → Resend — plan B

Igual que A, cambiando quién envía.

**Pros:** no obliga a mover el DNS a Cloudflare; permite elegir Irlanda como región de envío.
**Contras:** conserva los correos 30 días en Estados Unidos (la [región de envío no cambia dónde se guardan](https://resend.com/docs/dashboard/domains/regions)); un proveedor más que declarar y otra cuenta que traspasar.

### Opción B: Netlify Forms

| Dimensión | Valoración |
|---|---|
| Complejidad | Baja: un atributo en el `<form>` |
| Coste | 0 €, con una pega grave |
| Mantenimiento | Bajo, pero los datos se acumulan |
| Datos | Almacenados en el panel de Netlify |

**Pros:** lo más rápido de montar, sin escribir backend.
**Contras:** dos de peso. Los envíos **se guardan** en el panel, así que alguien tiene que entrar a borrarlos, y nadie lo hará. Y el [plan gratuito](https://www.netlify.com/pricing/) tiene **300 créditos al mes como límite duro**: al agotarlos, los proyectos de la cuenta **quedan en pausa** hasta el ciclo siguiente. Que la web se apague sola por una cuota es inaceptable cuando nadie la vigila.

### Opción C: Google Forms (enlace o incrustado)

| Dimensión | Valoración |
|---|---|
| Complejidad | Nula |
| Coste | 0 € |
| Mantenimiento | Nulo |
| Datos | En Google, indefinidamente |

**Pros:** cero código, cero despliegue, funciona mañana. Ya lo usáis para los contactos del Jota-Joti.
**Contras:** tira a la basura el formulario accesible que ya existe y nos devuelve al problema que la enmienda 1 venía a resolver: los datos acaban en un tercero, acumulados sin fecha de caducidad y fuera de nuestro control. Incrustado además mete cookies de Google en la web.

### Opción D: sin formulario (correo y teléfono)

| Dimensión | Valoración |
|---|---|
| Complejidad | Nula |
| Coste | 0 € |
| Mantenimiento | Nulo |
| Datos | Solo en el buzón |

**Pros:** imposible de romper. Es el mínimo honesto, y mejor que un formulario que no envía.
**Contras:** una familia que no sabe qué escribir no escribe. El formulario existe precisamente para que el primer contacto no dependa de redactar un correo.

## Análisis de compromisos

A y C se parecen más de lo que parece: las dos acaban en «algo externo recibe el envío». La diferencia es **qué se queda guardado y dónde**. C acumula datos de familias en Google sin que nadie decida cuándo se borran; A no monta ningún almacén y convierte el buzón del grupo en el único sitio donde existen, que es donde ya está el resto de la correspondencia del grupo.

B parece el camino cómodo y es el más arriesgado: es el único en que **la propia web puede caerse** por una cuota.

Frente a D, el coste de A es escribir treinta líneas una vez. Ese es un precio bajo por no perder a la familia que no se atreve a escribir un correo.

## Consecuencias

- **Más fácil:** la preinscripción funciona de punta a punta sin servidor propio y sin coste; el día que llegue el `auth-service` (fase 3) solo se cambia el destino dentro del servicio de `core/services`, no el formulario.
- **Más difícil:** el DNS del dominio pasa a Cloudflare y hay que guardar un token de API como secreto del proyecto.
- **Consecuencia que no es técnica, y es la que más importa:** el buzón que reciba los correos pasa a ser el lugar donde viven datos personales de familias. **Tiene que ser una cuenta del grupo, no el Gmail personal de nadie**, con acceso transferible cuando rote el kraal. Quien aloje ese buzón también trata esos datos y hay que declararlo. Si esto se hace mal, da igual lo bien elegido que esté el proveedor.
- **Datos fuera de la UE:** ninguna de las dos opciones garantiza que el tratamiento se quede en la UE. Es una condición que el kraal aprueba junto con este ADR y que tiene que figurar en la política de privacidad.
- **A revisar:** que el envío de Cloudflare salga de beta o cambie sus condiciones.

## Riesgos y cómo se mitigan

| Riesgo | Mitigación |
|---|---|
| El envío falla y la preinscripción se pierde | El formulario solo dice «enviado» si la función responde con una confirmación explícita; en cualquier otro caso muestra el correo del grupo como alternativa |
| Se agota la cuota diaria (funciones o correos) | Mismo aviso con el correo del grupo. Solo la ruta de envío invoca la función, así que la web estática no consume cuota |
| Alguien envía el formulario sin pasar por la web | La función valida el token de Turnstile en el servidor |
| Spam | Turnstile, sin *pre-clearance*, más un campo trampa oculto |
| Clave de API filtrada | Secreto del proyecto en Cloudflare, nunca en el repositorio |
| Nadie lee el buzón en septiembre | Es un acuerdo del kraal, no un problema de software. Debe quedar escrito quién lo revisa |

## Datos comprobados (30/11/2026)

Consultados en las páginas oficiales de cada proveedor. Cambian: revisarlos antes de montar el envío.

### Límites del plan gratuito

| Servicio | Límite |
|---|---|
| Pages, ficheros estáticos | [Peticiones gratuitas e ilimitadas](https://developers.cloudflare.com/pages/functions/pricing/) |
| Pages, compilación | [500 al mes, una a la vez, 20 min; 20.000 ficheros de hasta 25 MiB; 100 dominios por proyecto](https://developers.cloudflare.com/pages/platform/limits/) |
| Pages Functions | Comparten la cuota de Workers: [100.000 peticiones al día](https://developers.cloudflare.com/pages/functions/pricing/), que se reinicia a las 00:00 UTC |
| Workers | [10 ms de CPU por petición y 50 subpeticiones](https://developers.cloudflare.com/workers/platform/limits/) |
| Turnstile | [20 widgets, 10 dominios por widget, verificaciones ilimitadas](https://developers.cloudflare.com/turnstile/plans/) |
| Turnstile, token | [Caduca a los 5 minutos, es de un solo uso y hay que validarlo en el servidor](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) |
| Email Service | [Gratis solo a direcciones verificadas](https://developers.cloudflare.com/email-service/platform/pricing/). Hay un [límite diario sin cifra publicada](https://developers.cloudflare.com/email-service/platform/limits/) |
| Resend (plan B) | [3.000 correos al mes y 100 al día (UTC); cada destinatario cuenta, y los recibidos también](https://resend.com/docs/knowledge-base/account-quotas-and-limits). La página no dice qué pasa al superarlo en el plan gratuito |

### Dónde se tratan los datos y qué se conserva

| Proveedor | Situación |
|---|---|
| Cloudflare | El [DPA va incorporado al contrato de autoservicio](https://www.cloudflare.com/terms/). Transferencias con [cláusulas contractuales tipo y Data Privacy Framework](https://www.cloudflare.com/trust-hub/gdpr/). El tráfico pasa por su red mundial y parte de los metadatos y registros se procesa en EE. UU. y Europa. [Limitarlo a la UE es solo para Enterprise](https://developers.cloudflare.com/data-localization/) |
| Cloudflare Email Service | Guarda un [registro de entregas](https://developers.cloudflare.com/email-service/observability/logs/); el contenido, solo con la vista previa activada (unos 7 días). **Sin comprobar:** cuánto conserva el registro |
| Turnstile | Trata IP, huella TLS y navegador. Cloudflare es [encargado para detectar bots y responsable cuando usa esas señales para mejorar la detección](https://www.cloudflare.com/turnstile-privacy-policy/). La cookie `cf_clearance` [solo aparece con *pre-clearance*](https://developers.cloudflare.com/turnstile/get-started/pre-clearance/), que no se activa. **Sin comprobar:** que no use ningún otro almacenamiento en el navegador |
| Resend | [Datos en EE. UU., sin opción de la UE](https://resend.com/security/gdpr); [DPA en todos los planes](https://resend.com/legal/dpa), cláusulas contractuales tipo y Data Privacy Framework; correos y registros 30 días; no hay API para borrar un correo concreto (se pide a soporte). Sus [subencargados](https://resend.com/legal/subprocessors) figuran en EE. UU. |

Netlify, descartado: [300 créditos al mes como límite duro, con pausa de los proyectos](https://www.netlify.com/pricing/).

Esto recoge lo que publican los proveedores; **no es una revisión jurídica**.

## Qué se aprueba

El formulario propio sin almacén, el envío por Cloudflare al buzón del grupo con Resend como plan B, Turnstile contra el spam y que el tratamiento no quede limitado a la UE. La aprobación del kraal está pendiente.

## Acciones

1. [ ] Decidir y crear la **cuenta de correo del grupo** que recibirá las preinscripciones, con acceso transferible. Bloquea todo lo demás.
2. [x] Límites y tratamiento de datos comprobados en las páginas oficiales (30/11/2026).
3. [x] Hosting cerrado en Cloudflare Pages (enmienda 3 del ADR-0001).
4. [ ] Cumplir las [condiciones antes de implementarlo](#condiciones-antes-de-implementarlo): DNS, DMARC y prueba de envío.
5. [ ] Escribir la función de Pages y conectarla desde un servicio de `core/services`, no desde el componente.
6. [ ] Añadir Turnstile y el campo trampa.
7. [ ] Declarar Cloudflare (y Resend, si se usa) y el proveedor del buzón en la política de privacidad, con el plazo de conservación de los correos.
8. [ ] Quitar el aviso de «no envía nada» de la página de preinscripción.
