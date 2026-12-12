import { comexDb } from "@/lib/comex/db";

// Números y novedades para la página de inicio (sin login), con caché de 6 horas.
export type Resumen = {
  importadores: number; empresas: number | null; primero: number | null; ultimo: number | null;
  ranking: { nombre: string; fob: number }[];
  nuevos: { nombre: string; fob: number }[];
};
let cache: { t: number; v: Resumen } | null = null;
const n = (x: unknown) => Number(x) || 0;
const legible = (s: string) => s.replace(/#/g, "Ñ");

export async function resumenPublico(): Promise<Resumen | null> {
  if (cache && Date.now() - cache.t < 6 * 3600 * 1000) return cache.v;
  const db = comexDb();
  if (!db) return null;
  try {
    const m = await db.query("select min(periodo) primero, max(periodo) ultimo, max(periodo) filter (where items > 0) ultimo_detalle from comex_carga");
    const { primero, ultimo, ultimo_detalle } = m.rows[0] ?? {};
    const [imp, emp, ranking, nuevos] = await Promise.all([
      db.query("select count(*) n from comex_importador where cuit is not null"),
      db.query("select case when to_regclass('comex_padron') is null then null else (select reltuples::bigint from pg_class where oid = 'comex_padron'::regclass) end n").catch(() => ({ rows: [{ n: null }] })),
      db.query(
        `select m.nombre, sum(i.fob_usd) fob from comex_importador_mes i join comex_importador m on m.id = i.importador_id
         where i.periodo = $1 group by m.nombre order by fob desc limit 10`, [ultimo_detalle ?? 0]),
      // Importadores cuyo primer despacho en la base es el último mes cargado.
      db.query(
        `select m.nombre, i.fob_usd fob from comex_importador_mes i join comex_importador m on m.id = i.importador_id
         where i.periodo = $1 and not exists (select 1 from comex_importador_mes a where a.importador_id = i.importador_id and a.periodo < $1)
         order by i.fob_usd desc limit 10`, [ultimo_detalle ?? 0]),
    ]);
    const v: Resumen = {
      importadores: n(imp.rows[0]?.n),
      empresas: emp.rows[0]?.n === null || emp.rows[0]?.n === undefined ? null : Math.max(0, n(emp.rows[0].n)),
      primero: primero ?? null,
      ultimo: ultimo_detalle ?? ultimo ?? null,
      ranking: ranking.rows.map((x) => ({ nombre: legible(x.nombre), fob: n(x.fob) })),
      nuevos: nuevos.rows.map((x) => ({ nombre: legible(x.nombre), fob: n(x.fob) })),
    };
    cache = { t: Date.now(), v };
    return v;
  } catch {
    return null;
  }
}
