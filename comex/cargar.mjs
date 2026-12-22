#!/usr/bin/env node
// Carga los datos de comercio exterior que publica ARCA ("Información agregada de comercio exterior")
// en la base Postgres de comex: el detalle de cada ítem importado (con sus impuestos), las
// exportaciones agregadas y los resúmenes que usa RADAR.
//
// Uso:
//   node comex/cargar.mjs 202610                  un mes (lo baja de ARCA)
//   node comex/cargar.mjs 201702 202611           un rango de meses
//   node comex/cargar.mjs --archivo 202610.zip    desde un ZIP ya descargado
//   node comex/cargar.mjs --padron                asigna CUIT a los importadores con el padrón de ARCA
//                                                 y guarda el padrón completo (arca_padron)
//   node comex/cargar.mjs --apocrifos             carga la base de facturas apócrifas de ARCA (arca_apocrifos)
//   node comex/cargar.mjs --sociedades            carga el Registro Nacional de Sociedades (arca_sociedad)
//   node comex/cargar.mjs --continuo              carga todos los meses que falten desde COMEX_DESDE
//                                                 (por defecto 201702) y vuelve a revisar cada 12 horas;
//                                                 una vez por semana recarga los últimos 3 meses si ARCA los cambió
//
// Archivos ya descargados (opcional): COMEX_PADRON_ARCHIVO, COMEX_APOC_ARCHIVO y COMEX_RNS_ARCHIVO.
// Variables: COMEX_DATABASE_URL (obligatoria), COMEX_GUARDAR_ZIP (carpeta donde guardar los ZIP
// originales, opcional), COMEX_DESDE (AAAAMM, para --continuo).
// Para ahorrar disco: COMEX_IMPUESTOS=total guarda solo el total de impuestos de cada ítem en vez del
// desglose (≈70 MB por mes en vez de ≈250 MB), y COMEX_DETALLE_DESDE=AAAAMM guarda el detalle por ítem
// solo desde ese mes (los meses anteriores quedan solo en los resúmenes).
// Volver a cargar un mes lo reemplaza (no duplica).

import fs from "node:fs";
import crypto from "node:crypto";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { spawn } from "node:child_process";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import yauzl from "yauzl";
import pg from "pg";

const URL_ARCA =
  "https://www.afip.gob.ar/operadoresComercioExterior/informacionAgregada/download.aspx?filename=";
const LOTE = 5000;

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

function mesActual() {
  const d = new Date();
  return d.getFullYear() * 100 + d.getMonth() + 1;
}

function log(msg) {
  console.log(`[${new Date().toISOString().slice(0, 19).replace("T", " ")}] ${msg}`);
}

// ---------- ZIP ----------

async function bajar(periodo, forzar = false) {
  const guardar = process.env.COMEX_GUARDAR_ZIP;
  const destino = guardar
    ? path.join(guardar, `${periodo}.zip`)
    : path.join(os.tmpdir(), `comex_${periodo}.zip`);
  if (!forzar && guardar && fs.existsSync(destino) && fs.statSync(destino).size > 1000) return destino;
  if (guardar) fs.mkdirSync(guardar, { recursive: true });
  const res = await fetch(URL_ARCA + `${periodo}.zip`, { signal: AbortSignal.timeout(20 * 60 * 1000) });
  if (!res.ok || !res.body) throw new Error(`ARCA respondió ${res.status}`);
  const tmp = destino + ".parcial";
  await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(tmp));
  const firma = Buffer.alloc(2);
  const fd = fs.openSync(tmp, "r");
  fs.readSync(fd, firma, 0, 2, 0);
  fs.closeSync(fd);
  if (firma.toString() !== "PK") {
    fs.rmSync(tmp, { force: true });
    throw new Error("lo que bajó no es un ZIP (¿mes todavía no publicado?)");
  }
  fs.renameSync(tmp, destino);
  return destino;
}

function listarZip(zipPath) {
  return new Promise((resolve, reject) => {
    yauzl.open(zipPath, { lazyEntries: true }, (err, zip) => {
      if (err) return reject(err);
      const nombres = [];
      zip.on("entry", (e) => { nombres.push(e.fileName); zip.readEntry(); });
      zip.on("end", () => { zip.close(); resolve(nombres); });
      zip.on("error", reject);
      zip.readEntry();
    });
  });
}

function abrirEntradaYauzl(zipPath, nombre) {
  return new Promise((resolve, reject) => {
    yauzl.open(zipPath, { lazyEntries: true }, (err, zip) => {
      if (err) return reject(err);
      zip.on("entry", (e) => {
        if (e.fileName === nombre) zip.openReadStream(e, (err2, s) => (err2 ? reject(err2) : resolve(s)));
        else zip.readEntry();
      });
      zip.on("end", () => reject(new Error(`no está ${nombre}`)));
      zip.readEntry();
    });
  });
}

function listarUnzip(zipPath) {
  return new Promise((resolve, reject) => {
    let out = "";
    const p = spawn("unzip", ["-Z1", zipPath]);
    p.stdout.on("data", (d) => (out += d));
    p.on("error", reject);
    p.on("close", (code) => (code === 0 ? resolve(out.split("\n").map((x) => x.trim()).filter(Boolean)) : reject(new Error("unzip no pudo leer el ZIP"))));
  });
}

// Algunos ZIP de ARCA tienen detalles que la librería no acepta; en ese caso se usa el comando unzip.
async function abrirZip(zipPath) {
  try {
    const nombres = await listarZip(zipPath);
    return { nombres, abrir: (n) => abrirEntradaYauzl(zipPath, n) };
  } catch {
    const nombres = await listarUnzip(zipPath);
    return { nombres, abrir: async (n) => spawn("unzip", ["-p", zipPath, n]).stdout };
  }
}

// ---------- Lectura de los .lst ----------

// Devuelve los renglones de un .lst como arrays, ya con el encabezado resuelto a nombres de columna.
async function* renglones(stream, primeraColumna) {
  const rl = readline.createInterface({ input: stream.setEncoding("latin1"), crlfDelay: Infinity });
  let encabezado = null;
  for await (const linea of rl) {
    const p = linea.split("'").map((x) => x.trim());
    if (p.length < 5) continue;
    if (p[0] === primeraColumna) { if (!encabezado) encabezado = p; continue; }
    if (!encabezado || p[0].startsWith("-")) continue;
    yield { p, encabezado };
  }
  if (!encabezado) throw new Error(`no se encontró el encabezado (${primeraColumna})`);
}

