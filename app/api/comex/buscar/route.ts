import { NextRequest, NextResponse } from "next/server";
import { comexContexto } from "@/lib/comex/auth";
import { ErrorBusqueda, ejecutarBusqueda } from "@/lib/comex/buscar";

// Búsqueda combinada: producto (posición o palabra) + importador + país + vía + aduana + meses.
export async function GET(request: NextRequest) {
  const ctx = await comexContexto();
  if (ctx.error) return ctx.error;
  try {
    return NextResponse.json(await ejecutarBusqueda(ctx.db, request.nextUrl.searchParams));
  } catch (e) {
    if (e instanceof ErrorBusqueda) return NextResponse.json({ error: e.message }, { status: e.status });
    return NextResponse.json({ error: "No se pudo completar la búsqueda. Si elegiste un período muy largo sin producto ni importador, probá acotarlo." }, { status: 502 });
  }
}
