import type { Pool } from "pg";
import { normalizarNcm, rangoPeriodos } from "@/lib/comex/db";

// Filtros de la búsqueda combinada (estilo "Mis búsquedas"): se pueden sumar varios valores por criterio.
export type Flujo = "impo" | "expo";

export type Filtros = {
  flujo: Flujo;         // importaciones o exportaciones
  desde: number;
  hasta: number;
  ncm: string[];        // prefijos de posición arancelaria
  palabra: string;      // texto libre, se busca en la descripción de la nomenclatura
  imp: number[];        // ids de importador (solo importaciones)
  pais: string[];       // país de origen (impo) o de destino (expo)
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
      flujo: sp.get("flujo") === "expo" ? "expo" : "impo",
      desde,
      hasta,
      ncm: lista(sp.get("ncm")).map(normalizarNcm).filter((x): x is string => !!x).slice(0, 20),
      palabra: (sp.get("palabra") ?? "").trim().slice(0, 80),
      imp: sp.get("flujo") === "expo" ? [] : lista(sp.get("imp")).map(Number).filter((x) => Number.isInteger(x) && x > 0).slice(0, 50),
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

// Kilos de un renglón de comex_impo según su unidad (kg, kg netos, toneladas, gramos).
const KG = "case unidad when '01' then cantidad when '61' then cantidad when '29' then cantidad * 1000 when '14' then cantidad / 1000 end";

// Las dos fuentes de una búsqueda, con las mismas columnas para que armarWhere sirva igual:
//  - detalle: por país, vía y aduana (y por importador en las importaciones con detalle).
//  - total: por producto y mes, completo. ARCA no publica los cruces país/vía/aduana con menos de
//    3 declaraciones, así que en exportaciones y en los meses de importación con solo totales
//    el detalle suma menos que el total por producto.
export type Fuentes = { detalle: string; total: string; mesesSoloTotales: number[]; parcial: boolean };

export async function fuentes(db: Pool, f: Filtros): Promise<Fuentes> {
  const cols = (pais: string, extra: string) => `periodo, ${extra}, ncm, ${pais} pais_origen, aduana, via, unidad, cantidad, fob_usd, declaraciones items, peso_neto_kg kg`;
  const colsTotal = "periodo, null::int importador_id, ncm, null::text pais_origen, null::text aduana, null::text via, unidad, cantidad, fob_usd, declaraciones items, peso_neto_kg kg";
  if (f.flujo === "expo") {
    return {
      detalle: `(select ${cols("pais_destino", "null::int importador_id")} from comex_expo)`,
      total: `(select ${colsTotal} from comex_expo_total)`,
      mesesSoloTotales: [],
      parcial: true,
    };
  }
  const base = `select periodo, importador_id, ncm, pais_origen, aduana, via, unidad, cantidad, fob_usd, items, ${KG} kg from comex_impo`;
  // Meses de 2017-2018 en los que ARCA publicó solo totales, sin importador.
  let meses: number[] = [];
  if (!f.imp.length) {
    const r = await db.query<{ periodo: number }>(
      "select periodo from comex_carga where filas = 0 and impo_agregado_filas > 0 and periodo between $1 and $2 order by periodo",
      [f.desde, f.hasta]
    );
    meses = r.rows.map((x) => Number(x.periodo)).filter(Number.isInteger);
  }
  if (!meses.length) return { detalle: `(${base})`, total: `(${base})`, mesesSoloTotales: [], parcial: false };
  const en = `where periodo in (${meses.join(",")})`;
  return {
    detalle: `(${base} union all select ${cols("pais_origen", "null::int")} from comex_impo_agregado ${en})`,
    total: `(${base} union all select ${colsTotal} from comex_impo_agregado_total ${en})`,
    mesesSoloTotales: meses,
    parcial: true,
  };
}
