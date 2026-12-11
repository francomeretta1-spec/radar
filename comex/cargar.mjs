#!/usr/bin/env node
// Carga las importaciones mensuales de ARCA ("Información agregada de comercio exterior")
// en la base Postgres de comex.
//
// Uso:
//   COMEX_DATABASE_URL=postgres://... node comex/cargar.mjs 202610            (un mes, lo baja de ARCA)
//   COMEX_DATABASE_URL=postgres://... node comex/cargar.mjs 201702 202611     (un rango de meses)
//   COMEX_DATABASE_URL=postgres://... node comex/cargar.mjs --archivo 202610.zip
//
// Volver a cargar un mes lo reemplaza (no duplica).

import fs from "node:fs";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import yauzl from "yauzl";
import pg from "pg";

const URL_ARCA =
  "https://www.afip.gob.ar/operadoresComercioExterior/informacionAgregada/download.aspx?filename=";

function meses(desde, hasta) {
  const out = [];
  let a = Math.floor(desde / 100), m = desde % 100;
  while (a * 100 + m <= hasta) {
    out.push(a * 100 + m);
    m++;
    if (m > 12) { m = 1; a++; }
  }
  return out;
}

async function bajar(periodo) {
  const destino = path.join(os.tmpdir(), `comex_${periodo}.zip`);
  const res = await fetch(URL_ARCA + `${periodo}.zip`);
  if (!res.ok || !res.body) throw new Error(`ARCA respondió ${res.status} para ${periodo}`);
  await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(destino));
  const firma = Buffer.alloc(2);
  const fd = fs.openSync(destino, "r");
  fs.readSync(fd, firma, 0, 2, 0);
  fs.closeSync(fd);
  if (firma.toString() !== "PK") throw new Error(`Lo que bajó para ${periodo} no es un ZIP (¿mes no publicado?)`);
  return destino;
}

function abrirImpo(zipPath) {
  return new Promise((resolve, reject) => {
    yauzl.open(zipPath, { lazyEntries: true }, (err, zip) => {
      if (err) return reject(err);
      zip.on("entry", (e) => {
        if (/^impo_\d{6}\.lst$/i.test(path.basename(e.fileName))) {
          zip.openReadStream(e, (err2, stream) => (err2 ? reject(err2) : resolve({ stream, nombre: e.fileName })));
        } else zip.readEntry();
      });
      zip.on("end", () => reject(new Error("El ZIP no tiene archivo impo_AAAAMM.lst")));
      zip.readEntry();
    });
  });
}

const num = (s) => {
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
};

// Lee el archivo de importaciones y lo resume. Cada ítem de un despacho aparece una vez por
// impuesto pagado, así que se cuenta una sola vez por (despacho, ítem).
async function resumir(stream) {
  const rl = readline.createInterface({ input: stream.setEncoding("latin1"), crlfDelay: Infinity });
  let col = null;
  const vistos = new Set();
  const grupos = new Map();
  const porImportador = new Map();
  let lineas = 0;
  for await (const linea of rl) {
    const p = linea.split("'").map((x) => x.trim());
    if (p.length < 10) continue;
    if (p[0] === "ADU") {
      if (!col) {
        const idx = (n, desde = 0) => p.indexOf(n, desde);
        const pai = idx("PAI");
        col = {
          adu: idx("ADU"), dest: idx("DESTINACION"), item: idx("NUM_ITEM"), fecha: idx("FECHA_"),
          imp: idx("NOMBRE_IMPORTADOR"), via: idx("M"), un: idx("UN"), cant: idx("CANT_UNIDAD_MEDIDA"),
          fob: idx("FOB_DOLAR"), pais: pai, ncm: idx("POS_NCM"),
        };
        const faltan = Object.entries(col).filter(([, v]) => v < 0).map(([k]) => k);
        if (faltan.length) throw new Error(`Formato desconocido, faltan columnas: ${faltan.join(", ")}. Encabezado: ${linea.trim().slice(0, 300)}`);
      }
      continue;
    }
    if (!col || p[0].startsWith("-")) continue;
    lineas++;
    const clave = p[col.dest] + "|" + p[col.item];
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    const imp = p[col.imp] || "(SIN NOMBRE)";
    const g = [imp, p[col.ncm], p[col.pais], p[col.adu], p[col.via], p[col.un]].join("\u0001");
    let r = grupos.get(g);
    if (!r) { r = { cantidad: 0, fob: 0, items: 0, despachos: new Set() }; grupos.set(g, r); }
    r.cantidad += num(p[col.cant]);
    r.fob += num(p[col.fob]);
    r.items++;
    r.despachos.add(p[col.dest]);
    let t = porImportador.get(imp);
    if (!t) { t = { fob: 0, despachos: new Set() }; porImportador.set(imp, t); }
    t.fob += num(p[col.fob]);
    t.despachos.add(p[col.dest]);
  }
  if (!col) throw new Error("No se encontró el encabezado del archivo de importaciones");
  return { grupos, porImportador, items: vistos.size, lineas };
}

