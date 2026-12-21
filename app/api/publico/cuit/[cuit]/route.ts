import { NextRequest, NextResponse } from "next/server";
import { comexDb } from "@/lib/comex/db";
import { ipDe, permitido } from "@/lib/publico/limite";
import { esPersonaHumana } from "@/lib/legal";

// Vista previa gratuita de un CUIT para la página de inicio (sin login):
// nombre, estado en ARCA y si figura como importador. El informe completo
// (BCRA, score, apócrifos, comercio exterior) requiere cuenta.
const ARCANUM_URL = process.env.ARCANUM_URL;
const ARCANUM_API_KEY = process.env.ARCANUM_API_KEY;
const ARCANUM_CUIT = process.env.ARCANUM_CUIT;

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

  let denominacion: string | null = null, estado: string | null = null, limitada = false;
  if (ARCANUM_URL && ARCANUM_API_KEY && ARCANUM_CUIT) {
    try {
      const r = await fetch(`${ARCANUM_URL}/api/padron/a5/${cuit}?cuit=${ARCANUM_CUIT}`, {
        headers: { "X-API-Key": ARCANUM_API_KEY }, cache: "no-store", signal: AbortSignal.timeout(10000),
      });
      if (r.ok) {
        const b = await r.json();
        const g = b?.datos?.datosGenerales;
        denominacion = g?.razonSocial || [g?.nombre, g?.apellido].filter(Boolean).join(" ") || null;
        estado = g?.estadoClave ?? null;
        limitada = Array.isArray(b?.datos?.errorConstancia?.error) && b.datos.errorConstancia.error.length > 0;
      }
    } catch { /* sin datos de ARCA */ }
  }

  let importador: boolean | null = null;
  const db = comexDb();
  if (db) {
    try {
      const q = await db.query<{ nombre: string }>("select nombre from comex_importador where cuit = $1 limit 1", [cuit]);
      importador = q.rows.length > 0;
      // Si ARCA no respondió, sirven de referencia el padrón o el nombre publicado como importador.
      if (!denominacion) {
        const p = await db.query<{ denominacion: string }>("select denominacion from comex_padron where cuit = $1", [cuit]).catch(() => ({ rows: [] as { denominacion: string }[] }));
        denominacion = p.rows[0]?.denominacion ?? (q.rows[0] ? q.rows[0].nombre.replace(/#/g, "Ñ") : null);
      }
    } catch { /* base de comercio exterior no disponible */ }
  }

  if (!denominacion && !estado && !limitada && !importador) {
    return NextResponse.json({ error: "No encontramos datos públicos para ese CUIT." }, { status: 404 });
  }
  const v: Vista = { cuit, denominacion, estado, limitada, importador };
  cache.set(cuit, { t: Date.now(), v });
  if (cache.size > 5000) cache.clear();
  return NextResponse.json(v);
}
