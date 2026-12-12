import type { Pool } from "pg";
import { n } from "@/lib/comex/db";
import { ErrorBusqueda } from "@/lib/comex/buscar";
import { armarWhere, fuentes, leerFiltros, posicionesPorPalabra } from "@/lib/comex/filtros";
import { desglosarImpuestos, nombreAduana, nombreMoneda, nombrePais, nombreUnidad, nombreVia } from "@/lib/comex/codigos";

export const MAX_DESCARGA = 50000;

// Detalle ítem por ítem de los despachos que cumplen los filtros ("ver registros").
export async function consultarRegistros(db: Pool, sp: URLSearchParams, { limite, offset, contar }: { limite: number; offset: number; contar: boolean }) {
  const { filtros: f } = await leerFiltros(db, sp);
  if (!f.ncm.length && !f.palabra && !f.imp.length) {
    throw new ErrorBusqueda("Para ver el detalle, sumá al menos un producto o un importador a la búsqueda.", 400);
  }
  let posiciones: string[] | null = null;
  if (f.palabra) {
    posiciones = await posicionesPorPalabra(db, f.palabra);
    if (!posiciones?.length) throw new ErrorBusqueda("No hay productos con esa descripción.", 404);
  }
  const { where, args } = armarWhere(f, posiciones);

  const [filas, cuenta] = await Promise.all([
    db.query(
      `select i.periodo, i.aduana, a.nombre aduana_nombre, i.destinacion, i.item, m.nombre importador, m.cuit, i.ncm, d.descripcion,
              i.pais_origen, po.nombre pais_origen_nombre, i.pais_procedencia, pp.nombre pais_procedencia_nombre,
              i.via, i.unidad, i.cantidad, i.fob_usd, i.divisa, i.fob_total_despacho, i.impuestos
       from comex_impo_item i
       join comex_importador m on m.id = i.importador_id
       left join comex_aduana a on a.codigo = i.aduana
       left join comex_ncm d on d.codigo = i.ncm
       left join comex_pais po on po.codigo = i.pais_origen
       left join comex_pais pp on pp.codigo = i.pais_procedencia
       where ${where}
       order by i.periodo desc, i.fob_usd desc
       limit ${Math.floor(limite)} offset ${Math.floor(offset)}`,
      args
    ),
    contar ? db.query(`select count(*) total from comex_impo_item i where ${where}`, args) : Promise.resolve(null),
  ]);

  const registros = filas.rows.map((x) => {
    const cantidad = n(x.cantidad);
    const kg = x.unidad === "01" || x.unidad === "61" ? cantidad : x.unidad === "29" ? cantidad * 1000 : x.unidad === "14" ? cantidad / 1000 : null;
    return {
      periodo: String(x.periodo),
      aduana: nombreAduana(x.aduana, x.aduana_nombre),
      despacho: x.destinacion as string,
      item: x.item as number,
      importador: x.importador as string,
      cuit: x.cuit as string | null,
      ncm: x.ncm as string,
      descripcion: x.descripcion as string | null,
      paisOrigen: nombrePais(x.pais_origen, x.pais_origen_nombre),
      paisProcedencia: x.pais_procedencia ? nombrePais(x.pais_procedencia, x.pais_procedencia_nombre) : null,
      via: nombreVia(x.via),
      unidad: nombreUnidad(x.unidad),
      cantidad,
      kg,
      fob: n(x.fob_usd),
      precio: cantidad > 0 ? n(x.fob_usd) / cantidad : null,
      moneda: nombreMoneda(x.divisa),
      fobTotalDespacho: x.fob_total_despacho === null ? null : n(x.fob_total_despacho),
      ...(() => {
        const d = desglosarImpuestos(x.impuestos);
        return { impuestos: d.detalle.length ? d.total : null, garantia: d.garantia, impuestosDetalle: d.detalle, impuestosPorGrupo: d.porGrupo };
      })(),
    };
  });
  return { filtros: f, total: cuenta ? n(cuenta.rows[0].total) : registros.length, registros };
}

export type RegistroExpo = Awaited<ReturnType<typeof consultarExpo>>["registros"][number];

// Exportaciones: ARCA no publica despachos ni exportador. El detalle es un renglón por
// mes, aduana, producto, país de destino, vía y unidad, con la cantidad de declaraciones.
export async function consultarExpo(db: Pool, sp: URLSearchParams, { limite, offset, contar }: { limite: number; offset: number; contar: boolean }) {
  const { filtros: f } = await leerFiltros(db, sp);
  let posiciones: string[] | null = null;
  if (f.palabra) {
    posiciones = await posicionesPorPalabra(db, f.palabra);
    if (!posiciones?.length) throw new ErrorBusqueda("No hay productos con esa descripción.", 404);
  }
  const { where, args } = armarWhere(f, posiciones);
  const fu = await fuentes(db, f);
  const [filas, cuenta] = await Promise.all([
    db.query(
      `select i.periodo, i.aduana, a.nombre aduana_nombre, i.ncm, d.descripcion, i.pais_origen, p.nombre pais_nombre, i.via, i.unidad, i.cantidad, i.kg, i.fob_usd, i.items
       from ${fu.detalle} i
       left join comex_aduana a on a.codigo = i.aduana
       left join comex_ncm d on d.codigo = i.ncm
       left join comex_pais p on p.codigo = i.pais_origen
       where ${where}
       order by i.periodo desc, i.fob_usd desc
       limit ${Math.floor(limite)} offset ${Math.floor(offset)}`,
      args
    ),
    contar ? db.query(`select count(*) total from ${fu.detalle} i where ${where}`, args) : Promise.resolve(null),
  ]);
  const registros = filas.rows.map((x) => {
    const cantidad = n(x.cantidad);
    return {
      periodo: String(x.periodo),
      aduana: nombreAduana(x.aduana, x.aduana_nombre),
      ncm: x.ncm as string,
      descripcion: x.descripcion as string | null,
      paisDestino: nombrePais(x.pais_origen, x.pais_nombre),
      via: nombreVia(x.via),
      unidad: nombreUnidad(x.unidad),
      cantidad,
      kg: x.kg === null ? null : n(x.kg),
      fob: n(x.fob_usd),
      precio: cantidad > 0 ? n(x.fob_usd) / cantidad : null,
      declaraciones: n(x.items),
    };
  });
  return { filtros: f, total: cuenta ? n(cuenta.rows[0].total) : registros.length, registros };
}
