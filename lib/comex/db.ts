import { Pool } from "pg";
import { NextResponse } from "next/server";

// Base de comercio exterior (Postgres en el VPS). Solo lectura desde RADAR.
const globalComex = globalThis as unknown as { comexPool?: Pool };

export function comexDb(): Pool | null {
  const url = process.env.COMEX_DATABASE_URL;
  if (!url) return null;
  if (!globalComex.comexPool) {
    globalComex.comexPool = new Pool({ connectionString: url, max: 3, statement_timeout: 20000, connectionTimeoutMillis: 8000 });
  }
  return globalComex.comexPool;
}

// Devuelve [desde, hasta] en AAAAMM según el rango pedido ("12", "24" o "todo")
// tomando como último mes el más reciente cargado.
export async function rangoPeriodos(db: Pool, rango: string | null): Promise<{ desde: number; hasta: number; ultimo: number | null; primero: number | null }> {
  const { rows } = await db.query<{ primero: number | null; ultimo: number | null }>(
    "select min(periodo) as primero, max(periodo) as ultimo from comex_carga"
  );
  const primero = rows[0]?.primero ?? null;
  const ultimo = rows[0]?.ultimo ?? null;
  if (!ultimo || !primero) return { desde: 0, hasta: 0, ultimo, primero };
  if (rango === "todo") return { desde: primero, hasta: ultimo, ultimo, primero };
  // Rango a medida: "AAAAMM-AAAAMM" (De / a por mes y año).
  const m2 = /^(\d{6})-(\d{6})$/.exec(rango ?? "");
  if (m2) {
    const ok = (v: number) => v % 100 >= 1 && v % 100 <= 12;
    let d = Number(m2[1]), h = Number(m2[2]);
    if (ok(d) && ok(h)) {
      if (d > h) [d, h] = [h, d];
      return { desde: Math.max(d, primero), hasta: Math.min(h, ultimo), ultimo, primero };
    }
  }
  const meses = rango === "24" ? 24 : 12;
  let a = Math.floor(ultimo / 100);
  let m = (ultimo % 100) - (meses - 1);
  while (m <= 0) { m += 12; a--; }
  return { desde: Math.max(a * 100 + m, primero), hasta: ultimo, ultimo, primero };
}

// Acepta 8471, 847130, 84713012, 8471.30.12 y devuelve el prefijo con el formato de ARCA.
export function normalizarNcm(raw: string): string | null {
  const d = raw.replace(/\D/g, "");
  if (d.length < 2 || d.length > 11) return null;
  const partes = [d.slice(0, 4), d.slice(4, 6), d.slice(6, 8), d.slice(8)].filter(Boolean);
  return partes.join(".");
}

export const n = (v: unknown) => Number(v ?? 0);

// Si el problema es llegar a la base (puerto cerrado, clave mal, VPS apagado) lo dice claro;
// si no, devuelve el mensaje de la consulta.
export function errorComex(e: unknown, mensaje: string, status = 502) {
  const err = e as { code?: string; message?: string };
  const texto = `${err?.code ?? ""} ${err?.message ?? ""}`;
  if (/ECONNREFUSED|ETIMEDOUT|EHOSTUNREACH|ENOTFOUND|timeout exceeded when trying to connect|Connection terminated/i.test(texto)) {
    console.error("comex: sin conexión con la base", texto);
    return NextResponse.json({ error: "No se pudo conectar con la base de comercio exterior (el servidor no responde en ese puerto)." }, { status: 503 });
  }
  if (/28P01|password authentication failed/i.test(texto)) {
    console.error("comex: clave rechazada", texto);
    return NextResponse.json({ error: "La base de comercio exterior rechazó el usuario o la contraseña configurados." }, { status: 503 });
  }
  console.error("comex:", texto);
  return NextResponse.json({ error: mensaje }, { status });
}