function columnas(encabezado, nombres) {
  const col = {};
  for (const [clave, nombre, ocurrencia = 1] of nombres) {
    let idx = -1;
    for (let k = 0; k < ocurrencia; k++) idx = encabezado.indexOf(nombre, idx + 1);
    col[clave] = idx;
  }
  const faltan = Object.entries(col).filter(([, v]) => v < 0).map(([k]) => k);
  if (faltan.length) throw new Error(`formato desconocido, faltan columnas: ${faltan.join(", ")}. Encabezado: ${encabezado.join("|")}`);
  return col;
}

const num = (s) => {
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
};

// Copia un texto para no retener en memoria el renglón original (que viene relleno con cientos de espacios).
const plano = (s) => Buffer.from(s, "latin1").toString("latin1");
function internador() {
  const m = new Map();
  return (s) => {
    let v = m.get(s);
    if (v === undefined) { v = plano(s); m.set(v, v); }
    return v;
  };
}

// Cada ítem de un despacho aparece una vez por impuesto pagado, en cualquier orden: se arma un registro por ítem.
async function leerImpo(streams) {
  const items = new Map();
  const comun = internador();
  for (const stream of streams) {
  let col = null;
  for await (const { p, encabezado } of renglones(stream, "ADU")) {
    if (!col) {
      col = columnas(encabezado, [
        ["adu", "ADU"], ["dest", "DESTINACION"], ["item", "NUM_ITEM"], ["imp", "NOMBRE_IMPORTADOR"],
        ["via", "M"], ["un", "UN"], ["cant", "CANT_UNIDAD_MEDIDA"], ["fob", "FOB_DOLAR"], ["fobt", "FOB_TOTAL"],
        ["div", "DIV"], ["po", "PAI", 1], ["pp", "PAI", 2], ["ncm", "POS_NCM"], ["cod", "COD"], ["monto", "MONTO"],
      ]);
    }
    const clave = p[col.dest] + "|" + p[col.item];
    let r = items.get(clave);
    if (!r) {
      r = {
        aduana: comun(p[col.adu]), destinacion: plano(p[col.dest]), item: parseInt(p[col.item], 10) || 0,
        importador: comun(p[col.imp] || "(SIN NOMBRE)"), via: comun(p[col.via]), unidad: comun(p[col.un]),
        cantidad: num(p[col.cant]) ?? 0, fob: num(p[col.fob]) ?? 0, fobTotal: num(p[col.fobt]),
        divisa: comun(p[col.div]), paisOrigen: comun(p[col.po]), paisProcedencia: comun(p[col.pp]), ncm: comun(p[col.ncm]),
        impuestos: [],
      };
      items.set(plano(clave), r);
    }
    const cod = p[col.cod];
    const monto = num(p[col.monto]);
    if (cod && monto !== null) r.impuestos.push(comun(cod), monto);
  }
  }
  return [...items.values()];
}

// Impuestos del ítem como JSON {"codigo": monto}, sumando si un código aparece dos veces.
function impuestosJson(lista) {
  if (process.env.COMEX_IMPUESTOS === "total") {
    let t = 0;
    for (let i = 1; i < lista.length; i += 2) t += lista[i];
    return JSON.stringify({ total: Math.round(t * 100) / 100 });
  }
  const o = {};
  for (let i = 0; i < lista.length; i += 2) o[lista[i]] = Math.round(((o[lista[i]] ?? 0) + lista[i + 1]) * 100) / 100;
  return JSON.stringify(o);
}

async function leerExpo(streams) {
  const filas = [];
  for (const stream of streams) {
  let col = null;
  for await (const { p, encabezado } of renglones(stream, "T")) {
    if (!col) {
      col = columnas(encabezado, [
        ["t", "T"], ["adu", "ADU"], ["ncm", "POS_NCM"], ["pais", "PAI"], ["via", "M"], ["un", "UN"],
        ["peso", "PESO_NETO_KILOS"], ["fob", "MONTO_FOB_DOLAR"], ["decl", "CANT_DECLARACIONES"],
        ["cant", "CANT_UNIDAD_ESTADISTICA"], ["max", "PRECIO_MAX"], ["min", "PRECIO_MIN"], ["prom", "PRECIO_PROMEDIO"],
      ]);
    }
    filas.push([p[col.t], p[col.adu], p[col.ncm], p[col.pais], p[col.via], p[col.un], num(p[col.peso]), num(p[col.fob]),
      parseInt(p[col.decl], 10) || 0, num(p[col.cant]), num(p[col.max]), num(p[col.min]), num(p[col.prom])]);
  }
  }
  return filas;
}

async function leerExpoTotal(streams) {
  const filas = [];
  for (const stream of streams) {
  let col = null;
  for await (const { p, encabezado } of renglones(stream, "FECHA_")) {
    if (!col) {
      col = columnas(encabezado, [
        ["ncm", "POS_NCM"], ["un", "UN"], ["peso", "PESO_NETO_KILOS"], ["fob", "MONTO_FOB_DOLAR"],
        ["decl", "CANT_DECLARACIONES"], ["cant", "CANT_UNIDAD_ESTADISTICA"], ["max", "PRECIO_MAX"],
        ["min", "PRECIO_MIN"], ["prom", "PRECIO_PROMEDIO"],
      ]);
    }
    filas.push([p[col.ncm], p[col.un], num(p[col.peso]), num(p[col.fob]), parseInt(p[col.decl], 10) || 0,
      num(p[col.cant]), num(p[col.max]), num(p[col.min]), num(p[col.prom])]);
  }
  }
  return filas;
}

// ---------- Base ----------

async function insertarPorLotes(db, sql, filas, aColumnas) {
  for (let i = 0; i < filas.length; i += LOTE) {
    await db.query(sql, aColumnas(filas.slice(i, i + LOTE)));
  }
}

