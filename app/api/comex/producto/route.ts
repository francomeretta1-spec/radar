import { NextRequest, NextResponse } from "next/server";
import { comexContexto } from "@/lib/comex/auth";
import { n, normalizarNcm, rangoPeriodos } from "@/lib/comex/db";
import { nombrePais, nombreUnidad } from "@/lib/comex/codigos";

// Todos los importadores de una posición arancelaria (o de un capítulo/partida, por prefijo).
export async function GET(request: NextRequest) {
  const ctx = await comexContexto();
  if (ctx.error) return ctx.error;
  const db = ctx.db;
  const ncm = normalizarNcm(request.nextUrl.searchParams.get("ncm") ?? "");
  if (!ncm || ncm.replace(/\D/g, "").length < 4) {
    return NextResponse.json({ error: "Ingresá una posición arancelaria de al menos 4 dígitos (ej. 4703 o 4703.29.00)." }, { status: 400 });
  }
  const r = await rangoPeriodos(db, request.nextUrl.searchParams.get("rango"));
  const args = [ncm + "%", r.desde, r.hasta];
  const filtro = "i.ncm like $1 and i.periodo between $2 and $3";

  try {
    const [totales, mes, posiciones, unidad, paises] = await Promise.all([
      db.query(`select coalesce(sum(fob_usd),0) fob, coalesce(sum(despachos),0) despachos, count(distinct importador_id) importadores from comex_impo i where ${filtro}`, args),
      db.query(`select periodo, sum(fob_usd) fob from comex_impo i where ${filtro} group by periodo order by periodo`, args),
      db.query(`select i.ncm, max(d.descripcion) descripcion, sum(i.fob_usd) fob from comex_impo i left join comex_ncm d on d.codigo = i.ncm where ${filtro} group by i.ncm order by fob desc limit 50`, args),
      db.query(`select unidad, sum(fob_usd) fob from comex_impo i where ${filtro} group by unidad order by fob desc limit 1`, args),
      db.query(`select i.pais_origen codigo, max(p.nombre) nombre, sum(i.fob_usd) fob from comex_impo i left join comex_pais p on p.codigo = i.pais_origen where ${filtro} group by i.pais_origen order by fob desc limit 30`, args),
    ]);
    const unidadPrincipal: string | null = unidad.rows[0]?.unidad ?? null;

    const importadores = await db.query(
      `select m.id, m.nombre, m.cuit, sum(i.fob_usd) fob, sum(i.despachos) despachos,
              sum(i.cantidad) filter (where i.unidad = $4) cantidad, sum(i.fob_usd) filter (where i.unidad = $4) fob_unidad,
              min(i.periodo) desde, max(i.periodo) hasta
       from comex_impo i join comex_importador m on m.id = i.importador_id
       where ${filtro}
       group by m.id, m.nombre, m.cuit order by fob desc limit 300`,
      [...args, unidadPrincipal]
    );

    return NextResponse.json({
      rango: r,
      ncm,
      unidad: unidadPrincipal ? nombreUnidad(unidadPrincipal) : null,
      totales: { fob: n(totales.rows[0].fob), despachos: n(totales.rows[0].despachos), importadores: n(totales.rows[0].importadores) },
      porMes: mes.rows.map((x) => ({ periodo: String(x.periodo), fob: n(x.fob) })),
      posiciones: posiciones.rows.map((x) => ({ ncm: x.ncm, descripcion: x.descripcion, fob: n(x.fob) })),
      paises: paises.rows.map((x) => ({ nombre: nombrePais(x.codigo, x.nombre), fob: n(x.fob) })),
      importadores: importadores.rows.map((x) => ({
        id: x.id, nombre: x.nombre, cuit: x.cuit, fob: n(x.fob), despachos: n(x.despachos),
        cantidad: n(x.cantidad), precio: n(x.cantidad) > 0 ? n(x.fob_unidad) / n(x.cantidad) : null,
        desde: x.desde, hasta: x.hasta,
      })),
    });
  } catch {
    return NextResponse.json({ error: "No se pudo consultar la base de comercio exterior." }, { status: 502 });
  }
}
