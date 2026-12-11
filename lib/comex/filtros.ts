import type { Pool } from "pg";
import { normalizarNcm, rangoPeriodos } from "@/lib/comex/db";

// Filtros de la búsqueda combinada (estilo "Mis búsquedas"): se pueden sumar varios valores por criterio.
export type Filtros = {
  desde: number;
  hasta: number;
  ncm: string[];        // prefijos de posición arancelaria
  palabra: string;      // texto libre, se busca en la descripción de la nomenclatura
  imp: number[];        // ids de importador
  pais: string[];       // país de origen
  via: string[];
  aduana: string[];
};

const lista = (v: string | null) => (v ?? "").split(",").map((x) => x.trim()).filter(Boolean);
const codigo = (x: string) => x.replace(/[^\dA-Za-z]/g, "").slice(0, 6);

function mesValido(v: string | null): number | null {
  if (!v || !/^\d{6}$/.test(v)) return null;
  const n = Number(v);
  return n % 100 >= 1 && n % 100 <= 12 ? n : null;
}

export async function leerFiltros(db: Pool, sp: URLSearchParams): Promise<{ filtros: Filtros; primero: number | null; ultimo: number | null }> {
  const r = await rangoPeriodos(db, "12");
  let desde = mesValido(sp.get("desde")) ?? r.desde;
  let hasta = mesValido(sp.get("hasta")) ?? r.hasta;
  if (desde > hasta) [desde, hasta] = [hasta, desde];
  return {
    primero: r.primero,
    ultimo: r.ultimo,
    filtros: {
      desde,
      hasta,
      ncm: lista(sp.get("ncm")).map(normalizarNcm).filter((x): x is string => !!x).slice(0, 20),
      palabra: (sp.get("palabra") ?? "").trim().slice(0, 80),
      imp: lista(sp.get("imp")).map(Number).filter((x) => Number.isInteger(x) && x > 0).slice(0, 50),
      pais: lista(sp.get("pais")).map(codigo).filter(Boolean).slice(0, 50),
      via: lista(sp.get("via")).map(codigo).filter(Boolean).slice(0, 10),
      aduana: lista(sp.get("aduana")).map(codigo).filter(Boolean).slice(0, 50),
    },
  };
}

// Palabras → posiciones de la nomenclatura cuya descripción las contiene todas.
// Devuelve null si la tabla de descripciones todavía está vacía.
export async function posicionesPorPalabra(db: Pool, palabra: string): Promise<string[] | null> {
  const hay = await db.query("select exists (select 1 from comex_ncm) as hay");
  if (!hay.rows[0]?.hay) return null;
  // Cada palabra tiene que aparecer como comienzo de palabra ("vino" encuentra "vinos" pero no "bovino").
  const palabras = palabra.split(/\s+/).map((p) => p.replace(/[^\p{L}\p{N}]/gu, "")).filter((p) => p.length >= 2).slice(0, 6);
  if (!palabras.length) return [];
  const cond = palabras.map((_, i) => `translate(lower(descripcion), 'áéíóúüñ', 'aeiouun') ~ ('\\m' || translate(lower($${i + 1}), 'áéíóúüñ', 'aeiouun'))`).join(" and ");
  const { rows } = await db.query<{ codigo: string }>(
    `select codigo from comex_ncm where ${cond} order by codigo limit 300`,
    palabras
  );
  return rows.map((x) => x.codigo);
}

// Arma el "where" sobre una tabla con alias i (comex_impo o comex_impo_item).
export function armarWhere(f: Filtros, posicionesPalabra: string[] | null) {
  const args: unknown[] = [f.desde, f.hasta];
  const cond = ["i.periodo between $1 and $2"];
  const p = (v: unknown) => { args.push(v); return `$${args.length}`; };
  if (f.ncm.length) cond.push(`(${f.ncm.map((x) => `i.ncm like ${p(x + "%")}`).join(" or ")})`);
  if (posicionesPalabra) cond.push(`i.ncm like any(${p(posicionesPalabra.map((x) => x + "%"))}::text[])`);
  if (f.imp.length) cond.push(`i.importador_id = any(${p(f.imp)}::int[])`);
  if (f.pais.length) cond.push(`i.pais_origen = any(${p(f.pais)}::text[])`);
  if (f.via.length) cond.push(`i.via = any(${p(f.via)}::text[])`);
  if (f.aduana.length) cond.push(`i.aduana = any(${p(f.aduana)}::text[])`);
  return { where: cond.join(" and "), args };
}