async function guardar(db, periodo, { items, expo, expoTotal, impoAgregado, impoTotal }) {
  const nombres = [...new Set(items.map((f) => f.importador))];
  await db.query("begin");
  try {
    await db.query("insert into comex_importador (nombre) select unnest($1::text[]) on conflict (nombre) do nothing", [nombres]);
    const { rows } = await db.query("select id, nombre from comex_importador where nombre = any($1::text[])", [nombres]);
    const ids = new Map(rows.map((r) => [r.nombre, r.id]));

    for (const t of ["comex_impo_item", "comex_impo", "comex_importador_mes", "comex_expo", "comex_expo_total", "comex_impo_agregado", "comex_impo_agregado_total"]) {
      await db.query(`delete from ${t} where periodo = $1`, [periodo]);
    }

    await insertarPorLotes(db,
      `insert into comex_impo_item (periodo, aduana, destinacion, item, importador_id, via, unidad, cantidad, fob_usd,
         fob_total_despacho, divisa, pais_origen, pais_procedencia, ncm, impuestos)
       select ${periodo}, * from unnest($1::text[], $2::text[], $3::int[], $4::int[], $5::text[], $6::text[], $7::numeric[],
         $8::numeric[], $9::numeric[], $10::text[], $11::text[], $12::text[], $13::text[], $14::jsonb[])`,
      items,
      (l) => [l.map((f) => f.aduana), l.map((f) => f.destinacion), l.map((f) => f.item), l.map((f) => ids.get(f.importador)),
        l.map((f) => f.via), l.map((f) => f.unidad), l.map((f) => f.cantidad), l.map((f) => f.fob), l.map((f) => f.fobTotal),
        l.map((f) => f.divisa), l.map((f) => f.paisOrigen), l.map((f) => f.paisProcedencia), l.map((f) => f.ncm),
        l.map((f) => impuestosJson(f.impuestos))]);

    await insertarPorLotes(db,
      `insert into comex_expo (periodo, tipo, aduana, ncm, pais_destino, via, unidad, peso_neto_kg, fob_usd, declaraciones,
         cantidad, precio_max, precio_min, precio_promedio)
       select ${periodo}, * from unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::numeric[],
         $8::numeric[], $9::int[], $10::numeric[], $11::numeric[], $12::numeric[], $13::numeric[])`,
      expo, (l) => l[0] ? l[0].map((_, c) => l.map((f) => f[c])) : []);

    await insertarPorLotes(db,
      `insert into comex_expo_total (periodo, ncm, unidad, peso_neto_kg, fob_usd, declaraciones, cantidad, precio_max,
         precio_min, precio_promedio)
       select ${periodo}, * from unnest($1::text[], $2::text[], $3::numeric[], $4::numeric[], $5::int[], $6::numeric[],
         $7::numeric[], $8::numeric[], $9::numeric[])`,
      expoTotal, (l) => l[0] ? l[0].map((_, c) => l.map((f) => f[c])) : []);

    await insertarPorLotes(db,
      `insert into comex_impo_agregado (periodo, tipo, aduana, ncm, pais_origen, via, unidad, peso_neto_kg, fob_usd, declaraciones,
         cantidad, precio_max, precio_min, precio_promedio)
       select ${periodo}, * from unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::numeric[],
         $8::numeric[], $9::int[], $10::numeric[], $11::numeric[], $12::numeric[], $13::numeric[])`,
      impoAgregado, (l) => l[0] ? l[0].map((_, c) => l.map((f) => f[c])) : []);

    await insertarPorLotes(db,
      `insert into comex_impo_agregado_total (periodo, ncm, unidad, peso_neto_kg, fob_usd, declaraciones, cantidad, precio_max,
         precio_min, precio_promedio)
       select ${periodo}, * from unnest($1::text[], $2::text[], $3::numeric[], $4::numeric[], $5::int[], $6::numeric[],
         $7::numeric[], $8::numeric[], $9::numeric[])`,
      impoTotal, (l) => l[0] ? l[0].map((_, c) => l.map((f) => f[c])) : []);

    // Resúmenes para las búsquedas de RADAR.
    await db.query(
      `insert into comex_impo (periodo, importador_id, ncm, pais_origen, aduana, via, unidad, cantidad, fob_usd, items, despachos)
       select periodo, importador_id, ncm, pais_origen, aduana, via, unidad, sum(cantidad), sum(fob_usd), count(*), count(distinct destinacion)
       from comex_impo_item where periodo = $1
       group by periodo, importador_id, ncm, pais_origen, aduana, via, unidad`, [periodo]);
    await db.query(
      `insert into comex_importador_mes (periodo, importador_id, despachos, fob_usd)
       select periodo, importador_id, count(distinct destinacion), sum(fob_usd)
       from comex_impo_item where periodo = $1 group by periodo, importador_id`, [periodo]);

    const detalleDesde = Number(process.env.COMEX_DETALLE_DESDE || 0);
    if (periodo < detalleDesde) await db.query("delete from comex_impo_item where periodo = $1", [periodo]);

    const fobTotal = items.reduce((s, f) => s + f.fob, 0);
    await db.query(
      `insert into comex_carga (periodo, filas, items, fob_usd, expo_filas, impo_agregado_filas) values ($1, (select count(*) from comex_impo where periodo = $1), $2, $3, $4, $5)
       on conflict (periodo) do update set filas = excluded.filas, items = excluded.items, fob_usd = excluded.fob_usd,
         expo_filas = excluded.expo_filas, impo_agregado_filas = excluded.impo_agregado_filas, cargado_en = now()`,
      [periodo, items.length, fobTotal, expo.length, impoAgregado.length]);
    await db.query("commit");
    return { items: items.length, fobTotal, expo: expo.length, impoAgregado: impoAgregado.length };
  } catch (e) {
    await db.query("rollback");
    throw e;
  }
}

// Lista los archivos del ZIP. Si adentro hay otros ZIP, los abre también.
async function archivosDelZip(zipPath, temporales) {
  const zip = await abrirZip(zipPath);
  const out = [];
  for (const nombre of zip.nombres) {
    if (nombre.endsWith("/")) continue;
    if (/\.zip$/i.test(nombre)) {
      const tmp = path.join(os.tmpdir(), `comex_interno_${Date.now()}_${temporales.length}.zip`);
      await pipeline(await zip.abrir(nombre), fs.createWriteStream(tmp));
      temporales.push(tmp);
      out.push(...(await archivosDelZip(tmp, temporales)));
    } else {
      out.push({ nombre, abrir: () => zip.abrir(nombre) });
    }
  }
  return out;
}

