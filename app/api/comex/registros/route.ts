import { NextRequest, NextResponse } from "next/server";
import { comexContexto } from "@/lib/comex/auth";
import { n } from "@/lib/comex/db";
import { armarWhere, leerFiltros, posicionesPorPalabra } from "@/lib/comex/filtros";
import { nombreAduana, nombrePais, nombreUnidad, nombreVia } from "@/lib/comex/codigos";

const POR_PAGINA = 100;
const MAX_DESCARGA = 50000;

// Detalle ítem por ítem de los despachos que cumplen los filtros ("ver registros"), paginado o en CSV para Excel.
export async function GET(request: NextRequest) {
  const ctx = await comexContexto();
  if (ctx.error) return ctx.error;
  const db = ctx.db;
  const sp = request.nextUrl.searchParams;
  const csv = sp.get("formato") === "csv";
  const pagina = Math.max(1, Math.min(500, Number(sp.get("pagina")) || 1));

  try {
    const { filtros: f } = await leerFiltros(db, sp);
    if (!f.ncm.length && !f.palabra && !f.imp.length) {
      return NextResponse.json({ error: "Para ver el detalle, sumá al menos un producto o un importador a la búsqueda." }, { status: 400 });
    }
    let posiciones: string[] | null = null;
    if (f.palabra) {
      posiciones = await posicionesPorPalabra(db, f.palabra);
      if (!posiciones?.length) return NextResponse.json({ error: "No hay productos con esa descripción." }, { status: 404 });
    }
    const { where, args } = armarWhere(f, posiciones);
    const limite = csv ? MAX_DESCARGA : POR_PAGINA;
    const offset = csv ? 0 : (pagina - 1) * POR_PAGINA;

    const [filas, cuenta] = await Promise.all([
      db.query(
        `select i.periodo, i.aduana, a.nombre aduana_nombre, i.destinacion, i.item, m.nombre importador, m.cuit, i.ncm, d.descripcion,
                i.pais_origen, po.nombre pais_origen_nombre, i.pais_procedencia, pp.nombre pais_procedencia_nombre,
                i.via, i.unidad, i.cantidad, i.fob_usd, i.divisa,
                (select sum(value::numeric) from jsonb_each_text(i.impuestos) where value ~ '^-?[0-9.]+$') impuestos
         from comex_impo_item i
         join comex_importador m on m.id = i.importador_id
         left join comex_aduana a on a.codigo = i.aduana
         left join comex_ncm d on d.codigo = i.ncm
         left join comex_pais po on po.codigo = i.pais_origen
         left join comex_pais pp on pp.codigo = i.pais_procedencia
         where ${where}
         order by i.periodo desc, i.fob_usd desc
         limit ${limite} offset ${offset}`,
        args
      ),
      csv ? Promise.resolve(null) : db.query(`select count(*) total from comex_impo_item i where ${where}`, args),
    ]);

    const registros = filas.rows.map((x) => ({
      periodo: String(x.periodo),
      aduana: nombreAduana(x.aduana, x.aduana_nombre),
      despacho: x.destinacion,
      item: x.item,
      importador: x.importador,
      cuit: x.cuit,
      ncm: x.ncm,
      descripcion: x.descripcion,
      paisOrigen: nombrePais(x.pais_origen, x.pais_origen_nombre),
      paisProcedencia: x.pais_procedencia ? nombrePais(x.pais_procedencia, x.pais_procedencia_nombre) : null,
      via: nombreVia(x.via),
      unidad: nombreUnidad(x.unidad),
      cantidad: n(x.cantidad),
      fob: n(x.fob_usd),
      precio: n(x.cantidad) > 0 ? n(x.fob_usd) / n(x.cantidad) : null,
      impuestos: x.impuestos === null ? null : n(x.impuestos),
    }));

    if (csv) {
      const celda = (v: unknown) => {
        if (v === null || v === undefined) return "";
        if (typeof v === "number") return String(Math.round(v * 100) / 100).replace(".", ",");
        const s = String(v).replace(/#/g, "Ñ");
        return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const cab = ["Mes", "Aduana", "Despacho", "Ítem", "Importador", "CUIT", "Posición", "Descripción", "País de origen", "País de procedencia", "Vía", "Unidad", "Cantidad", "FOB USD", "USD por unidad", "Impuestos pagados"];
      const lineas = registros.map((r) => [
        `${r.periodo.slice(0, 4)}-${r.periodo.slice(4)}`, r.aduana, r.despacho, r.item, r.importador, r.cuit, r.ncm, r.descripcion,
        r.paisOrigen, r.paisProcedencia, r.via, r.unidad, r.cantidad, r.fob, r.precio, r.impuestos,
      ].map(celda).join(";"));
      const cuerpo = "﻿" + [cab.join(";"), ...lineas].join("\r\n");
      return new NextResponse(cuerpo, {
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": `attachment; filename="radar-comex-${f.desde}-${f.hasta}.csv"`,
        },
      });
    }

    const total = n(cuenta?.rows[0].total);
    return NextResponse.json({ total, pagina, porPagina: POR_PAGINA, maxDescarga: MAX_DESCARGA, registros });
  } catch {
    return NextResponse.json({ error: "No se pudo traer el detalle. Probá acotar el período o el producto." }, { status: 502 });
  }
}
