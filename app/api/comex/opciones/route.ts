import { NextResponse } from "next/server";
import { comexContexto } from "@/lib/comex/auth";
import { errorComex } from "@/lib/comex/db";
import { nombreAduana, nombrePais, nombreVia } from "@/lib/comex/codigos";

// Valores para armar los filtros: meses disponibles, países, vías y aduanas.
export async function GET() {
  const ctx = await comexContexto();
  if (ctx.error) return ctx.error;
  const db = ctx.db;
  try {
    const meses = await db.query(
      `select min(periodo) primero, max(periodo) ultimo, min(periodo) filter (where items > 0) primero_detalle from comex_carga`
    );
    const m = meses.rows[0] ?? {};
    const ultimo = m.ultimo ?? 0;
    // Los códigos que aparecen en el último año alcanzan para el desplegable.
    const desde = ultimo ? ultimo - 100 : 0;
    const [paises, vias, aduanas, ncm] = await Promise.all([
      db.query(`select c.codigo, p.nombre from (select distinct pais_origen codigo from comex_impo where periodo > $1) c left join comex_pais p on p.codigo = c.codigo`, [desde]),
      db.query(`select distinct via codigo from comex_impo where periodo > $1`, [desde]),
      db.query(`select c.codigo, a.nombre from (select distinct aduana codigo from comex_impo where periodo > $1) c left join comex_aduana a on a.codigo = c.codigo`, [desde]),
      db.query(`select exists (select 1 from comex_ncm) hay`),
    ]);
    const orden = (a: { nombre: string }, b: { nombre: string }) => a.nombre.localeCompare(b.nombre, "es");
    return NextResponse.json({
      meses: { primero: m.primero ?? null, ultimo: m.ultimo ?? null, primeroDetalle: m.primero_detalle ?? null },
      paises: paises.rows.map((x) => ({ codigo: x.codigo, nombre: nombrePais(x.codigo, x.nombre) })).sort(orden),
      vias: vias.rows.map((x) => ({ codigo: x.codigo, nombre: nombreVia(x.codigo) })).sort(orden),
      aduanas: aduanas.rows.map((x) => ({ codigo: x.codigo, nombre: nombreAduana(x.codigo, x.nombre) })).sort(orden),
      descripciones: !!ncm.rows[0]?.hay,
    });
  } catch (e) {
    return errorComex(e, "No se pudo consultar la base de comercio exterior.");
  }
}