async function cargar(db, zipPath, periodoForzado) {
  const t0 = Date.now();
  const temporales = [];
  try {
    const archivos = await archivosDelZip(zipPath, temporales);
    const base = (a) => path.basename(a.nombre).toLowerCase();
    const tipo = (a) => {
      const b = base(a);
      if (b.includes("total") && b.includes("impo")) return "impoTotal";
      if (b.includes("total") && b.includes("expo")) return "expoTotal";
      if (b.includes("impo") && b.includes("agregado")) return "impoAgregado";
      if (b.includes("expo")) return "expo";
      if (b.includes("impo")) return "impo";
      return "otro";
    };
    const de = (t) => archivos.filter((a) => tipo(a) === t);
    if (!de("impo").length && !de("impoAgregado").length) {
      throw new Error(`el ZIP no tiene archivos de importaciones. Trae: ${archivos.map((a) => a.nombre).join(", ").slice(0, 300) || "(nada)"}`);
    }
    const primero = [...de("impo"), ...de("impoAgregado")][0];
    // El mes sale del nombre: "impo_201901", "impo_2018_201901" (último AAAAMM) o "impo_agregado_2017_12".
    const nombreBase = path.basename(primero.nombre);
    // Con --archivo, primero manda el nombre del ZIP ("201804.zip"): ARCA a veces nombra mal los de adentro
    // (el ZIP de 201804 trae "impo_agregado_2017_4.lst", el de 201809 "..._2018_0918.lst").
    const mesValido = (t) => { const v = Number(t); return v >= 201001 && v <= 209912 && v % 100 >= 1 && v % 100 <= 12 ? v : null; };
    const deZip = (path.basename(zipPath).match(/\d{6}/g) ?? []).map(mesValido).filter(Boolean).pop() ?? null;
    const seis = (nombreBase.match(/\d{6}/g) ?? []).map(mesValido).filter(Boolean);
    const conGuion = nombreBase.match(/(20\d{2})_(\d{2})(?!\d)/) ?? nombreBase.match(/(20\d{2})_(\d{2})/);
    const periodo = periodoForzado ?? deZip ?? (seis.length ? seis[seis.length - 1] : conGuion ? Number(conGuion[1] + conGuion[2]) : null);
    if (!periodo) throw new Error("no se pudo saber el mes del archivo");

    const abrirTodos = async (lista) => { const out = []; for (const a of lista) out.push(await a.abrir()); return out; };
    const datos = {
      items: await leerImpo(await abrirTodos(de("impo"))),
      expo: await leerExpo(await abrirTodos(de("expo"))),
      expoTotal: await leerExpoTotal(await abrirTodos(de("expoTotal"))),
      impoAgregado: await leerExpo(await abrirTodos(de("impoAgregado"))),
      impoTotal: await leerExpoTotal(await abrirTodos(de("impoTotal"))),
    };
    const r = await guardar(db, periodo, datos);
    const detalle = r.items ? `${r.items.toLocaleString("es-AR")} ítems importados con importador (USD ${Math.round(r.fobTotal).toLocaleString("es-AR")} FOB)` : "sin detalle por importador (ARCA solo publicó agregados)";
    log(`${periodo}: ${detalle}, ${r.impoAgregado.toLocaleString("es-AR")} filas de importación agregada, ${r.expo.toLocaleString("es-AR")} filas de exportación (${Math.round((Date.now() - t0) / 1000)} s)`);
  } finally {
    for (const t of temporales) fs.rmSync(t, { force: true });
  }
}

// ---------- CUIT de los importadores ----------

const URL_PADRON = "https://www.afip.gob.ar/genericos/cInscripcion/archivos/apellidoNombreDenominacion.zip";

// Deja el nombre comparable: mayúsculas, Ñ como #, sin prefijos entre paréntesis ni espacios repetidos.
function normalizarNombre(s) {
  return s.toUpperCase().replace(/Ñ/g, "#").replace(/^\([^)]*\)\s*/, "").replace(/\s+/g, " ").trim();
}
// Subirlo cuando cambia la forma de cruzar nombres con el padrón: fuerza un nuevo cruce.
const CRUCE_VERSION = 4; // 3: además guarda el padrón de sociedades para buscar empresas por nombre; 4: y el padrón completo (arca_padron)

// Segunda llave, más tolerante: solo letras y números ("S.A." = "SA", sin espacios ni puntos).
function compactarNombre(s) {
  return normalizarNombre(s).replace(/[^A-Z0-9#]/g, "");
}

// ---------- Base de facturas apócrifas (APOC) de ARCA ----------

// "Descargar listado completo" de https://servicioscf.afip.gob.ar/Facturacion/facturasApocrifas/default.aspx
const URL_APOC = "https://servicioscf.afip.gob.ar/Facturacion/facturasApocrifas/DownloadFile.aspx";

// dd/mm/aaaa -> aaaa-mm-dd (o null)
const fechaApoc = (s) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec((s ?? "").trim());
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
};

// Baja la base completa de apócrifos (CUIT, fecha de condición, fecha de publicación, descripción)
// y reemplaza la tabla arca_apocrifos. Acepta el .txt suelto o dentro de un ZIP.
async function cargarApocrifos(db) {
  const t0 = Date.now();
  const local = process.env.COMEX_APOC_ARCHIVO;
  const destino = local || path.join(os.tmpdir(), "apocrifos.descarga");
  if (!local) {
    const res = await fetch(URL_APOC, { signal: AbortSignal.timeout(10 * 60 * 1000) });
    if (!res.ok || !res.body) throw new Error(`ARCA respondió ${res.status} al bajar los apócrifos`);
    await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(destino));
  }
  const cabecera = Buffer.alloc(2);
  const fd = fs.openSync(destino, "r");
  fs.readSync(fd, cabecera, 0, 2, 0);
  fs.closeSync(fd);
  let entrada;
  if (cabecera.toString("latin1") === "PK") {
    const zip = await abrirZip(destino);
    const archivo = zip.nombres.find((n) => !n.endsWith("/"));
    if (!archivo) throw new Error("el ZIP de apócrifos está vacío");
    entrada = await zip.abrir(archivo);
  } else {
    entrada = fs.createReadStream(destino);
  }
  const filas = new Map();
  // ARCA publica este archivo en UTF-8.
  const rl = readline.createInterface({ input: entrada.setEncoding("utf8"), crlfDelay: Infinity });
  for await (const linea of rl) {
    if (!linea || linea.startsWith("#")) continue;
    const p = linea.split(",");
    const cuit = p[0]?.trim();
    if (!/^\d{11}$/.test(cuit ?? "")) continue;
    // La descripción puede tener comas; cada renglón termina en ",<tab>".
    const descripcion = p.slice(3).join(",").replace(/[,\s]+$/, "").trim() || null;
    filas.set(cuit, [cuit, fechaApoc(p[1]), fechaApoc(p[2]), descripcion]);
  }
  if (!local) fs.rmSync(destino, { force: true });
  // Si el archivo vino vacío o cortado, no se pisa la base anterior.
  if (filas.size < 1000) throw new Error(`la base de apócrifos trajo solo ${filas.size} CUIT; se mantiene la anterior`);

  await db.query("begin");
  try {
    await db.query("delete from arca_apocrifos");
    await insertarPorLotes(db,
      "insert into arca_apocrifos (cuit, fecha_condicion, fecha_publicacion, descripcion) select * from unnest($1::text[], $2::date[], $3::date[], $4::text[])",
      [...filas.values()], (l) => [0, 1, 2, 3].map((c) => l.map((f) => f[c])));
    await db.query("insert into arca_apocrifos_carga (registros) values ($1)", [filas.size]);
    await db.query("commit");
  } catch (err) {
    await db.query("rollback");
    throw err;
  }
  log(`Apócrifos: ${filas.size.toLocaleString("es-AR")} CUIT (${Math.round((Date.now() - t0) / 1000)} s)`);
}

// ---------- Registro Nacional de Sociedades (Ministerio de Justicia, datos de ARCA) ----------

