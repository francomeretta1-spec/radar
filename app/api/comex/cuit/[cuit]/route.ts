import { NextRequest, NextResponse } from "next/server";
import { comexContexto } from "@/lib/comex/auth";
import { n, rangoPeriodos, errorComex } from "@/lib/comex/db";
import { nombrePais } from "@/lib/comex/codigos";

// Resumen de comercio exterior de un CUIT, para el informe de "Consultar CUIT".
// ARCA publica el importador por nombre: el CUIT sale del cruce con el padrón.
// "confirmado" = el cruce eligió este CUIT; "posible" = es uno de varios CUIT con ese nombre.
export async function GET(_request: NextRequest, { params }: { params: Promise<{ cuit: string }> }) {
  const ctx = await comexContexto();
  if (ctx.error) return ctx.error;
  const db = ctx.db;
  const cuit = (await params).cuit.replace(/\D/g, "");
  if (cuit.length !== 11) return NextResponse.json({ error: "CUIT inválido." }, { status: 400 });

  try {
    let coincidencia: "confirmado" | "posible" = "confirmado";
    let imp = await db.query<{ id: number; nombre: string }>("select id, nombre from comex_importador where cuit = $1", [cuit]);
    if (!imp.rows.length) {
      coincidencia = "posible";
      imp = await db.query<{ id: number; nombre: string }>(
        "select m.id, m.nombre from comex_importador_cuit c join comex_importador m on m.id = c.importador_id where c.cuit = $1 and m.cuit is null",
        [cuit]
      );
    }
    if (!imp.rows.length) return NextResponse.json({ importador: false });

    const ids = imp.rows.map((x) => x.id);
    const r = await rangoPeriodos(db, "12");
    const args = [ids, r.desde, r.hasta];
    const f = "i.importador_id = any($1::int[]) and i.periodo between $2 and $3";
    const [historia, totales, mes, productos, paises] = await Promise.all([
      db.query(`select min(periodo) desde, max(periodo) hasta, coalesce(sum(fob_usd),0) fob, coalesce(sum(despachos),0) despachos from comex_importador_mes where importador_id = any($1::int[])`, [ids]),
      db.query(`select coalesce(sum(fob_usd),0) fob, coalesce(sum(despachos),0) despachos, count(distinct periodo) meses from comex_importador_mes i where ${f}`, args),
      db.query(`select periodo, sum(fob_usd) fob from comex_importador_mes i where ${f} group by periodo order by periodo`, args),
      db.query(`select i.ncm, max(d.descripcion) descripcion, sum(i.fob_usd) fob from comex_impo i left join comex_ncm d on d.codigo = i.ncm where ${f} group by i.ncm order by fob desc limit 5`, args),
      db.query(`select i.pais_origen codigo, max(p.nombre) nombre, sum(i.fob_usd) fob from comex_impo i left join comex_pais p on p.codigo = i.pais_origen where ${f} group by i.pais_origen order by fob desc limit 5`, args),
    ]);
    const h = historia.rows[0], t = totales.rows[0];
    return NextResponse.json({
      importador: true,
      coincidencia,
      rango: r,
      nombres: imp.rows.map((x) => ({ id: x.id, nombre: x.nombre })),
      historia: { desde: h.desde, hasta: h.hasta, fob: n(h.fob), despachos: n(h.despachos) },
      ultimo: { fob: n(t.fob), despachos: n(t.despachos), meses: n(t.meses) },
      porMes: mes.rows.map((x) => ({ periodo: String(x.periodo), fob: n(x.fob) })),
      productos: productos.rows.map((x) => ({ ncm: x.ncm as string, descripcion: x.descripcion as string | null, fob: n(x.fob) })),
      paises: paises.rows.map((x) => ({ nombre: nombrePais(x.codigo, x.nombre), fob: n(x.fob) })),
    });
  } catch (e) {
    return errorComex(e, "No se pudo consultar la base de comercio exterior.");
  }
}
