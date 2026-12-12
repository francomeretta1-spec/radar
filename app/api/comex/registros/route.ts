import { NextRequest, NextResponse } from "next/server";
import { comexContexto } from "@/lib/comex/auth";
import { errorComex } from "@/lib/comex/db";
import { ErrorBusqueda } from "@/lib/comex/buscar";
import { MAX_DESCARGA, consultarExpo, consultarRegistros } from "@/lib/comex/registros";

const POR_PAGINA = 100;

// "Ver registros": detalle paginado. La descarga a Excel está en /api/comex/excel?tipo=detalle.
export async function GET(request: NextRequest) {
  const ctx = await comexContexto();
  if (ctx.error) return ctx.error;
  const sp = request.nextUrl.searchParams;
  const pagina = Math.max(1, Math.min(500, Number(sp.get("pagina")) || 1));
  try {
    const r = await (sp.get("flujo") === "expo" ? consultarExpo : consultarRegistros)(ctx.db, sp, { limite: POR_PAGINA, offset: (pagina - 1) * POR_PAGINA, contar: true });
    return NextResponse.json({ total: r.total, pagina, porPagina: POR_PAGINA, maxDescarga: MAX_DESCARGA, registros: r.registros });
  } catch (e) {
    if (e instanceof ErrorBusqueda) return NextResponse.json({ error: e.message }, { status: e.status });
    return errorComex(e, "No se pudo traer el detalle. Probá acotar el período o el producto.");
  }
}