// Catálogo de datos abiertos: el recurso "registro-nacional-sociedades-AAAA.zip" del año más reciente
// trae la foto completa del mes (un renglón por actividad de cada sociedad).
const URL_RNS_API = "https://datos.jus.gob.ar/api/3/action/package_show?id=registro-nacional-de-sociedades";

// Separa un renglón CSV (comillas dobles con "" para escapar).
function camposCsv(linea) {
  const out = [];
  let actual = "", comillas = false;
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i];
    if (comillas) {
      if (c === '"') {
        if (linea[i + 1] === '"') { actual += '"'; i++; } else comillas = false;
      } else actual += c;
    } else if (c === '"') comillas = true;
    else if (c === ",") { out.push(actual); actual = ""; }
    else actual += c;
  }
  out.push(actual);
  return out;
}

// "1912-04-30-00:00" -> "1912-04-30"
const fechaRns = (s) => (/^\d{4}-\d{2}-\d{2}/.exec(s ?? "")?.[0]) ?? null;

async function cargarSociedades(db, forzar = false) {
  const t0 = Date.now();
  let origen = process.env.COMEX_RNS_ARCHIVO;
  let modificado = "local";
  if (!origen) {
    const r = await fetch(URL_RNS_API, { signal: AbortSignal.timeout(60000) });
    if (!r.ok) throw new Error(`datos.jus.gob.ar respondió ${r.status}`);
    const recursos = (await r.json())?.result?.resources ?? [];
    const anuales = recursos
      .map((x) => ({ url: x.url, mod: x.last_modified || x.created, anio: Number(/registro-nacional-sociedades-(\d{4})\.zip$/.exec(x.url ?? "")?.[1]) }))
      .filter((x) => x.anio)
      .sort((a, b) => b.anio - a.anio);
    if (!anuales.length) throw new Error("no se encontró el archivo anual del Registro Nacional de Sociedades");
    origen = anuales[0].url;
    modificado = String(anuales[0].mod);
    if (!forzar) {
      const ya = await db.query("select 1 from arca_sociedades_carga where origen = $1 and modificado = $2", [origen, modificado]);
      if (ya.rowCount) { log("Sociedades: sin novedades"); return; }
    }
  }
  let destino = origen;
  if (/^https?:/.test(origen)) {
    destino = path.join(os.tmpdir(), "rns.zip");
    const res = await fetch(origen, { signal: AbortSignal.timeout(30 * 60 * 1000) });
    if (!res.ok || !res.body) throw new Error(`datos.jus.gob.ar respondió ${res.status} al bajar el archivo`);
    await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(destino));
  }
  const zip = await abrirZip(destino);
  const archivo = zip.nombres.filter((n) => n.endsWith(".csv")).sort().pop();
  if (!archivo) throw new Error("el ZIP del Registro Nacional de Sociedades no trae un CSV");

  await db.query("drop table if exists arca_sociedad_nuevo; drop table if exists arca_sociedad_actividad_nuevo");
  await db.query(`create unlogged table arca_sociedad_nuevo (cuit text, razon_social text, fecha_contrato date, tipo_societario text,
    actualizado date, provincia text, localidad text, calle text, numero text, piso text, departamento text, cp text, estado_domicilio text)`);
  await db.query("create unlogged table arca_sociedad_actividad_nuevo (cuit text, codigo text, descripcion text, orden integer)");
  let soc = [], act = [];
  const vistos = new Set();
  const volcar = async () => {
    const s = soc, a = act;
    soc = []; act = [];
    if (s.length) await db.query(`insert into arca_sociedad_nuevo select * from unnest($1::text[], $2::text[], $3::date[], $4::text[], $5::date[],
      $6::text[], $7::text[], $8::text[], $9::text[], $10::text[], $11::text[], $12::text[], $13::text[])`,
      [...Array(13).keys()].map((c) => s.map((f) => f[c])));
    if (a.length) await db.query("insert into arca_sociedad_actividad_nuevo select * from unnest($1::text[], $2::text[], $3::text[], $4::int[])",
      [0, 1, 2, 3].map((c) => a.map((f) => f[c])));
  };
  const rl = readline.createInterface({ input: (await zip.abrir(archivo)).setEncoding("utf8"), crlfDelay: Infinity });
  let col = null, renglones = 0;
  for await (const linea of rl) {
    if (!col) {
      col = Object.fromEntries(camposCsv(linea.replace(/^\uFEFF/, "")).map((n, i) => [n.trim(), i]));
      if (col.cuit === undefined || col.actividad_codigo === undefined) throw new Error("el CSV del Registro Nacional de Sociedades cambió de formato");
      continue;
    }
    const f = camposCsv(linea);
    const v = (n) => (f[col[n]] ?? "").trim() || null;
    const cuit = v("cuit");
    if (!/^\d{11}$/.test(cuit ?? "")) continue;
    renglones++;
    if (!vistos.has(cuit)) {
      vistos.add(cuit);
      soc.push([cuit, v("razon_social"), fechaRns(v("fecha_hora_contrato_social")), v("tipo_societario"), fechaRns(v("fecha_hora_actualizacion")),
        v("dom_fiscal_provincia"), v("dom_fiscal_localidad"), v("dom_fiscal_calle"), v("dom_fiscal_numero"), v("dom_fiscal_piso"),
        v("dom_fiscal_departamento"), v("dom_fiscal_cp"), v("dom_fiscal_estado_domicilio")]);
    }
    // Solo actividades activas (las dadas de baja vienen como BD).
    if (v("actividad_codigo") && v("actividad_estado") === "AC") {
      act.push([cuit, v("actividad_codigo"), v("actividad_descripcion"), Number(v("actividad_orden") ?? 1)]);
    }
    if (soc.length + act.length >= 20000) await volcar();
  }
  await volcar();
  if (destino !== origen) fs.rmSync(destino, { force: true });
  if (vistos.size < 10000) throw new Error(`el Registro Nacional de Sociedades trajo solo ${vistos.size} sociedades; se mantiene el anterior`);

  await db.query("alter table arca_sociedad_nuevo set logged; alter table arca_sociedad_actividad_nuevo set logged");
  await db.query("alter table arca_sociedad_nuevo add primary key (cuit)");
  await db.query("create index arca_sociedad_actividad_nuevo_cuit on arca_sociedad_actividad_nuevo (cuit)");
  await db.query("begin");
  await db.query("drop table if exists arca_sociedad; drop table if exists arca_sociedad_actividad");
  await db.query("alter table arca_sociedad_nuevo rename to arca_sociedad");
  await db.query("alter index arca_sociedad_nuevo_pkey rename to arca_sociedad_pkey");
  await db.query("alter table arca_sociedad_actividad_nuevo rename to arca_sociedad_actividad");
  await db.query("alter index arca_sociedad_actividad_nuevo_cuit rename to arca_sociedad_actividad_cuit");
  await db.query("insert into arca_sociedades_carga (origen, modificado, sociedades) values ($1, $2, $3)", [origen, modificado, vistos.size]);
  await db.query("commit");
  const lectura = await db.query("select 1 from pg_roles where rolname = 'radar_lectura'");
  if (lectura.rowCount) await db.query("grant select on arca_sociedad, arca_sociedad_actividad to radar_lectura");
  log(`Sociedades: ${vistos.size.toLocaleString("es-AR")} sociedades, ${renglones.toLocaleString("es-AR")} renglones (${Math.round((Date.now() - t0) / 1000)} s)`);
}

