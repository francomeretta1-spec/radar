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

## Puesta en marcha en el VPS

1. Crear una base Postgres para comex (en EasyPanel, un servicio Postgres nuevo) y exponer su
   puerto para que Vercel pueda conectarse. Usar una contraseña fuerte.
2. Crear las tablas: `psql "$COMEX_DATABASE_URL" -f comex/esquema.sql`
3. Crear el usuario de solo lectura para RADAR (al final de `esquema.sql`).
4. Cargar la historia (desde una máquina con Node 22 y acceso a la base; puede ser el VPS):
   ```
   npm ci
   COMEX_DATABASE_URL=postgres://usuario:clave@host:puerto/comex node comex/cargar.mjs 201702 202611
   ```
   Un mes con error no frena los demás; se puede volver a cargar solo ese mes.
5. Todos los meses (ARCA publica a principio de mes), cargar el mes anterior, por ejemplo con
   un cron: `node comex/cargar.mjs 202612`.
6. En Vercel, agregar `COMEX_DATABASE_URL` con el usuario de solo lectura y volver a desplegar.

## Datos a tener en cuenta

- ARCA publica el nombre del importador cortado a 30 letras y sin CUIT. La Ñ viene como `#`.
- Cada ítem aparece una vez por impuesto pagado; el script lo cuenta una sola vez.
- No hay CIF ni flete: los montos son FOB en dólares.
- Las exportaciones de ARCA no identifican a la empresa, por eso no se cargan.
- Los nombres de países, aduanas y unidades están parcialmente cargados (los confirmados con
  los datos). El resto se muestra como código hasta completar las tablas `comex_pais`,
  `comex_aduana` y `comex_ncm` (descripción de cada posición arancelaria).
