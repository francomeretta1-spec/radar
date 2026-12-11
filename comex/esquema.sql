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

-- Detalle completo: un renglón por ítem de cada despacho de importación, tal como lo publica ARCA.
-- Los impuestos pagados del ítem van en "impuestos" como {"codigo": monto}.
create table if not exists comex_impo_item (
  periodo integer not null,
  aduana text not null,
  destinacion text not null,           -- número de despacho
  item integer not null,
  importador_id integer not null references comex_importador(id),
  via text not null,
  unidad text not null,
  cantidad numeric not null,
  fob_usd numeric(18,2) not null,      -- FOB del ítem en dólares
  fob_total_despacho numeric(18,2),    -- FOB total del despacho, en la moneda "divisa"
  divisa text,
  pais_origen text not null,
  pais_procedencia text,
  ncm text not null,
  impuestos jsonb not null default '{}'
);
create index if not exists comex_impo_item_periodo on comex_impo_item (periodo);
create index if not exists comex_impo_item_importador on comex_impo_item (importador_id, periodo);
-- Para "ver registros" de un producto en la búsqueda combinada.
create index if not exists comex_impo_item_ncm on comex_impo_item (ncm text_pattern_ops, periodo);

-- Exportaciones: ARCA las publica agregadas, sin identificar a la empresa.
create table if not exists comex_expo (
  periodo integer not null,
  tipo text,
  aduana text not null,
  ncm text not null,
  pais_destino text not null,
  via text not null,
  unidad text not null,
  peso_neto_kg numeric,
  fob_usd numeric(18,2),
  declaraciones integer,
  cantidad numeric,
  precio_max numeric,
  precio_min numeric,
  precio_promedio numeric
);
create index if not exists comex_expo_ncm on comex_expo (ncm text_pattern_ops, periodo);
create index if not exists comex_expo_periodo on comex_expo (periodo);

create table if not exists comex_expo_total (
  periodo integer not null,
  ncm text not null,
  unidad text not null,
  peso_neto_kg numeric,
  fob_usd numeric(18,2),
  declaraciones integer,
  cantidad numeric,
  precio_max numeric,
  precio_min numeric,
  precio_promedio numeric
);
create index if not exists comex_expo_total_ncm on comex_expo_total (ncm text_pattern_ops, periodo);

-- Importaciones agregadas, sin empresa (en algunos meses, como 2017, ARCA solo publicó esto).
create table if not exists comex_impo_agregado (
  periodo integer not null,
  tipo text,
  aduana text not null,
  ncm text not null,
  pais_origen text not null,
  via text not null,
  unidad text not null,
  peso_neto_kg numeric,
  fob_usd numeric(18,2),
  declaraciones integer,
  cantidad numeric,
  precio_max numeric,
  precio_min numeric,
  precio_promedio numeric
);
create index if not exists comex_impo_agregado_ncm on comex_impo_agregado (ncm text_pattern_ops, periodo);
create index if not exists comex_impo_agregado_periodo on comex_impo_agregado (periodo);
create table if not exists comex_impo_agregado_total (like comex_expo_total);
create index if not exists comex_impo_agregado_total_ncm on comex_impo_agregado_total (ncm text_pattern_ops, periodo);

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

-- Posibles CUIT de cada importador, cruzando su nombre con el padrón de ARCA
-- (la denominación del padrón también tiene 30 caracteres).
create table if not exists comex_importador_cuit (
  importador_id integer not null references comex_importador(id),
  cuit text not null,
  imp_ganancias text,
  imp_iva text,
  empleador text,
  primary key (importador_id, cuit)
);
create index if not exists comex_importador_cuit_cuit on comex_importador_cuit (cuit);
alter table comex_importador add column if not exists cuit_candidatos integer;
create table if not exists comex_padron_carga (
  id serial primary key,
  cargado_en timestamptz not null default now(),
  registros integer not null,
  importadores_con_cuit integer not null,
  importadores_ambiguos integer not null
);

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
  expo_filas integer not null default 0,
  cargado_en timestamptz not null default now()
);

-- Nombres de los códigos. Lo que no está acá se muestra como "Código N".
alter table comex_carga add column if not exists zip_sha256 text;
alter table comex_carga add column if not exists revisado_en timestamptz;
alter table comex_carga add column if not exists impo_agregado_filas integer not null default 0;

create table if not exists comex_pais (codigo text primary key, nombre text not null);
create table if not exists comex_aduana (codigo text primary key, nombre text not null);
create table if not exists comex_ncm (codigo text primary key, descripcion text not null);
create index if not exists comex_ncm_descripcion_trgm on comex_ncm using gin (descripcion gin_trgm_ops);

-- Países confirmados cruzando el código con la moneda de los despachos de 10/2026.
insert into comex_pais (codigo, nombre) values
  ('203','Brasil'), ('204','Canadá'), ('205','Colombia'), ('212','Estados Unidos'),
  ('225','Uruguay'), ('310','China'), ('320','Japón'), ('409','Dinamarca'),
  ('410','España'), ('411','Finlandia'), ('417','Italia'), ('426','Reino Unido'), ('429','Suecia'),
  ('430','Suiza'), ('438','Alemania'), ('501','Australia'),
  ('286','Zona Franca Río Negro (Uruguay)'), ('289','Zona Franca Punta Pereira (Uruguay)'), ('423','Países Bajos'),
  ('427','Rumania'), ('451','República Checa')
on conflict (codigo) do nothing;

-- Aduanas confirmadas con los números de despacho (los 3 dígitos después del año).
insert into comex_aduana (codigo, nombre) values
  ('001','Buenos Aires'), ('073','Ezeiza'), ('026','Gualeguaychú'), ('029','Iguazú'),
  ('042','Paso de los Libres'), ('082','Bernardo de Irigoyen')
on conflict (codigo) do nothing;

-- Usuario de solo lectura para RADAR (cambiar la contraseña antes de correrlo):
-- create role radar_lectura login password 'CAMBIAR';
-- grant usage on schema public to radar_lectura;
-- grant select on all tables in schema public to radar_lectura;