async function asignarCuits(db) {
  const t0 = Date.now();
  const { rows } = await db.query("select id, nombre from comex_importador");
  const porNombre = new Map();
  const porCompacto = new Map();
  for (const r of rows) {
    for (const [mapa, n] of [[porNombre, normalizarNombre(r.nombre)], [porCompacto, compactarNombre(r.nombre)]]) {
      if (!n) continue;
      if (!mapa.has(n)) mapa.set(n, []);
      mapa.get(n).push(r.id);
    }
  }
  const local = process.env.COMEX_PADRON_ARCHIVO;
  const destino = local || path.join(os.tmpdir(), "comex_padron.zip");
  if (!local) {
    const res = await fetch(URL_PADRON, { signal: AbortSignal.timeout(30 * 60 * 1000) });
    if (!res.ok || !res.body) throw new Error(`ARCA respondió ${res.status} al bajar el padrón`);
    await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(destino));
  }
  const zip = await abrirZip(destino);
  const archivo = zip.nombres.find((n) => !n.endsWith("/"));
  if (!archivo) throw new Error("el ZIP del padrón está vacío");

  const candidatos = [];
  let registros = 0;
  // Padrón de sociedades (CUIT 30/33/34) para el buscador por razón social de RADAR.
  // Se arma en una tabla nueva y al final reemplaza a la anterior. Personas humanas no se guardan.
  await db.query("drop table if exists comex_padron_nuevo");
  await db.query("create unlogged table comex_padron_nuevo (cuit text, denominacion text, imp_ganancias text, imp_iva text, empleador text)");
  // Padrón completo (todas las personas y empresas): fuente propia de RADAR para la condición
  // tributaria, sin depender de los web services de ARCA. Mismo reemplazo al final.
  await db.query("drop table if exists arca_padron_nuevo");
  await db.query(`create unlogged table arca_padron_nuevo (cuit text, denominacion text, ganancias text, iva text,
    monotributo text, integrante_soc text, empleador text, actividad_monotributo text)`);
  let completo = [];
  const volcarCompleto = async () => {
    if (!completo.length) return;
    const l = completo;
    completo = [];
    await db.query(
      "insert into arca_padron_nuevo select * from unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::text[])",
      [0, 1, 2, 3, 4, 5, 6, 7].map((c) => l.map((f) => f[c])));
  };
  let sociedades = [];
  let totalSociedades = 0;
  const volcar = async () => {
    if (!sociedades.length) return;
    const l = sociedades;
    sociedades = [];
    await db.query(
      "insert into comex_padron_nuevo select * from unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[])",
      [0, 1, 2, 3, 4].map((c) => l.map((f) => f[c])));
  };
  const rl = readline.createInterface({ input: (await zip.abrir(archivo)).setEncoding("latin1"), crlfDelay: Infinity });
  for await (const linea of rl) {
    if (linea.length < 41) continue;
    registros++;
    const denominacion = linea.slice(11, 41);
    // Diseño de registro de ARCA: CUIT 1-11, denominación 12-41, Ganancias 42-43, IVA 44-45,
    // monotributo 46-47, integrante de sociedades 48, empleador 49, actividad de monotributo 50-51
    // (ARCA documenta 51-52, pero en el archivo real viene a continuación del empleador).
    const campo = (a, b) => plano(linea.slice(a, b).trim()) || null;
    completo.push([plano(linea.slice(0, 11)), plano(denominacion.trim().replace(/\s+/g, " ")), campo(41, 43), campo(43, 45),
      campo(45, 47), campo(47, 48), campo(48, 49), campo(49, 51)]);
    if (completo.length >= 20000) await volcarCompleto();
    const pre = linea.slice(0, 2);
    if (pre === "30" || pre === "33" || pre === "34") {
      sociedades.push([plano(linea.slice(0, 11)), plano(denominacion.trim().replace(/\s+/g, " ")), plano(linea.slice(41, 43).trim()),
        plano(linea.slice(43, 45).trim()), plano(linea.slice(48, 49).trim())]);
      totalSociedades++;
      if (sociedades.length >= 20000) await volcar();
    }
    const exactos = porNombre.get(normalizarNombre(denominacion)) ?? [];
    const parecidos = (porCompacto.get(compactarNombre(denominacion)) ?? []).filter((id) => !exactos.includes(id));
    if (!exactos.length && !parecidos.length) continue;
    const cuit = linea.slice(0, 11);
    const datos = [plano(cuit), plano(linea.slice(41, 43).trim()), plano(linea.slice(43, 45).trim()), plano(linea.slice(48, 49).trim())];
    for (const id of exactos) candidatos.push([id, ...datos, true]);
    for (const id of parecidos) candidatos.push([id, ...datos, false]);
  }
  await volcar();
  await volcarCompleto();
  if (!local) fs.rmSync(destino, { force: true });

  await db.query("alter table arca_padron_nuevo set logged");
  await db.query("delete from arca_padron_nuevo a using arca_padron_nuevo b where a.cuit = b.cuit and a.ctid > b.ctid");
  await db.query("alter table arca_padron_nuevo add primary key (cuit)");
  await db.query("analyze arca_padron_nuevo");
  await db.query("begin");
  await db.query("drop table if exists arca_padron");
  await db.query("alter table arca_padron_nuevo rename to arca_padron");
  await db.query("alter index arca_padron_nuevo_pkey rename to arca_padron_pkey");
  await db.query("commit");
  log(`Padrón completo: ${registros.toLocaleString("es-AR")} CUIT guardados`);

  // Reemplaza el padrón de sociedades por el recién leído.
  await db.query("alter table comex_padron_nuevo set logged");
  await db.query("delete from comex_padron_nuevo a using comex_padron_nuevo b where a.cuit = b.cuit and a.ctid > b.ctid");
  await db.query("alter table comex_padron_nuevo add primary key (cuit)");
  await db.query("create index comex_padron_nuevo_trgm on comex_padron_nuevo using gin (denominacion gin_trgm_ops)");
  await db.query("analyze comex_padron_nuevo");
  await db.query("begin");
  await db.query("drop table if exists comex_padron");
  await db.query("alter table comex_padron_nuevo rename to comex_padron");
  // Mismo nombre de índice que en esquema.sql, para que no se cree uno duplicado al reiniciar.
  await db.query("alter index comex_padron_nuevo_trgm rename to comex_padron_denominacion_trgm");
  await db.query("commit");
  const lectura = await db.query("select 1 from pg_roles where rolname = 'radar_lectura'");
  if (lectura.rowCount) await db.query("grant select on comex_padron, arca_padron to radar_lectura");
  log(`Padrón: ${totalSociedades.toLocaleString("es-AR")} sociedades guardadas para buscar por nombre`);

  await db.query("begin");
  try {
    await db.query("delete from comex_importador_cuit");
    await insertarPorLotes(db,
      `insert into comex_importador_cuit (importador_id, cuit, imp_ganancias, imp_iva, empleador, exacto)
       select * from unnest($1::int[], $2::text[], $3::text[], $4::text[], $5::text[], $6::boolean[]) on conflict do nothing`,
      candidatos, (l) => [0, 1, 2, 3, 4, 5].map((c) => l.map((f) => f[c])));
    // Si hay coincidencias exactas de nombre, las aproximadas (sin puntos ni espacios) no cuentan.
    await db.query(
      `delete from comex_importador_cuit c where not c.exacto
         and exists (select 1 from comex_importador_cuit e where e.importador_id = c.importador_id and e.exacto)`);
    // Un solo candidato: se asigna. Varios: se ordenan por señales de actividad (IVA activo,
    // Ganancias activo, empleador, CUIT de sociedad 30/33/34) y se asigna si el mejor es único.
    await db.query(
      `with p as (
         select importador_id, cuit,
                (case when imp_iva = 'AC' then 8 else 0 end) + (case when imp_ganancias = 'AC' then 4 else 0 end)
                + (case when empleador = 'S' then 2 else 0 end) + (case when left(cuit, 2) in ('30','33','34') then 1 else 0 end) puntaje
         from comex_importador_cuit
       ), r as (
         select importador_id, cuit, puntaje, count(*) over (partition by importador_id) n,
                count(*) over (partition by importador_id, puntaje) empatados,
                rank() over (partition by importador_id order by puntaje desc) pos
         from p
       )
       update comex_importador i set cuit_candidatos = r.n,
              cuit = case when r.n = 1 or (r.empatados = 1 and r.puntaje > 0) then r.cuit else null end
       from r where r.importador_id = i.id and r.pos = 1`);
    await db.query("update comex_importador set cuit_candidatos = 0, cuit = null where id not in (select importador_id from comex_importador_cuit)");
    const est = await db.query(
      "select count(*) filter (where cuit is not null) con, count(*) filter (where cuit is null and cuit_candidatos > 1) amb, count(*) total from comex_importador");
    const e = est.rows[0];
    await db.query("insert into comex_padron_carga (registros, importadores_con_cuit, importadores_ambiguos, version) values ($1,$2,$3,$4)",
      [registros, e.con, e.amb, CRUCE_VERSION]);
    await db.query("commit");
    log(`Padrón: ${registros.toLocaleString("es-AR")} registros. Importadores con CUIT: ${Number(e.con).toLocaleString("es-AR")} de ${Number(e.total).toLocaleString("es-AR")} (${Number(e.amb).toLocaleString("es-AR")} con varios CUIT posibles) (${Math.round((Date.now() - t0) / 1000)} s)`);
  } catch (err) {
    await db.query("rollback");
    throw err;
  }
}

