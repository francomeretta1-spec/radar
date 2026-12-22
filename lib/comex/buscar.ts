import type { Pool } from "pg";
import { n } from "@/lib/comex/db";
import { armarWhere, fuentes, leerFiltros, posicionesPorPalabra } from "@/lib/comex/filtros";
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
    const fu = await fuentes(db, f);
    const D = fu.detalle;
    // Con filtro de país, vía o aduana solo sirve el detalle; si no, los totales salen del total completo.
    const porCruce = f.pais.length > 0 || f.via.length > 0 || f.aduana.length > 0;
    const T = porCruce ? D : fu.total;
    const kgSql = "sum(i.kg) kg, sum(i.fob_usd) filter (where i.kg is not null) fob_kg";
    const conImp = f.flujo === "impo";

    const [totales, mes, partidas, paises, importadores, vias, aduanas, detalleTot, cantidades] = await Promise.all([
      q(`select coalesce(sum(fob_usd),0) fob, coalesce(sum(items),0) items, count(distinct importador_id) importadores, count(distinct ncm) partidas, ${kgSql} from ${T} i where ${where}`),
      q(`select periodo, sum(fob_usd) fob from ${T} i where ${where} group by periodo order by periodo`),
      q(`select i.ncm, max(d.descripcion) descripcion, sum(i.fob_usd) fob, sum(i.items) items, count(distinct i.importador_id) importadores, ${kgSql}
         from ${T} i left join comex_ncm d on d.codigo = i.ncm where ${where} group by i.ncm order by fob desc limit 200`),
      q(`select i.pais_origen codigo, max(p.nombre) nombre, sum(i.fob_usd) fob, sum(i.items) items, count(distinct i.importador_id) importadores, ${kgSql}
         from ${D} i left join comex_pais p on p.codigo = i.pais_origen where ${where} group by i.pais_origen order by fob desc limit 100`),
      conImp
        ? q(`select m.id, m.nombre, m.cuit, sum(i.fob_usd) fob, sum(i.items) items, count(distinct i.ncm) partidas, ${kgSql}, min(i.periodo) desde, max(i.periodo) hasta
         from ${D} i join comex_importador m on m.id = i.importador_id where ${where}
         group by m.id, m.nombre, m.cuit order by fob desc limit 500`)
        : Promise.resolve({ rows: [] as Record<string, unknown>[] }),
      q(`select i.via codigo, sum(i.fob_usd) fob, sum(i.items) items, ${kgSql} from ${D} i where ${where} group by i.via order by fob desc`),
      q(`select i.aduana codigo, max(a.nombre) nombre, sum(i.fob_usd) fob, sum(i.items) items, ${kgSql}
         from ${D} i left join comex_aduana a on a.codigo = i.aduana where ${where} group by i.aduana order by fob desc limit 100`),
      // Lo que suma el detalle, para mostrar la diferencia con el total como "sin detalle".
      q(`select coalesce(sum(fob_usd),0) fob, coalesce(sum(items),0) items, ${kgSql},
                coalesce(sum(fob_usd) filter (where importador_id is not null),0) fob_imp, coalesce(sum(items) filter (where importador_id is not null),0) items_imp,
                sum(kg) filter (where importador_id is not null) kg_imp, sum(fob_usd) filter (where importador_id is not null and kg is not null) fob_kg_imp
         from ${D} i where ${where}`),
      // Cantidad y precio promedio por partida, en su unidad principal.
      q(`select ncm, unidad, sum(cantidad) cantidad, sum(fob_usd) fob from ${T} i where ${where} group by ncm, unidad`),
    ]);

    const porNcm = new Map<string, { unidad: string; cantidad: number; fob: number }>();
    for (const c of cantidades.rows) {
      const prev = porNcm.get(c.ncm);
      if (!prev || n(c.fob) > prev.fob) porNcm.set(c.ncm, { unidad: c.unidad, cantidad: n(c.cantidad), fob: n(c.fob) });
    }

    const tot = totales.rows[0];
    const det = detalleTot.rows[0];
    // Renglón "sin detalle": lo que está en el total pero ARCA no abre por país/vía/aduana (o por importador).
    const resto = (fob: number, items: number, kgV: number, fobKg: number, nombre = "Sin detalle publicado por ARCA") => {
      const dif = n(tot.fob) - fob;
      if (dif <= Math.max(1, n(tot.fob) * 0.0005)) return [];
      const k = n(tot.kg) - kgV;
      return [{ codigo: "", sinDetalle: true, nombre, fob: dif, items: Math.max(0, n(tot.items) - items), importadores: 0,
        kg: k > 0 ? k : null, usdKg: k > 0 ? (n(tot.fob_kg) - fobKg) / k : null }];
    };
    const restoCruce = porCruce ? [] : resto(n(det.fob), n(det.items), n(det.kg), n(det.fob_kg));
    const restoImp = conImp ? resto(n(det.fob_imp), n(det.items_imp), n(det.kg_imp), n(det.fob_kg_imp), "Sin importador: meses que ARCA publicó solo con totales") : [];

    return {
      filtros: f,
      disponible: { primero, ultimo },
      mesesSoloTotales: fu.mesesSoloTotales,
      posicionesPorPalabra: posiciones?.length ?? null,
      totales: { fob: n(tot.fob), items: n(tot.items), importadores: n(tot.importadores), partidas: n(tot.partidas), ...kg(tot) },
      porMes: mes.rows.map((x) => ({ periodo: String(x.periodo), fob: n(x.fob) })),
      partidas: partidas.rows.map((x) => {
        const c = porNcm.get(x.ncm);
        return {
          codigo: x.ncm, nombre: x.ncm, descripcion: x.descripcion, fob: n(x.fob), items: n(x.items), importadores: n(x.importadores), ...kg(x),
          unidad: c ? nombreUnidad(c.unidad) : null, cantidad: c?.cantidad ?? null, precio: c && c.cantidad > 0 ? c.fob / c.cantidad : null,
        };
      }),
      paises: [...paises.rows.map((x) => ({ codigo: x.codigo as string, nombre: nombrePais(x.codigo, x.nombre), fob: n(x.fob), items: n(x.items), importadores: n(x.importadores), ...kg(x) })), ...restoCruce],
      importadores: [
        ...importadores.rows.map((x) => ({
          codigo: String(x.id), id: x.id as number, nombre: x.nombre as string, cuit: x.cuit as string | null, fob: n(x.fob), items: n(x.items), partidas: n(x.partidas), ...kg(x),
          desde: x.desde as number | null, hasta: x.hasta as number | null, sinDetalle: false,
        })),
        ...restoImp.map((x) => ({ ...x, id: 0, cuit: null, partidas: 0, desde: null, hasta: null })),
      ],
      vias: [...vias.rows.map((x) => ({ codigo: x.codigo as string, nombre: nombreVia(x.codigo), fob: n(x.fob), items: n(x.items), ...kg(x) })), ...restoCruce],
      aduanas: [...aduanas.rows.map((x) => ({ codigo: x.codigo as string, nombre: nombreAduana(x.codigo, x.nombre), fob: n(x.fob), items: n(x.items), ...kg(x) })), ...restoCruce],
    };
  }
}
