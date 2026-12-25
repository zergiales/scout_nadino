# ADR-0002: A dónde llegan las preinscripciones

**Estado:** Propuesto
**Fecha:** 20/10/2026 · **Revisado:** 30/11/2026 y 01/12/2026
**Deciden:** Sergio + kraal del grupo (la aprobación del kraal está pendiente)

## Contexto

La [enmienda 1 del ADR-0001](0001-arquitectura-frontend.md#enmienda-1-formulario-de-preinscripción-propio-19102026) decidió que la preinscripción se hace con un formulario propio, con los datos recortados: nombre del adulto de contacto, correo, teléfono, año de nacimiento del educando y observaciones. El formulario ya está construido y validado, pero **no envía nada**: una web estática no puede recibir datos.

Falta decidir el canal. Las restricciones no son técnicas:

- **Coste 0 €** salvo el dominio.
- **Nadie vigila el sistema.** El kraal rota y no hay guardia: lo que falle en silencio, fallará en silencio durante meses.
- **Datos personales de un adulto y la edad de un menor.** Ya no viajan el nombre ni el domicilio del educando, así que el riesgo es bajo, pero no nulo: sigue siendo un dato que identifica a una familia.
- **Volumen real: decenas de preinscripciones al año**, concentradas en septiembre. Cualquier plan gratuito sobra por capacidad; el problema nunca va a ser el volumen.
- El alojamiento ya está decidido: un servidor propio ([ADR-0005](0005-despliegue.md)). La web sigue siendo estática; quien recibe el envío es `auth-service`.

## Decisión

**Formulario propio → `POST /api/preinscripcion` en `auth-service` → correo por SMTP al buzón del grupo. Sin guardar datos.**

Las versiones anteriores elegían una función de Cloudflare con Resend o con Cloudflare Email Service ([PR #12](https://github.com/zergiales/scout_nadino/pull/12)). Se cambia porque Sergio ha decidido alojarlo todo en su servidor, sin Cloudflare Pages ni cuotas (01/12/2026).

1. El formulario llama a la API desde un servicio de `core/services`, nunca desde el componente.
2. El servicio valida los campos en el servidor, aplica el antispam y envía **un correo a una única dirección fija**, la del buzón del grupo, definida en la configuración.
3. El envío usa el servidor SMTP autenticado de quien aloje ese buzón, con TLS obligatorio. **No se envía directamente desde la IP de casa.**
4. **Nada se guarda:** ni tabla, ni cola, ni fichero, ni el contenido en los logs (tampoco los de Caddy). El asunto no lleva datos personales.
5. Responde con éxito **solo si el servidor SMTP ha aceptado el mensaje**. En cualquier otro caso, error, y el formulario muestra el correo del grupo como alternativa. Aceptado no significa entregado.
6. El correo de la familia va en `Reply-To`, validado para que no permita inyectar cabeceras; nunca como remitente.

### Antispam

Sin servicios externos:

- Campo trampa oculto, accesible (no lo anuncia el lector de pantalla ni recibe el foco).
- Rechazo de envíos hechos en menos de unos segundos.
- Límite por IP y un tope global diario (valores en la configuración).
- Tamaño máximo de la petición y longitud máxima de cada campo.
- Solo `application/json` y solo con el `Origin` de la web. El endpoint no usa sesión y queda exento de CSRF.

No frena a un atacante dirigido: el campo trampa y el tiempo se pueden imitar. Si llega spam, se evalúa una prueba de trabajo alojada en el propio servidor antes que un servicio externo.

**Sin almacén no hay nada que mantener ni que purgar** en el servidor. Los datos viven en el buzón, incluida la carpeta de enviados si el proveedor guarda copia **(sin verificar, depende de quién sea)**.

## Opciones consideradas

| Opción | Datos | Valoración |
|---|---|---|
| **A. `auth-service` → SMTP del buzón** — ✅ elegida | Solo en el buzón | 0 €, sin proveedor nuevo y con el formulario accesible ya hecho. Hay que programarlo, y depende de que el servidor esté en pie |
| B. Función de Cloudflare → Email Service o Resend | Resend [guarda los correos 30 días en Estados Unidos](https://resend.com/security/gdpr) | Descartada: sin Cloudflare Pages por decisión de Sergio; añade proveedores |
| C. Netlify Forms | Se acumulan en su panel | Descartada: hay que borrarlos a mano y [al agotar la cuota se pausan los proyectos](https://www.netlify.com/pricing/) |
| D. Google Forms | En Google, sin plazo | Descartada: tira el formulario propio y acumula datos de familias en un tercero |
| E. Sin formulario (correo y teléfono) | Solo en el buzón | Es el respaldo mientras A no esté hecho, y cuando falle |

## Consecuencias

- **Más fácil:** ningún proveedor de formularios o de envío que declarar; todo el recorrido es propio hasta el buzón.
- **Más difícil:** con el servidor caído, el formulario no envía. La web sigue en pie y tiene que enseñar el correo del grupo. Hay una credencial SMTP que custodiar (ADR-0005).
- **El buzón es el lugar donde viven datos personales de familias.** Tiene que ser una cuenta del grupo, no la personal de nadie, con acceso transferible. Quien lo aloje trata esos datos y hay que declararlo. Que el tratamiento quede en la UE depende de ese proveedor.
- La política de privacidad debe decir quién es el responsable, que el servidor está en un domicilio particular a cargo de una persona del grupo y cuánto se conservan los correos. Esto no es asesoramiento legal.
- Mientras el kraal no confirme el buzón y los textos legales, **el envío no se activa en producción**.

## Riesgos y cómo se mitigan

| Riesgo | Mitigación |
|---|---|
| El envío falla y la preinscripción se pierde | No se dice «enviado» sin aceptación del SMTP; se muestra el correo del grupo |
| El correo acaba en spam | Enviar con el proveedor del propio buzón y probarlo de verdad antes de abrir |
| El proveedor retira el envío SMTP o cambia la autenticación | Prueba periódica; aviso con el correo del grupo |
| Abuso del formulario | Antispam y tope diario; solo escribe a una dirección |
| La contraseña del buzón se filtra | Contraseña de aplicación si el proveedor la ofrece, como secreto del servidor |
| Nadie lee el buzón en septiembre | Acuerdo escrito del kraal sobre quién lo revisa |

## Qué se aprueba

El formulario propio sin almacén, enviado por el servidor propio al buzón del grupo. La aprobación del kraal está pendiente.

## Acciones

1. [ ] Decidir y crear la **cuenta de correo del grupo** que recibirá las preinscripciones, con acceso transferible. Comprobar que permite envío SMTP autenticado y con qué límites **(sin verificar)**.
2. [ ] Programar `POST /api/preinscripcion` con sus tests. Falta la dependencia de correo en el `pom.xml`.
3. [ ] Conectar el formulario desde un servicio de `core/services`, con el campo trampa.
4. [ ] Prueba real de envío y entrega.
5. [ ] Declarar el proveedor del buzón en la política de privacidad, con el plazo de conservación.
6. [ ] Quitar el aviso de «no envía nada» de la página de preinscripción.
