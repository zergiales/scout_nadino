# Backend — Spring Boot 4 + Java 25 (fase 3)

Hoy hay un **esqueleto de `auth-service`**: la clase de arranque, un test de contexto y PostgreSQL para desarrollo. **No tiene endpoints y no está desplegado.** Las tablas y las migraciones Flyway llegan con la [PR #16](https://github.com/zergiales/scout_nadino/pull/16).

La web pública **no depende** del backend: debe funcionar aunque esté caído.

## Qué hay

```
backend/
├── README.md
└── auth-service/
    ├── pom.xml          # hereda de spring-boot-starter-parent 4.1.2, java.version=25
    ├── compose.yaml     # PostgreSQL 18, solo para desarrollo
    ├── mvnw, mvnw.cmd   # wrapper de Maven
    └── src/
        ├── main/        # AuthServiceApplication y application.yaml (paquete es.scoutsnadino.auth)
        └── test/        # test de contexto con Testcontainers
```

No hay pom padre en `backend/`: `auth-service` es un proyecto Maven independiente, y todos los comandos se lanzan desde su carpeta. El [ADR-0004](../docs/adr/0004-servicio-de-usuarios.md) preveía un pom padre, que todavía no existe.

Dependencias ya declaradas en el `pom.xml`: Web MVC, Security, Session JDBC, Data JPA, Flyway, Validation, Actuator, el driver de PostgreSQL, el soporte de Docker Compose y Testcontainers.

## Requisitos

- **Java 25**.
- **Docker** en marcha, para arrancar el servicio y para los tests.
- Maven no hace falta instalarlo: el wrapper lo descarga la primera vez (con conexión).

## Arrancar y probar

Desde `backend/auth-service/` (en Windows, `mvnw.cmd` en lugar de `./mvnw`):

| Comando | Qué hace |
|---|---|
| `./mvnw spring-boot:run` | Arranca el servicio. El soporte de Docker Compose de Spring Boot levanta `compose.yaml` y configura la conexión |
| `./mvnw test` | Ejecuta los tests contra un PostgreSQL desechable (Testcontainers) |
| `docker compose up -d` | Levanta solo la base de datos |

`compose.yaml` publica PostgreSQL en un **puerto libre del equipo, no fijo**: se consulta con `docker compose port postgres 5432`. Base de datos y usuario `nadino`. La contraseña del fichero es de ejemplo y **solo sirve en local**: en producción irá como variable de entorno, nunca en el repositorio.

## Diseño

Está en el [ADR-0004](../docs/adr/0004-servicio-de-usuarios.md), **propuesto y pendiente de aprobar por el kraal** (el servicio se desarrolla ya, por decisión de Sergio): **un solo servicio**, Spring Security con **sesión en cookie** (no Authorization Server ni JWT), usuarios en **PostgreSQL** con migraciones Flyway y un token de GitHub de una hora para que Sveltia publique. Lo que llegue después (inscripciones, área privada) entra como módulo de este mismo servicio, no como un servicio nuevo.

Irá en un servidor Debian propio con Docker Compose, detrás de Caddy y en el mismo dominio que la web ([ADR-0005](../docs/adr/0005-despliegue.md), propuesto). Además del acceso, recibirá las preinscripciones y las enviará por correo sin guardarlas ([ADR-0002](../docs/adr/0002-destino-de-las-preinscripciones.md)). El `compose.yaml` de `auth-service` es **solo de desarrollo**; el de producción irá en `despliegue/`, que todavía no existe.

## Flujo de trabajo

Rama desde `Develop` y PR hacia `Develop`.
