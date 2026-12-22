# Comercio exterior (importaciones de ARCA)

RADAR muestra en `/comex` las importaciones declaradas en la Aduana desde 02/2017, con búsqueda
por importador y por posición arancelaria. Los datos salen del ZIP mensual que publica ARCA en
"Información agregada de comercio exterior":
https://www.afip.gob.ar/operadoresComercioExterior/informacionAgregada/informacion-agregada.asp

## Cómo funciona

1. `comex/cargar.mjs` baja el ZIP de cada mes, lee el archivo `impo_AAAAMM.lst` (≈5,6 GB) sin
   descomprimirlo a disco y guarda un resumen por mes, importador, posición, país de origen,
   aduana, vía y unidad (≈170.000 filas y ≈20 MB por mes). Tarda menos de un minuto por mes.
2. RADAR (Vercel) consulta esa base con la variable `COMEX_DATABASE_URL`.

## Qué se guarda

- `comex_impo_item`: cada ítem de cada despacho de importación (aduana, despacho, ítem, importador,
  vía, unidad, cantidad, FOB del ítem, FOB total del despacho y su moneda, país de origen y de
  procedencia, posición NCM e impuestos pagados en `impuestos` como `{"código": monto}`).
- `comex_expo` y `comex_expo_total`: exportaciones agregadas (sin empresa), tal como las publica ARCA.
- `comex_impo` y `comex_importador_mes`: resúmenes que usa la pantalla de RADAR.
- Los ZIP originales, en la carpeta `COMEX_GUARDAR_ZIP` (en Docker, `/data/zips`).

Por mes: ≈270 MB en la base con el desglose de impuestos, ≈110 MB con `COMEX_IMPUESTOS=total`
y ≈20 MB si el mes queda solo en resúmenes (`COMEX_DETALLE_DESDE`). Los ZIP pesan ≈150 MB por mes
y solo se guardan si se define `COMEX_GUARDAR_ZIP`. Para 2017–hoy con todo: ≈32 GB de base.
Cada mes tarda ≈1 minuto y usa ≈800 MB de memoria.

## Puesta en marcha en el VPS (EasyPanel)

1. Servicio **Postgres** nuevo (`comex-db`). Contraseña fuerte, no compartirla.
2. Servicio **App** nuevo (`comex-carga`) desde este repo de GitHub, rama `main`, con
   Dockerfile `comex/Dockerfile`. Variables:
   - `COMEX_DATABASE_URL` = la "Internal connection URL" de `comex-db`
   Opcionales para ahorrar disco: `COMEX_IMPUESTOS=total`, `COMEX_DETALLE_DESDE=AAAAMM`. Para guardar
   los ZIP: `COMEX_GUARDAR_ZIP=/data/zips` y un volumen en `/data`. No necesita dominio ni puerto.
3. Al arrancar crea las tablas y carga todos los meses que falten desde 02/2017 (unas 2 a 3 horas
   la primera vez). Después revisa cada 12 horas y carga los meses nuevos. El avance se ve en los logs.
4. Para RADAR en Vercel: exponer el puerto de `comex-db`, crear el usuario de solo lectura (al final
   de `esquema.sql`) y cargar `COMEX_DATABASE_URL` en Vercel con ese usuario.

Para correrlo a mano: `cd comex && npm ci && COMEX_DATABASE_URL=... node cargar.mjs 201702 202611`.

## CUIT de cada importador

