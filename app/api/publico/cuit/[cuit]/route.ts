import { NextRequest, NextResponse } from "next/server";
import { comexDb } from "@/lib/comex/db";
import { ipDe, permitido } from "@/lib/publico/limite";
import { esPersonaHumana } from "@/lib/legal";

// Vista previa gratuita de un CUIT para la página de inicio (sin login):
// nombre, estado en ARCA y si figura como importador. El informe completo
// (BCRA, score, apócrifos, comercio exterior) requiere cuenta.

type Vista = { cuit: string; denominacion: string | null; estado: string | null; limitada: boolean; importador: boolean | null; humana?: boolean };
const cache = new Map<string, { t: number; v: Vista }>();
const UN_DIA = 24 * 60 * 60 * 1000;

function cuitValido(c: string) {
  if (!/^\d{11}$/.test(c)) return false;
  const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const s = pesos.reduce((acc, p, i) => acc + p * Number(c[i]), 0);
  let dv = 11 - (s % 11);
  if (dv === 11) dv = 0;
  if (dv === 10) dv = 9;
  return dv === Number(c[10]);
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ cuit: string }> }) {
  const cuit = (await params).cuit.replace(/\D/g, "");
  if (!cuitValido(cuit)) return NextResponse.json({ error: "Revisá el CUIT: tiene que tener 11 dígitos válidos." }, { status: 400 });

  // Personas humanas: sin login no se muestra nada (Ley 25.326). Se invita a crear cuenta.
  if (esPersonaHumana(cuit)) {
    return NextResponse.json({ cuit, denominacion: null, estado: null, limitada: false, importador: null, humana: true } satisfies Vista);
  }

  const enCache = cache.get(cuit);
  if (enCache && Date.now() - enCache.t < UN_DIA) return NextResponse.json(enCache.v);

  const ip = ipDe(request);
  if (!permitido(ip, "cuit", 10, 10 * 60 * 1000) || !permitido("todas", "cuit-global", 600, 60 * 60 * 1000)) {
    return NextResponse.json({ error: "Hiciste muchas consultas seguidas. Creá una cuenta gratis para seguir consultando." }, { status: 429 });
  }

  let denominacion: string | null = null, estado: string | null = null;
  const limitada = false;
  let importador: boolean | null = null;
  const db = comexDb();
  if (db) {
    try {
      // Base propia: Registro Nacional de Sociedades (razón social completa) y padrón de ARCA.
      const [soc, pad, imp] = await Promise.all([
        db.query<{ razon_social: string | null }>("select razon_social from arca_sociedad where cuit = $1", [cuit]).catch(() => ({ rows: [] as { razon_social: string | null }[] })),
        db.query<{ denominacion: string; activo: boolean }>(
          `select denominacion, (ganancias in ('AC','AN','EX','XN') or iva in ('AC','AN','EX','XN') or coalesce(monotributo,'NI') <> 'NI' or empleador = 'S') activo
           from arca_padron where cuit = $1`, [cuit]).catch(() => ({ rows: [] as { denominacion: string; activo: boolean }[] })),
        db.query<{ nombre: string }>("select nombre from comex_importador where cuit = $1 limit 1", [cuit]),
      ]);
      denominacion = soc.rows[0]?.razon_social || pad.rows[0]?.denominacion || (imp.rows[0] ? imp.rows[0].nombre.replace(/#/g, "Ñ") : null);
      estado = pad.rows[0]?.activo ? "ACTIVO" : null;
      importador = imp.rows.length > 0;
    } catch { /* base no disponible */ }
  }

  if (!denominacion && !estado && !limitada && !importador) {
    return NextResponse.json({ error: "No encontramos datos públicos para ese CUIT." }, { status: 404 });
  }
  const v: Vista = { cuit, denominacion, estado, limitada, importador };
  cache.set(cuit, { t: Date.now(), v });
  if (cache.size > 5000) cache.clear();
  return NextResponse.json(v);
}
