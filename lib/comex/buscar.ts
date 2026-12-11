import type { Pool } from "pg";
import { n } from "@/lib/comex/db";
import { armarWhere, leerFiltros, posicionesPorPalabra } from "@/lib/comex/filtros";
import { nombreAduana, nombrePais, nombreUnidad, nombreVia } from "@/lib/comex/codigos";

// Búsqueda combinada: producto (posición o palabra) + importador + país + vía + aduana + meses.
// Devuelve el panorama en tablas: partidas, países, importadores, vías y aduanas.
type ConKg = { kg: unknown; fob_kg: unknown };
const kg = (x: ConKg) => ({ kg: n(x.kg) || null, usdKg: n(x.kg) > 0 ? n(x.fob_kg) / n(x.kg) : null });

export class ErrorBusqueda extends Error {
  constructor(mensaje: string, public status: number) { super(mensaje); }
}

export type ResultadoBusqueda = Awaited<ReturnType<typeof ejecutarBusqueda>>;

export async function ejecutarBusqueda(db: Pool, sp: URLSearchParams) {
  {
    const { filtros: f, primero, ultimo } = await leerFiltros(db, sp);
    let posiciones: string[] | null = null;
    if (f.palabra) {
      posiciones = await posicionesPorPalabra(db, f.palabra);
      if (posiciones === null) {
        throw new ErrorBusqueda("La búsqueda por descripción todavía no está disponible: falta cargar la nomenclatura. Por ahora buscá por posición arancelaria.", 400);
      }
      if (!posiciones.length) {
        throw new ErrorBusqueda(`No encontramos productos cuya descripción diga "${f.palabra}". Probá con otra palabra o con la posición arancelaria.`, 404);
      }
    }
    const { where, args } = armarWhere(f, posiciones);
    const q = (sql: string) => db.query(sql, args);

    const [totales, mes, partidas, paises, importadores, vias, aduanas] = await Promise.all([
      q(`select coalesce(sum(fob_usd),0) fob, coalesce(sum(items),0) items, count(distinct importador_id) importadores, count(distinct ncm) partidas, sum(case i.unidad when '01' then i.cantidad when '61' then i.cantidad when '29' then i.cantidad * 1000 when '14' then i.cantidad / 1000 end) kg, sum(i.fob_usd) filter (where i.unidad in ('01','61','29','14')) fob_kg from comex_impo i where ${where}`),
      q(`select periodo, sum(fob_usd) fob from comex_impo i where ${where} group by periodo order by periodo`),
      q(`select i.ncm, max(d.descripcion) descripcion, sum(i.fob_usd) fob, sum(i.items) items, count(distinct i.importador_id) importadores, sum(case i.unidad when '01' then i.cantidad when '61' then i.cantidad when '29' then i.cantidad * 1000 when '14' then i.cantidad / 1000 end) kg, sum(i.fob_usd) filter (where i.unidad in ('01','61','29','14')) fob_kg,
                (array_agg(i.unidad order by i.fob_usd desc))[1] unidad
         from comex_impo i left join comex_ncm d on d.codigo = i.ncm where ${where} group by i.ncm order by fob desc limit 200`),
      q(`select i.pais_origen codigo, max(p.nombre) nombre, sum(i.fob_usd) fob, sum(i.items) items, count(distinct i.importador_id) importadores, sum(case i.unidad when '01' then i.cantidad when '61' then i.cantidad when '29' then i.cantidad * 1000 when '14' then i.cantidad / 1000 end) kg, sum(i.fob_usd) filter (where i.unidad in ('01','61','29','14')) fob_kg
         from comex_impo i left join comex_pais p on p.codigo = i.pais_origen where ${where} group by i.pais_origen order by fob desc limit 100`),
      q(`select m.id, m.nombre, m.cuit, sum(i.fob_usd) fob, sum(i.items) items, count(distinct i.ncm) partidas, sum(case i.unidad when '01' then i.cantidad when '61' then i.cantidad when '29' then i.cantidad * 1000 when '14' then i.cantidad / 1000 end) kg, sum(i.fob_usd) filter (where i.unidad in ('01','61','29','14')) fob_kg, min(i.periodo) desde, max(i.periodo) hasta
         from comex_impo i join comex_importador m on m.id = i.importador_id where ${where}
         group by m.id, m.nombre, m.cuit order by fob desc limit 500`),
      q(`select i.via codigo, sum(i.fob_usd) fob, sum(i.items) items, sum(case i.unidad when '01' then i.cantidad when '61' then i.cantidad when '29' then i.cantidad * 1000 when '14' then i.cantidad / 1000 end) kg, sum(i.fob_usd) filter (where i.unidad in ('01','61','29','14')) fob_kg from comex_impo i where ${where} group by i.via order by fob desc`),
      q(`select i.aduana codigo, max(a.nombre) nombre, sum(i.fob_usd) fob, sum(i.items) items, sum(case i.unidad when '01' then i.cantidad when '61' then i.cantidad when '29' then i.cantidad * 1000 when '14' then i.cantidad / 1000 end) kg, sum(i.fob_usd) filter (where i.unidad in ('01','61','29','14')) fob_kg
         from comex_impo i left join comex_aduana a on a.codigo = i.aduana where ${where} group by i.aduana order by fob desc limit 100`),
    ]);

    // Cantidad y precio promedio por partida, en su unidad principal.
    const cantidades = await db.query(
      `select ncm, unidad, sum(cantidad) cantidad, sum(fob_usd) fob from comex_impo i where ${where} group by ncm, unidad`,
      args
    );
    const porNcm = new Map<string, { unidad: string; cantidad: number; fob: number }>();
    for (const c of cantidades.rows) {
      const prev = porNcm.get(c.ncm);
      if (!prev || n(c.fob) > prev.fob) porNcm.set(c.ncm, { unidad: c.unidad, cantidad: n(c.cantidad), fob: n(c.fob) });
    }

    return {
      filtros: f,
      disponible: { primero, ultimo },
      posicionesPorPalabra: posiciones?.length ?? null,
      totales: { fob: n(totales.rows[0].fob), items: n(totales.rows[0].items), importadores: n(totales.rows[0].importadores), partidas: n(totales.rows[0].partidas), ...kg(totales.rows[0]) },
      porMes: mes.rows.map((x) => ({ periodo: String(x.periodo), fob: n(x.fob) })),
      partidas: partidas.rows.map((x) => {
        const c = porNcm.get(x.ncm);
        return {
          codigo: x.ncm, nombre: x.ncm, descripcion: x.descripcion, fob: n(x.fob), items: n(x.items), importadores: n(x.importadores), ...kg(x),
          unidad: c ? nombreUnidad(c.unidad) : null, cantidad: c?.cantidad ?? null, precio: c && c.cantidad > 0 ? c.fob / c.cantidad : null,
        };
      }),
      paises: paises.rows.map((x) => ({ codigo: x.codigo, nombre: nombrePais(x.codigo, x.nombre), fob: n(x.fob), items: n(x.items), importadores: n(x.importadores), ...kg(x) })),
      importadores: importadores.rows.map((x) => ({
        codigo: String(x.id), id: x.id, nombre: x.nombre, cuit: x.cuit, fob: n(x.fob), items: n(x.items), partidas: n(x.partidas), ...kg(x), desde: x.desde, hasta: x.hasta,
      })),
      vias: vias.rows.map((x) => ({ codigo: x.codigo, nombre: nombreVia(x.codigo), fob: n(x.fob), items: n(x.items), ...kg(x) })),
      aduanas: aduanas.rows.map((x) => ({ codigo: x.codigo, nombre: nombreAduana(x.codigo, x.nombre), fob: n(x.fob), items: n(x.items), ...kg(x) })),
    };
  }
}
