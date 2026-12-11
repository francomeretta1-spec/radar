import { NextRequest, NextResponse } from "next/server";
import { comexContexto } from "@/lib/comex/auth";
import { n, rangoPeriodos } from "@/lib/comex/db";

// Busca importadores por nombre y devuelve lo importado en el rango.
export async function GET(request: NextRequest) {
  const ctx = await comexContexto();
  if (ctx.error) return ctx.error;
  const db = ctx.db;
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().toUpperCase().replace(/Ñ/g, "#");
  const cuit = q.replace(/\D/g, "");
  const porCuit = cuit.length === 11 && /^[\d\s.-]+$/.test(q);
  if (q.length < 3) return NextResponse.json({ error: "Escribí al menos 3 letras." }, { status: 400 });
  const r = await rangoPeriodos(db, request.nextUrl.searchParams.get("rango"));

  try {
    const { rows } = await db.query(
      `with candidatos as (
         select id, nombre, cuit from comex_importador
         where ${porCuit ? "id in (select importador_id from comex_importador_cuit where cuit = $1)" : "nombre ilike '%' || $1 || '%'"}
         order by similarity(nombre, $1) desc, nombre
         limit 40
       )
       select c.id, c.nombre, c.cuit, coalesce(sum(i.fob_usd), 0) as fob, coalesce(sum(i.despachos), 0) as despachos,
              min(i.periodo) as desde, max(i.periodo) as hasta
       from candidatos c
       left join comex_importador_mes i on i.importador_id = c.id and i.periodo between $2 and $3
       group by c.id, c.nombre, c.cuit
       order by fob desc, c.nombre
       limit 40`,
      [porCuit ? cuit : q, r.desde, r.hasta]
    );
    return NextResponse.json({
      rango: r,
      resultados: rows.map((x) => ({ id: x.id, nombre: x.nombre, cuit: x.cuit, fob: n(x.fob), despachos: n(x.despachos), desde: x.desde, hasta: x.hasta })),
    });
  } catch {
    return NextResponse.json({ error: "No se pudo consultar la base de comercio exterior." }, { status: 502 });
  }
}
