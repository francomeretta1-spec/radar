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
  ncm text not null,                   -- posición arancelaria, ej. 8471.30.12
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
alter table comex_importador_cuit add column if not exists exacto boolean not null default true;
alter table comex_importador add column if not exists cuit_candidatos integer;
create table if not exists comex_padron_carga (
  id serial primary key,
  cargado_en timestamptz not null default now(),
  registros integer not null,
  importadores_con_cuit integer not null,
  importadores_ambiguos integer not null
);
alter table comex_padron_carga add column if not exists version integer not null default 1;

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

-- Aduanas argentinas (tabla SINTIA de ARCA, paisesaduanas.zip).
insert into comex_aduana (codigo, nombre) values
  ('001','Buenos Aires'),
  ('003','Bahía Blanca'),
  ('004','Bariloche'),
  ('008','Campana'),
  ('010','Barranqueras'),
  ('012','Clorinda'),
  ('013','Colón'),
  ('014','Comodoro Rivadavia'),
  ('015','Concepción del Uruguay'),
  ('016','Concordia'),
  ('017','Córdoba'),
  ('018','Corrientes'),
  ('019','Puerto Deseado'),
  ('020','Diamante'),
  ('023','Esquel'),
  ('024','Formosa'),
  ('025','Goya'),
  ('026','Gualeguaychú'),
  ('029','Iguazú'),
  ('031','Jujuy'),
  ('033','La Plata'),
  ('034','La Quiaca'),
  ('037','Mar del Plata'),
  ('038','Mendoza'),
  ('040','Necochea'),
  ('041','Paraná'),
  ('042','Paso de los Libres'),
  ('045','Pocitos'),
  ('046','Posadas'),
  ('047','Puerto Madryn'),
  ('048','Río Gallegos'),
  ('049','Río Grande'),
  ('052','Rosario'),
  ('053','Salta'),
  ('054','San Javier'),
  ('055','San Juan'),
  ('057','San Lorenzo'),
  ('058','San Martín de los Andes'),
  ('059','San Nicolás'),
  ('060','San Pedro'),
  ('061','Santa Cruz'),
  ('062','Santa Fe'),
  ('066','Tinogasta'),
  ('067','Ushuaia'),
  ('069','Villa Constitución'),
  ('073','Ezeiza'),
  ('074','Tucumán'),
  ('075','Neuquén'),
  ('076','Orán'),
  ('078','San Rafael'),
  ('079','La Rioja'),
  ('080','San Antonio Oeste'),
  ('082','Bernardo de Irigoyen'),
  ('083','San Luis'),
  ('084','Santo Tomé'),
  ('085','Villa Regina'),
  ('086','Oberá'),
  ('087','Caleta Olivia'),
  ('088','General Deheza'),
  ('089','Santiago del Estero'),
  ('090','General Pico'),
  ('091','Buenos Aires Norte'),
  ('092','Buenos Aires Sur'),
  ('093','Rafaela'),
  ('094','Venado Tuerto'),
  ('253','Z.F. Río Gallegos'),
  ('258','Z.F. General Pico'),
  ('266','Z.F. Coronel Rosales'),
  ('267','Z.F. Concepción del Uruguay'),
  ('268','Z.F. Villa Constitución'),
  ('269','Z.F. Puerto Galván'),
  ('274','Z.F. Perico'),
  ('275','Z.F. Zapala')
on conflict (codigo) do nothing;
-- Corrige nombres de una versión anterior.
update comex_aduana set nombre = 'Bernardo de Irigoyen' where codigo = '082';

-- Usuario de solo lectura para RADAR (cambiar la contraseña antes de correrlo):
-- create role radar_lectura login password 'CAMBIAR';
-- grant usage on schema public to radar_lectura;
-- grant select on all tables in schema public to radar_lectura;

-- Padrón de sociedades de ARCA (CUIT 30/33/34): buscador por razón social de la página de inicio.
-- Lo reemplaza entero el cruce del padrón (cargar.mjs --padron).
create table if not exists comex_padron (
  cuit text primary key,
  denominacion text not null,
  imp_ganancias text,
  imp_iva text,
  empleador text
);
create index if not exists comex_padron_denominacion_trgm on comex_padron using gin (denominacion gin_trgm_ops);

-- Padrón completo de condición tributaria de ARCA (todas las personas y empresas), para que RADAR
-- no dependa de los web services de ARCA. Lo reemplaza entero cada carga del padrón (cargar.mjs --padron).
-- Códigos: ganancias NI/AC/EX/NC; iva NI/AC/EX/NA/XN/AN; monotributo NI o categoría (A a K, BT, AP, AC, AL, AV, AT);
-- integrante_soc y empleador N/S; actividad_monotributo 00 a 11.
create table if not exists arca_padron (
  cuit text primary key,
  denominacion text not null,
  ganancias text,
  iva text,
  monotributo text,
  integrante_soc text,
  empleador text,
  actividad_monotributo text
);

-- Base de facturas apócrifas de ARCA (APOC), completa. Se recarga una vez por semana (cargar.mjs --apocrifos).
create table if not exists arca_apocrifos (
  cuit text primary key,
  fecha_condicion date,
  fecha_publicacion date,
  descripcion text
);
create table if not exists arca_apocrifos_carga (
  id serial primary key,
  cargado_en timestamptz not null default now(),
  registros integer not null
);

-- Registro Nacional de Sociedades (Ministerio de Justicia, con datos de ARCA): domicilio fiscal,
-- tipo societario, fecha de contrato y actividades activas de cada persona jurídica.
-- Se recarga cuando se publica un archivo nuevo (cargar.mjs --sociedades).
create table if not exists arca_sociedad (
  cuit text primary key,
  razon_social text,
  fecha_contrato date,
  tipo_societario text,
  actualizado date,
  provincia text,
  localidad text,
  calle text,
  numero text,
  piso text,
  departamento text,
  cp text,
  estado_domicilio text
);
create table if not exists arca_sociedad_actividad (
  cuit text not null,
  codigo text not null,
  descripcion text,
  orden integer  -- 0 monotributo, 1 principal, 2 en adelante secundarias
);
create index if not exists arca_sociedad_actividad_cuit on arca_sociedad_actividad (cuit);
create table if not exists arca_sociedades_carga (
  id serial primary key,
  cargado_en timestamptz not null default now(),
  origen text not null,
  modificado text not null,
  sociedades integer not null
);
