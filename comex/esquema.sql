-- Base de comercio exterior (importaciones de ARCA, "Información agregada").
-- Correr una sola vez en la base Postgres del VPS: psql "$COMEX_DATABASE_URL" -f comex/esquema.sql

create extension if not exists pg_trgm;

-- Importadores tal como los publica ARCA (nombre cortado a 30 letras, sin CUIT).
create table if not exists comex_importador (
  id serial primary key,
  nombre text not null unique,
  cuit text  -- se completa más adelante cruzando con el padrón
);
create index if not exists comex_importador_nombre_trgm on comex_importador using gin (nombre gin_trgm_ops);

-- Importaciones resumidas por mes, importador, producto, país de origen, aduana, vía y unidad.
create table if not exists comex_impo (
  periodo integer not null,            -- AAAAMM, ej. 202610
  importador_id integer not null references comex_importador(id),
  ncm text not null,                   -- posición arancelaria, ej. 4703.29.00
  pais_origen text not null,           -- código de país de ARCA
  aduana text not null,                -- código de aduana de ARCA
  via text not null,                   -- código de medio de transporte de ARCA
  unidad text not null,                -- código de unidad de medida de ARCA
  cantidad numeric not null,
  fob_usd numeric(18,2) not null,
  items integer not null,
  despachos integer not null
);
create index if not exists comex_impo_importador on comex_impo (importador_id, periodo);
create index if not exists comex_impo_ncm on comex_impo (ncm text_pattern_ops, periodo);
create index if not exists comex_impo_periodo on comex_impo (periodo);

-- Totales por importador y mes (despachos sin contar dos veces los que traen varios productos).
create table if not exists comex_importador_mes (
  periodo integer not null,
  importador_id integer not null references comex_importador(id),
  despachos integer not null,
  fob_usd numeric(18,2) not null,
  primary key (importador_id, periodo)
);

-- Registro de qué meses se cargaron.
create table if not exists comex_carga (
  periodo integer primary key,
  filas integer not null,
  items integer not null,
  fob_usd numeric(18,2) not null,
  cargado_en timestamptz not null default now()
);

-- Nombres de los códigos. Lo que no está acá se muestra como "Código N".
create table if not exists comex_pais (codigo text primary key, nombre text not null);
create table if not exists comex_aduana (codigo text primary key, nombre text not null);
create table if not exists comex_ncm (codigo text primary key, descripcion text not null);

-- Países confirmados cruzando el código con la moneda de los despachos de 10/2026.
insert into comex_pais (codigo, nombre) values
  ('203','Brasil'), ('204','Canadá'), ('205','Colombia'), ('212','Estados Unidos'),
  ('225','Uruguay'), ('310','China'), ('320','Japón'), ('409','Dinamarca'),
  ('410','España'), ('417','Italia'), ('426','Reino Unido'), ('429','Suecia'),
  ('430','Suiza'), ('438','Alemania'), ('501','Australia')
on conflict (codigo) do nothing;

-- Usuario de solo lectura para RADAR (cambiar la contraseña antes de correrlo):
-- create role radar_lectura login password 'CAMBIAR';
-- grant usage on schema public to radar_lectura;
-- grant select on all tables in schema public to radar_lectura;
