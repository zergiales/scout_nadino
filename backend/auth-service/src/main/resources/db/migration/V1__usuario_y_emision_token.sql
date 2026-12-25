-- Las dos tablas del ADR-0004. Una migración ya aplicada no se edita: los
-- cambios van en un fichero V<n>__ nuevo.

-- Sin correo y sin roles (ADR-0004). Las bajas son activo = false.
create table usuario (
  id                  bigint generated always as identity primary key,
  usuario             text not null unique check (usuario ~ '^[a-z0-9._-]{3,30}$'),
  hash_clave          text not null,
  activo              boolean not null default true,
  debe_cambiar_clave  boolean not null default true,
  intentos_fallidos   integer not null default 0 check (intentos_fallidos >= 0),
  bloqueado_hasta     timestamptz,
  creado_en           timestamptz not null default now(),
  ultimo_acceso       timestamptz
);

-- Todos los commits los firma la App (o la cuenta robot): esta tabla es la
-- única forma de saber quién publicó qué.
create table emision_token (
  id          bigint generated always as identity primary key,
  usuario_id  bigint not null references usuario (id),
  emitido_en  timestamptz not null default now()
);
create index on emision_token (usuario_id, emitido_en);