ARCA publica el importador sin CUIT, con el nombre cortado a 30 caracteres. El padrón de ARCA
(`apellidoNombreDenominacion.zip`, https://www.arca.gob.ar/genericos/cInscripcion/archivoCompleto.asp)
también trae la denominación cortada a 30 caracteres, así que se cruzan por nombre exacto.
`node cargar.mjs --padron` lo hace (en modo continuo corre solo después de cargar meses o cada 30 días):
- `comex_importador_cuit`: todos los CUIT posibles de cada importador.
- `comex_importador.cuit`: se completa si hay un solo candidato, o si entre varios uno solo está activo en IVA.

## Datos a tener en cuenta

- ARCA publica el nombre del importador cortado a 30 letras y sin CUIT. La Ñ viene como `#`.
- Cada ítem aparece una vez por impuesto pagado; el script lo cuenta una sola vez.
- No hay CIF ni flete: los montos son FOB en dólares.
- Las exportaciones de ARCA no identifican a la empresa, por eso no se cargan.
- Los nombres de países, aduanas y unidades están parcialmente cargados (los confirmados con
  los datos). El resto se muestra como código hasta completar las tablas `comex_pais`,
  `comex_aduana` y `comex_ncm` (descripción de cada posición arancelaria).

## Tablas de referencia (`comex/datos/`)

Se cargan solas cada vez que arranca el cargador:

- `ncm.csv`: descripción de cada posición de la Nomenclatura Común del MERCOSUR, armada con el texto
  completo (partida › subpartida › ítem) de todas las versiones de 2017 a noviembre 2026. Fuente:
  Secretaría del MERCOSUR (SAREM), a través de github.com/silvia-mov/nomenclaturas-y-correlaciones-del-mercosur (MIT).
- `paises.csv`: códigos de país de ARCA (tabla de países de factura electrónica, que usa los mismos códigos).

Las aduanas están en `esquema.sql` (tabla SINTIA de ARCA, paisesaduanas.zip).

## Conexión de RADAR (Vercel) con la base

1. En EasyPanel, `comex-carga` → Environment: `COMEX_LECTURA_CLAVE` (16 caracteres o más). El cargador crea
   el usuario `radar_lectura`, que solo puede leer.
2. En EasyPanel, `comex-db` → Exponer: puerto `15432`.
3. En Vercel → Settings → Environment Variables:
   `COMEX_DATABASE_URL=postgres://radar_lectura:CLAVE@IP_DEL_VPS:15432/comex` (Production y Preview).
4. Las variables nuevas se aplican en la próxima implementación de Vercel.

## Datos propios de ARCA para el informe (sin ARCANUM)

El mismo cargador guarda dos archivos públicos de ARCA para que RADAR arme el informe sin usar
los web services de ARCA:

- `arca_padron`: padrón completo de condición tributaria (≈6,1 millones de CUIT): denominación
  (cortada a 30 letras), Ganancias, IVA, categoría de monotributo, integrante de sociedades,
  empleador y actividad de monotributo. Se recarga con el cruce del padrón (cada 30 días).
  Fuente: https://www.arca.gob.ar/genericos/cInscripcion/archivoCompleto.asp
- `arca_apocrifos`: base completa de facturas apócrifas (≈46.000 CUIT, con fecha de condición,
  fecha de publicación y descripción). Se recarga una vez por semana (`node cargar.mjs --apocrifos`).
  Fuente: "Descargar listado completo" en https://servicioscf.afip.gob.ar/Facturacion/facturasApocrifas/default.aspx

- `arca_sociedad` y `arca_sociedad_actividad`: Registro Nacional de Sociedades (≈1,3 millones de
  personas jurídicas): razón social completa, tipo societario, fecha de contrato, domicilio fiscal
  y actividades activas (principal y secundarias). Se carga cuando el Ministerio de Justicia publica
  un archivo nuevo, una vez por mes (`node cargar.mjs --sociedades`).
  Fuente: https://datos.jus.gob.ar/dataset/registro-nacional-de-sociedades

Para cargarlos desde archivos ya bajados: `COMEX_PADRON_ARCHIVO=apellidoNombreDenominacion.zip` y
`COMEX_APOC_ARCHIVO=FacturasApocrifas.zip` y `COMEX_RNS_ARCHIVO=registro-nacional-sociedades-AAAA.zip`.
En la base ocupan ≈700 MB el padrón completo y ≈530 MB las sociedades.