function hashArchivo(archivo) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash("sha256");
    fs.createReadStream(archivo).on("data", (d) => h.update(d)).on("end", () => resolve(h.digest("hex"))).on("error", reject);
  });
}

// ARCA puede volver a publicar meses recientes con correcciones: una vez por semana se bajan de
// nuevo los últimos 3 meses cargados y, si el archivo cambió, se recargan.
async function revisarRecientes(db) {
  const { rows } = await db.query(
    `select periodo, zip_sha256 from comex_carga
     where periodo in (select periodo from comex_carga order by periodo desc limit 3)
       and (revisado_en is null or revisado_en < now() - interval '7 days')
     order by periodo`);
  for (const r of rows) {
    try {
      const zip = await bajar(r.periodo, true);
      const sha = await hashArchivo(zip);
      if (sha !== r.zip_sha256) {
        log(`${r.periodo}: ARCA publicó una versión distinta, se vuelve a cargar`);
        await cargar(db, zip, r.periodo);
        await db.query("update comex_carga set zip_sha256 = $2 where periodo = $1", [r.periodo, sha]);
      }
      await db.query("update comex_carga set revisado_en = now() where periodo = $1", [r.periodo]);
      if (!process.env.COMEX_GUARDAR_ZIP) fs.rmSync(zip, { force: true });
    } catch (e) {
      log(`${r.periodo}: no se pudo revisar (${e.message})`);
    }
  }
}

async function cargarMeses(db, lista) {
  let errores = 0;
  for (const periodo of lista) {
    try {
      const zip = await bajar(periodo);
      await cargar(db, zip, periodo);
      await db.query("update comex_carga set zip_sha256 = $2, revisado_en = now() where periodo = $1", [periodo, await hashArchivo(zip)]);
      if (!process.env.COMEX_GUARDAR_ZIP) fs.rmSync(zip, { force: true });
    } catch (e) {
      errores++;
      log(`${periodo}: ERROR ${e.message}`);
    }
  }
  return errores;
}

async function esquema(db) {
  log("Preparando la base (tablas e índices; la primera vez después de una actualización puede tardar varios minutos)…");
  const archivo = new URL("./esquema.sql", import.meta.url);
  await db.query(fs.readFileSync(archivo, "utf8"));
  await referencias(db);
  await usuarioLectura(db);
}

// Usuario de solo lectura para RADAR: si está la variable COMEX_LECTURA_CLAVE, se crea (o se le
// actualiza la contraseña) "radar_lectura", que solo puede leer las tablas.
async function usuarioLectura(db) {
  const clave = process.env.COMEX_LECTURA_CLAVE;
  if (!clave) return;
  if (clave.length < 16) throw new Error("COMEX_LECTURA_CLAVE tiene que tener al menos 16 caracteres");
  const existe = await db.query("select 1 from pg_roles where rolname = 'radar_lectura'");
  const { rows } = await db.query("select format($1, $2::text) sql", [
    existe.rowCount ? "alter role radar_lectura with login password %L" : "create role radar_lectura with login password %L",
    clave,
  ]);
  await db.query(rows[0].sql);
  const base = (await db.query("select current_database() d")).rows[0].d;
  await db.query(`grant connect on database "${base.replace(/"/g, '""')}" to radar_lectura`);
  await db.query("grant usage on schema public to radar_lectura");
  await db.query("grant select on all tables in schema public to radar_lectura");
  await db.query("alter default privileges in schema public grant select on tables to radar_lectura");
  log("Usuario de solo lectura radar_lectura listo");
}