async function guardar(db, periodo, grupos, porImportador) {
  const filas = [...grupos.entries()].map(([k, r]) => {
    const [imp, ncm, pais, adu, via, un] = k.split("\u0001");
    return { imp, ncm, pais, adu, via, un, cantidad: r.cantidad, fob: Math.round(r.fob * 100) / 100, items: r.items, despachos: r.despachos.size };
  });
  const nombres = [...new Set(filas.map((f) => f.imp))];
  await db.query("begin");
  try {
    await db.query("insert into comex_importador (nombre) select unnest($1::text[]) on conflict (nombre) do nothing", [nombres]);
    const { rows } = await db.query("select id, nombre from comex_importador where nombre = any($1::text[])", [nombres]);
    const ids = new Map(rows.map((r) => [r.nombre, r.id]));
    await db.query("delete from comex_impo where periodo = $1", [periodo]);
    const LOTE = 5000;
    for (let i = 0; i < filas.length; i += LOTE) {
      const l = filas.slice(i, i + LOTE);
      await db.query(
        `insert into comex_impo (periodo, importador_id, ncm, pais_origen, aduana, via, unidad, cantidad, fob_usd, items, despachos)
         select $1, * from unnest($2::int[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::numeric[], $9::numeric[], $10::int[], $11::int[])`,
        [periodo, l.map((f) => ids.get(f.imp)), l.map((f) => f.ncm), l.map((f) => f.pais), l.map((f) => f.adu),
          l.map((f) => f.via), l.map((f) => f.un), l.map((f) => f.cantidad), l.map((f) => f.fob),
          l.map((f) => f.items), l.map((f) => f.despachos)]
      );
    }
    await db.query("delete from comex_importador_mes where periodo = $1", [periodo]);
    const tot = [...porImportador.entries()];
    for (let i = 0; i < tot.length; i += LOTE) {
      const l = tot.slice(i, i + LOTE);
      await db.query(
        `insert into comex_importador_mes (periodo, importador_id, despachos, fob_usd)
         select $1, * from unnest($2::int[], $3::int[], $4::numeric[])`,
        [periodo, l.map(([imp]) => ids.get(imp)), l.map(([, t]) => t.despachos.size), l.map(([, t]) => Math.round(t.fob * 100) / 100)]
      );
    }
    const fobTotal = filas.reduce((s, f) => s + f.fob, 0);
    const items = filas.reduce((s, f) => s + f.items, 0);
    await db.query(
      `insert into comex_carga (periodo, filas, items, fob_usd) values ($1,$2,$3,$4)
       on conflict (periodo) do update set filas = excluded.filas, items = excluded.items, fob_usd = excluded.fob_usd, cargado_en = now()`,
      [periodo, filas.length, items, fobTotal]
    );
    await db.query("commit");
    return { filas: filas.length, items, fobTotal };
  } catch (e) {
    await db.query("rollback");
    throw e;
  }
}

// Si el ZIP tiene detalles raros que la librería no acepta, se usa el comando unzip del sistema.
async function abrirImpoTolerante(zipPath) {
  try {
    return await abrirImpo(zipPath);
  } catch (e) {
    const lista = await new Promise((resolve, reject) => {
      let out = "";
      const p = spawn("unzip", ["-Z1", zipPath]);
      p.stdout.on("data", (d) => (out += d));
      p.on("error", () => reject(e));
      p.on("close", () => resolve(out.split("\n").map((x) => x.trim())));
    });
    const nombre = lista.find((x) => /^impo_\d{6}\.lst$/i.test(path.basename(x)));
    if (!nombre) throw e;
    return { stream: spawn("unzip", ["-p", zipPath, nombre]).stdout, nombre };
  }
}

async function cargar(db, zipPath, periodoForzado) {
  const t0 = Date.now();
  const { stream, nombre } = await abrirImpoTolerante(zipPath);
  const periodo = periodoForzado ?? Number(nombre.match(/(\d{6})/)[1]);
  const { grupos, porImportador } = await resumir(stream);
  const r = await guardar(db, periodo, grupos, porImportador);
  console.log(`${periodo}: ${r.items.toLocaleString("es-AR")} ítems, ${r.filas.toLocaleString("es-AR")} filas, USD ${Math.round(r.fobTotal).toLocaleString("es-AR")} FOB (${Math.round((Date.now() - t0) / 1000)} s)`);
}

async function main() {
  const args = process.argv.slice(2);
  const url = process.env.COMEX_DATABASE_URL;
  if (!url) throw new Error("Falta la variable COMEX_DATABASE_URL");
  const db = new pg.Client({ connectionString: url });
  await db.connect();
  try {
    if (args[0] === "--archivo") {
      for (const a of args.slice(1)) await cargar(db, a);
      return;
    }
    const desde = Number(args[0]);
    const hasta = Number(args[1] ?? args[0]);
    if (!/^\d{6}$/.test(String(desde)) || !/^\d{6}$/.test(String(hasta))) {
      throw new Error("Uso: node comex/cargar.mjs AAAAMM [AAAAMM]  |  node comex/cargar.mjs --archivo archivo.zip");
    }
    let errores = 0;
    for (const periodo of meses(desde, hasta)) {
      try {
        const zip = await bajar(periodo);
        await cargar(db, zip, periodo);
        fs.rmSync(zip, { force: true });
      } catch (e) {
        errores++;
        console.error(`${periodo}: ERROR ${e.message}`);
      }
    }
    if (errores) process.exitCode = 1;
  } finally {
    await db.end();
  }
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
