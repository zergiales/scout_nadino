# Backend — Spring Boot 4 + Java 25 (fase 3)

Hoy `auth-service` tiene la clase de arranque, las migraciones Flyway de sus tablas, los tests y su `Dockerfile`. **Todavía no tiene endpoints propios** (solo el estado de Actuator, que Caddy publica como `/api/salud`) **y no está desplegado.**

La web pública **no depende** del backend: debe funcionar aunque esté caído.

## Qué hay

```
backend/
├── README.md
└── auth-service/
    ├── pom.xml          # hereda de spring-boot-starter-parent 4.1.2, java.version=25
    ├── compose.yaml     # PostgreSQL 18, solo para desarrollo
    ├── Dockerfile       # imagen de producción (la usa despliegue/)
    ├── mvnw, mvnw.cmd   # wrapper de Maven
    └── src/
        ├── main/
        │   ├── java/…                 # AuthServiceApplication (paquete es.scoutsnadino.auth)
        │   └── resources/
        │       ├── application.yaml
        │       └── db/migration/      # V1: usuario y emision_token · V2: tablas de Spring Session
        └── test/        # con Testcontainers: contexto, migraciones, restricciones y sesiones JDBC
```

No hay pom padre en `backend/`: `auth-service` es un proyecto Maven independiente, y todos los comandos se lanzan desde su carpeta. El [ADR-0004](../docs/adr/0004-servicio-de-usuarios.md) preveía un pom padre, que todavía no existe.

Las migraciones ya aplicadas **no se editan**: cada cambio va en un fichero `V<n>__…sql` nuevo. `AuthServiceApplication` excluye el usuario `user` que Spring Boot crea por defecto (escribe su contraseña en el registro).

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
| `./mvnw test -Dtest=MigracionesTests` | Un solo test |
| `./mvnw verify` | Lo mismo que el CI (`.github/workflows/backend.yml`, en cada PR que toca `backend/`) |
| `docker compose up -d` | Levanta solo la base de datos |

`compose.yaml` publica PostgreSQL en un **puerto libre del equipo, no fijo**: se consulta con `docker compose port postgres 5432`. Base de datos y usuario `nadino`. La contraseña del fichero es de ejemplo y **solo sirve en local**: en producción irá como variable de entorno, nunca en el repositorio.

## Diseño

Está en el [ADR-0004](../docs/adr/0004-servicio-de-usuarios.md), **propuesto y pendiente de aprobar por el kraal** (el servicio se desarrolla ya, por decisión de Sergio): **un solo servicio**, Spring Security con **sesión en cookie** (no Authorization Server ni JWT), usuarios en **PostgreSQL** con migraciones Flyway y un token de GitHub de una hora para que Sveltia publique. Lo que llegue después (inscripciones, área privada) entra como módulo de este mismo servicio, no como un servicio nuevo.

Irá en un servidor Debian propio con Docker Compose, detrás de Caddy y en el mismo dominio que la web ([ADR-0005](../docs/adr/0005-despliegue.md), propuesto). Además del acceso, recibirá las preinscripciones y las enviará por correo sin guardarlas ([ADR-0002](../docs/adr/0002-destino-de-las-preinscripciones.md)). El `compose.yaml` de `auth-service` es **solo de desarrollo**; el de producción está en [`despliegue/`](../despliegue/README.md), probado en el CI pero sin desplegar.

## Flujo de trabajo

Rama desde `Develop` y PR hacia `Develop`, como en el resto del repositorio (ver `CLAUDE.md`).
