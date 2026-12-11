import { Pool } from "pg";

// Base de comercio exterior (Postgres en el VPS). Solo lectura desde RADAR.
const globalComex = globalThis as unknown as { comexPool?: Pool };

export function comexDb(): Pool | null {
  const url = process.env.COMEX_DATABASE_URL;
  if (!url) return null;
  if (!globalComex.comexPool) {
    globalComex.comexPool = new Pool({ connectionString: url, max: 3, statement_timeout: 20000 });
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
  const meses = rango === "24" ? 24 : 12;
  let a = Math.floor(ultimo / 100);
  let m = (ultimo % 100) - (meses - 1);
  while (m <= 0) { m += 12; a--; }
  return { desde: Math.max(a * 100 + m, primero), hasta: ultimo, ultimo, primero };
}

// Acepta 4703, 470329, 47032900, 4703.29.00 y devuelve el prefijo con el formato de ARCA.
export function normalizarNcm(raw: string): string | null {
  const d = raw.replace(/\D/g, "");
  if (d.length < 2 || d.length > 11) return null;
  const partes = [d.slice(0, 4), d.slice(4, 6), d.slice(6, 8), d.slice(8)].filter(Boolean);
  return partes.join(".");
}

export const n = (v: unknown) => Number(v ?? 0);