// Tablas de referencia que viajan con el código (comex/datos/*.csv, codigo;texto):
// ncm.csv → comex_ncm (descripción de cada posición), paises.csv → comex_pais.
async function referencias(db) {
  const tablas = { "ncm.csv": ["comex_ncm", "descripcion"], "paises.csv": ["comex_pais", "nombre"] };
  const resumen = [];
  for (const [nombre, [tabla, col]] of Object.entries(tablas)) {
    const archivo = new URL(`./datos/${nombre}`, import.meta.url);
    if (!fs.existsSync(archivo)) continue;
    const codigos = [], textos = [];
    for (const linea of fs.readFileSync(archivo, "utf8").split(/\r?\n/).slice(1)) {
      const i = linea.indexOf(";");
      if (i <= 0) continue;
      codigos.push(linea.slice(0, i).trim());
      textos.push(linea.slice(i + 1).trim());
    }
    await db.query(
      `insert into ${tabla} (codigo, ${col}) select * from unnest($1::text[], $2::text[])
       on conflict (codigo) do update set ${col} = excluded.${col} where ${tabla}.${col} is distinct from excluded.${col}`,
      [codigos, textos]
    );
    resumen.push(`${codigos.length.toLocaleString("es-AR")} ${nombre === "ncm.csv" ? "posiciones NCM" : "países"}`);
  }
  const aduanas = await db.query("select count(*) n from comex_aduana");
  log(`Tablas de referencia: ${[...resumen, `${aduanas.rows[0].n} aduanas`].join(", ")}`);
}

// Conexión con candado: si quedó otro cargador corriendo (por ejemplo, el de una implementación
// anterior que la base todavía no cortó), este espera en vez de chocar con él.
async function conectar(url) {
  const db = new pg.Client({ connectionString: url });
  await db.connect();
  // Que la base corte sola el trabajo de un cargador que se apagó (PostgreSQL 14 o más nuevo).
  await db.query("set client_connection_check_interval = '10s'").catch(() => {});
  const libre = await db.query("select pg_try_advisory_lock($1) ok", [CANDADO]);
  if (!libre.rows[0].ok) {
    log("Hay otro cargador trabajando en la base; espero a que termine…");
    await db.query("select pg_advisory_lock($1)", [CANDADO]);
  }
  return db;
}
const CANDADO = 727001;

async function continuo(db) {
  const desde = Number(process.env.COMEX_DESDE || 201702);
  for (;;) {
    const { rows } = await db.query("select periodo from comex_carga");
    const cargados = new Set(rows.map((r) => Number(r.periodo)));
    const faltan = meses(desde, mesActual()).filter((m) => !cargados.has(m));
    if (faltan.length) log(`Faltan ${faltan.length} meses: ${faltan[0]} a ${faltan[faltan.length - 1]}`);
    const errores = await cargarMeses(db, faltan);
    await revisarRecientes(db);
    // El padrón se vuelve a cruzar si se cargó algún mes o si pasaron más de 30 días.
    // También si la última corrida usó un criterio de cruce anterior (CRUCE_VERSION).
    const ultimo = await db.query("select max(cargado_en) as f, max(version) as v from comex_padron_carga");
    const viejo = !ultimo.rows[0].f || Date.now() - new Date(ultimo.rows[0].f).getTime() > 30 * 86400 * 1000
      || Number(ultimo.rows[0].v ?? 1) < CRUCE_VERSION;
    if (viejo || faltan.length > errores) {
      try { await asignarCuits(db); } catch (e) { log(`Padrón: ERROR ${e.message}`); }
    }
    // Registro Nacional de Sociedades: se publica una vez por mes; se revisa en cada vuelta y
    // solo se carga si el archivo cambió.
    try { await cargarSociedades(db); } catch (e) { log(`Sociedades: ERROR ${e.message}`); }
    // Apócrifos: una vez por semana.
    const apoc = await db.query("select max(cargado_en) as f from arca_apocrifos_carga");
    if (!apoc.rows[0].f || Date.now() - new Date(apoc.rows[0].f).getTime() > 7 * 86400 * 1000) {
      try { await cargarApocrifos(db); } catch (e) { log(`Apócrifos: ERROR ${e.message}`); }
    }
    // El mes en curso nunca está publicado; más de un error indica un problema real.
    const horas = errores > 1 ? 1 : 12;
    log(errores > 1 ? `Quedaron ${errores} meses sin cargar. Reintento en 1 hora.` : "Al día. Próxima revisión en 12 horas.");
    await new Promise((r) => setTimeout(r, horas * 3600 * 1000));
  }
}

async function main() {
  const args = process.argv.slice(2);
  const url = process.env.COMEX_DATABASE_URL;
  if (!url) throw new Error("Falta la variable COMEX_DATABASE_URL");

  // Modo servicio: nunca se apaga por un error; lo anota y vuelve a intentar a los 5 minutos.
  if (args[0] === "--continuo") {
    for (;;) {
      let db = null;
      try {
        db = await conectar(url);
        await esquema(db);
        await continuo(db);
      } catch (e) {
        log(`ERROR: ${e.message}. Reintento en 5 minutos.`);
      } finally {
        await db?.end().catch(() => {});
      }
      await new Promise((r) => setTimeout(r, 5 * 60 * 1000));
    }
  }

  const db = await conectar(url);
  try {
    await esquema(db);
    if (args[0] === "--archivo") {
      for (const a of args.slice(1)) await cargar(db, a);
      return;
    }
    if (args[0] === "--padron") {
      await asignarCuits(db);
      return;
    }
    if (args[0] === "--sociedades") {
      await cargarSociedades(db, true);
      return;
    }
    if (args[0] === "--apocrifos") {
      await cargarApocrifos(db);
      return;
    }
    const desde = Number(args[0]);
    const hasta = Number(args[1] ?? args[0]);
    if (!/^\d{6}$/.test(String(desde)) || !/^\d{6}$/.test(String(hasta))) {
      throw new Error("Uso: node comex/cargar.mjs AAAAMM [AAAAMM] | --archivo archivo.zip | --continuo");
    }
    if (await cargarMeses(db, meses(desde, hasta))) process.exitCode = 1;
  } finally {
    await db.end();
  }
}

main().catch((e) => {
  log(`ERROR: ${e.message}`);
  process.exit(1);
});
