import { NextRequest, NextResponse } from "next/server";
import { comexDb } from "@/lib/comex/db";
import { ipDe, permitido } from "@/lib/publico/limite";

// Sugerencias por razón social para el buscador de la página de inicio.
// Sale del padrón de sociedades de ARCA (CUIT 30/33/34) guardado en la base de comercio exterior.
export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().toUpperCase().replace(/Ñ/g, "#").slice(0, 40);
  if (q.length < 3 || /^\d/.test(q)) return NextResponse.json({ resultados: [] });
  if (!permitido(ipDe(request), "buscar", 60, 10 * 60 * 1000)) return NextResponse.json({ resultados: [] });
  const db = comexDb();
  if (!db) return NextResponse.json({ resultados: [] });
  try {
    // Padrón de sociedades de ARCA si ya está cargado; si no, empresas importadoras con CUIT.
    const hay = await db.query("select to_regclass('comex_padron') is not null and exists (select 1 from comex_padron) as si").catch(() => ({ rows: [{ si: false }] }));
    const { rows } = hay.rows[0]?.si
      ? await db.query(
          `select denominacion nombre, cuit from comex_padron where denominacion ilike '%' || $1 || '%'
           order by (imp_iva = 'AC') desc, similarity(denominacion, $1) desc, denominacion limit 8`,
          [q.replace(/#/g, "Ñ")])
      : await db.query(
          `select nombre, cuit from comex_importador where cuit is not null and nombre ilike '%' || $1 || '%'
           order by similarity(nombre, $1) desc, nombre limit 8`,
          [q]);
    return NextResponse.json({ resultados: rows.map((x) => ({ nombre: String(x.nombre).replace(/#/g, "Ñ"), cuit: x.cuit })) });
  } catch {
    return NextResponse.json({ resultados: [] });
  }
}
