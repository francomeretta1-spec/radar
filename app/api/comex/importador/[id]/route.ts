import { NextRequest, NextResponse } from "next/server";
import { comexContexto } from "@/lib/comex/auth";
import { n, rangoPeriodos } from "@/lib/comex/db";
import { nombreAduana, nombrePais, nombreUnidad, nombreVia } from "@/lib/comex/codigos";

// Todo lo que importó un importador en el rango: por mes, producto, país, aduana y vía.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await comexContexto();
  if (ctx.error) return ctx.error;
  const db = ctx.db;
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "Importador inválido." }, { status: 400 });
  const r = await rangoPeriodos(db, request.nextUrl.searchParams.get("rango"));
  const args = [id, r.desde, r.hasta];
  const filtro = "importador_id = $1 and periodo between $2 and $3";

  try {
    const imp = await db.query("select id, nombre, cuit from comex_importador where id = $1", [id]);
    if (!imp.rows[0]) return NextResponse.json({ error: "No encontramos ese importador." }, { status: 404 });

    const [totales, mes, productos, paises, aduanas, vias] = await Promise.all([
      db.query(`select coalesce(sum(fob_usd),0) fob, coalesce(sum(items),0) items, (select coalesce(sum(despachos),0) from comex_importador_mes where ${filtro}) despachos, count(distinct periodo) meses, count(distinct ncm) productos from comex_impo where ${filtro}`, args),
      db.query(`select periodo, sum(fob_usd) fob from comex_impo where ${filtro} group by periodo order by periodo`, args),
      db.query(
        `select i.ncm, max(d.descripcion) descripcion, i.unidad, sum(i.fob_usd) fob, sum(i.cantidad) cantidad, sum(i.despachos) despachos,
                string_agg(distinct i.pais_origen, ',') paises
         from comex_impo i left join comex_ncm d on d.codigo = i.ncm
         where ${filtro.replace(/(importador_id|periodo)/g, "i.$1")}
         group by i.ncm, i.unidad order by fob desc limit 200`, args),
      db.query(`select i.pais_origen codigo, max(p.nombre) nombre, sum(i.fob_usd) fob from comex_impo i left join comex_pais p on p.codigo = i.pais_origen where ${filtro.replace(/(importador_id|periodo)/g, "i.$1")} group by i.pais_origen order by fob desc`, args),
      db.query(`select i.aduana codigo, max(a.nombre) nombre, sum(i.fob_usd) fob from comex_impo i left join comex_aduana a on a.codigo = i.aduana where ${filtro.replace(/(importador_id|periodo)/g, "i.$1")} group by i.aduana order by fob desc`, args),
      db.query(`select via codigo, sum(fob_usd) fob from comex_impo where ${filtro} group by via order by fob desc`, args),
    ]);
    const nombresPais = new Map(paises.rows.map((p) => [p.codigo, nombrePais(p.codigo, p.nombre)]));

    return NextResponse.json({
      rango: r,
      importador: imp.rows[0],
      totales: { fob: n(totales.rows[0].fob), items: n(totales.rows[0].items), despachos: n(totales.rows[0].despachos), meses: n(totales.rows[0].meses), productos: n(totales.rows[0].productos) },
      porMes: mes.rows.map((x) => ({ periodo: String(x.periodo), fob: n(x.fob) })),
      productos: productos.rows.map((x) => ({
        ncm: x.ncm, descripcion: x.descripcion, unidad: nombreUnidad(x.unidad), fob: n(x.fob), cantidad: n(x.cantidad),
        precio: n(x.cantidad) > 0 ? n(x.fob) / n(x.cantidad) : null, despachos: n(x.despachos),
        paises: String(x.paises ?? "").split(",").filter(Boolean).map((c) => nombresPais.get(c) ?? nombrePais(c)),
      })),
      paises: paises.rows.map((x) => ({ nombre: nombrePais(x.codigo, x.nombre), fob: n(x.fob) })),
      aduanas: aduanas.rows.map((x) => ({ nombre: nombreAduana(x.codigo, x.nombre), fob: n(x.fob) })),
      vias: vias.rows.map((x) => ({ nombre: nombreVia(x.codigo), fob: n(x.fob) })),
    });
  } catch {
    return NextResponse.json({ error: "No se pudo consultar la base de comercio exterior." }, { status: 502 });
  }
}
