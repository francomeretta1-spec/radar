import { GRUPOS_IMPUESTO } from "@/lib/comex/codigos";
import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { comexContexto } from "@/lib/comex/auth";
import { errorComex } from "@/lib/comex/db";
import { ErrorBusqueda, ejecutarBusqueda, type ResultadoBusqueda } from "@/lib/comex/buscar";
import { MAX_DESCARGA, consultarExpo, consultarRegistros } from "@/lib/comex/registros";
import type { Filtros } from "@/lib/comex/filtros";

export const runtime = "nodejs";

// Descargas a Excel con el mismo armado que las de Veritrade: título, filtros, período,
// encabezado en la fila 6, una fila por valor y fila de totales. Montos FOB (ARCA no publica flete ni CFR).
type Tipo = "resumen" | "partidas" | "importadores" | "paises" | "vias" | "aduanas" | "detalle";
const TIPOS: Tipo[] = ["resumen", "partidas", "importadores", "paises", "vias", "aduanas", "detalle"];

const MES = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];
const mesTexto = (p: number) => `${MES[(p % 100) - 1]}.-${Math.floor(p / 100)}`;
const legible = (s: string | null | undefined) => (s ?? "").replace(/#/g, "Ñ");
const AZUL = "FF1E9BE0";

function descripcionFiltros(f: Filtros, nombres: { imp: Map<number, string>; pais: Map<string, string>; via: Map<string, string>; aduana: Map<string, string> }) {
  const partes: string[] = [];
  if (f.palabra) partes.push(`[Descripción] ${f.palabra.toUpperCase()}`);
  if (f.ncm.length) partes.push(`[Partida] ${f.ncm.join(", ")}`);
  if (f.imp.length) partes.push(`[Importador] ${f.imp.map((i) => legible(nombres.imp.get(i) ?? String(i))).join(", ")}`);
  if (f.pais.length) partes.push(`[${f.flujo === "expo" ? "País Destino" : "País Origen"}] ${f.pais.map((c) => (nombres.pais.get(c) ?? c).toUpperCase()).join(", ")}`);
  if (f.via.length) partes.push(`[Vía] ${f.via.map((c) => (nombres.via.get(c) ?? c).toUpperCase()).join(", ")}`);
  if (f.aduana.length) partes.push(`[Aduana] ${f.aduana.map((c) => nombres.aduana.get(c) ?? c).join(", ")}`);
  return partes.length ? partes.join(" ") : "[TODOS]";
}

function encabezado(ws: ExcelJS.Worksheet, filtro: string, f: Filtros, registros?: number) {
  ws.getCell("A1").value = f.flujo === "expo" ? "ARGENTINA - EXPORTACIONES" : "ARGENTINA - IMPORTACIONES";
  ws.getCell("A1").font = { bold: true, size: 13 };
  ws.getCell("A2").value = filtro;
  ws.getCell("A3").value = `Período: DE ${mesTexto(f.desde)} A ${mesTexto(f.hasta)}`;
  if (registros !== undefined) ws.getCell("A4").value = `Registros: ${registros}`;
  ws.getCell("A5").value = "Fuente: ARCA, información agregada de comercio exterior. Montos FOB en dólares.";
  ws.getCell("A5").font = { italic: true, size: 9, color: { argb: "FF6B7280" } };
}

function filaTitulos(ws: ExcelJS.Worksheet, titulos: string[], anchos: number[]) {
  const fila = ws.getRow(6);
  fila.values = titulos;
  fila.font = { bold: true, color: { argb: "FFFFFFFF" } };
  fila.alignment = { vertical: "middle", wrapText: true };
  titulos.forEach((_, i) => {
    fila.getCell(i + 1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL } };
    ws.getColumn(i + 1).width = anchos[i] ?? 14;
  });
  ws.views = [{ state: "frozen", ySplit: 6 }];
}

type FilaResumen = { nombre: string; extra?: (string | null)[]; registros: number; fob: number; kg: number | null; cantidad?: number | null; unidad?: string | null; precio?: number | null };

// Hoja de resumen: Nombre | (extras) | Total registros | Total US$ FOB | % | Total kg | US$ / kg, con totales.
function hojaResumen(wb: ExcelJS.Workbook, nombreHoja: string, filtro: string, f: Filtros, titulo: string, extras: string[], filas: FilaResumen[], conCantidad = false) {
  const ws = wb.addWorksheet(nombreHoja);
  encabezado(ws, filtro, f);
  const k = extras.length;
  filaTitulos(ws, [titulo, ...extras, f.flujo === "expo" ? "Total declaraciones" : "Total registros", "Total US$ FOB", "%", "Total kg", "US$ / kg", ...(conCantidad ? ["Cantidad (unidad declarada)", "Unidad", "US$ / unidad"] : [])],
    [60, ...extras.map(() => 16), 14, 18, 10, 16, 12, ...(conCantidad ? [16, 12, 14] : [])]);
  const col = (i: number) => String.fromCharCode(65 + i); // A, B, ...
  const cReg = col(1 + k), cFob = col(2 + k), cPct = col(3 + k), cKg = col(4 + k), cUsdKg = col(5 + k);
  const primera = 7, ultima = primera + filas.length - 1, total = ultima + 1;
  filas.forEach((x, i) => {
    const r = primera + i;
    ws.getRow(r).values = [x.nombre, ...(x.extra ?? []), x.registros, x.fob];
    ws.getCell(`${cPct}${r}`).value = { formula: `${cFob}${r}/${cFob}$${total}` };
    ws.getCell(`${cKg}${r}`).value = x.kg ?? null;
    ws.getCell(`${cUsdKg}${r}`).value = x.kg ? { formula: `${cFob}${r}/${cKg}${r}` } : null;
    if (conCantidad && x.cantidad) {
      ws.getCell(`${col(6 + k)}${r}`).value = x.cantidad;
      ws.getCell(`${col(7 + k)}${r}`).value = x.unidad ?? null;
      ws.getCell(`${col(8 + k)}${r}`).value = x.precio ?? null;
    }
  });
  if (conCantidad) {
    ws.getColumn(col(6 + k)).numFmt = "#,##0.00";
    ws.getColumn(col(8 + k)).numFmt = "#,##0.000";
  }
  const t = ws.getRow(total);
  t.getCell(1).value = "Total";
  if (filas.length) {
    ws.getCell(`${cReg}${total}`).value = { formula: `SUM(${cReg}${primera}:${cReg}${ultima})` };
    ws.getCell(`${cFob}${total}`).value = { formula: `SUM(${cFob}${primera}:${cFob}${ultima})` };
    ws.getCell(`${cPct}${total}`).value = { formula: `SUM(${cPct}${primera}:${cPct}${ultima})` };
    ws.getCell(`${cKg}${total}`).value = { formula: `SUM(${cKg}${primera}:${cKg}${ultima})` };
    ws.getCell(`${cUsdKg}${total}`).value = { formula: `IF(${cKg}${total}>0,${cFob}${total}/${cKg}${total},"")` };
  }
  t.font = { bold: true, color: { argb: "FFFFFFFF" } };
  for (let c = 1; c <= 6 + k; c++) t.getCell(c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL } };
  ws.getColumn(cReg).numFmt = "#,##0";
  ws.getColumn(cFob).numFmt = "#,##0.00";
  ws.getColumn(cPct).numFmt = "0.00%";
  ws.getColumn(cKg).numFmt = "#,##0.00";
  ws.getColumn(cUsdKg).numFmt = "#,##0.000";
}

function hojas(wb: ExcelJS.Workbook, tipo: Tipo, r: ResultadoBusqueda, filtro: string) {
  const f = r.filtros;
  if (tipo === "resumen" || tipo === "partidas") {
    hojaResumen(wb, "Productos", filtro, f, "Descripción Partida Aduanera", [], r.partidas.map((x) => ({
      nombre: [x.codigo, x.descripcion].filter(Boolean).join(" "), registros: x.items, fob: x.fob, kg: x.kg,
      cantidad: x.cantidad, unidad: x.unidad, precio: x.precio,
    })), true);
  }
  if ((tipo === "resumen" || tipo === "importadores") && f.flujo !== "expo") {
    hojaResumen(wb, "Importadores", filtro, f, "Importador", ["CUIT"], r.importadores.map((x) => ({
      nombre: legible(x.nombre), extra: [x.cuit], registros: x.items, fob: x.fob, kg: x.kg,
    })));
  }
  if (tipo === "resumen" || tipo === "paises") {
    const pais = f.flujo === "expo" ? "País Destino" : "País Origen";
    hojaResumen(wb, pais === "País Destino" ? "Países Destino" : "Países Origen", filtro, f, pais, [], r.paises.map((x) => ({ nombre: x.nombre.toUpperCase(), registros: x.items, fob: x.fob, kg: x.kg })));
  }
  if (tipo === "resumen" || tipo === "vias") {
    hojaResumen(wb, "Vías Transporte", filtro, f, "Vía Transporte", [], r.vias.map((x) => ({ nombre: x.nombre.toUpperCase(), registros: x.items, fob: x.fob, kg: x.kg })));
  }
  if (tipo === "resumen" || tipo === "aduanas") {
    hojaResumen(wb, "Aduanas", filtro, f, "Aduana", [], r.aduanas.map((x) => ({ nombre: x.nombre, registros: x.items, fob: x.fob, kg: x.kg })));
  }
}

export async function GET(request: NextRequest) {
  const ctx = await comexContexto();
  if (ctx.error) return ctx.error;
  const db = ctx.db;
  const sp = request.nextUrl.searchParams;
  const tipo = (TIPOS as string[]).includes(sp.get("tipo") ?? "") ? (sp.get("tipo") as Tipo) : "resumen";

  try {
    const wb = new ExcelJS.Workbook();
    wb.creator = "RADAR";
    let f: Filtros;

    // Nombres para la línea de filtros.
    const nombresDe = async (filtros: Filtros) => {
      const [imp, pais, aduana] = await Promise.all([
        filtros.imp.length ? db.query("select id, nombre from comex_importador where id = any($1::int[])", [filtros.imp]) : null,
        filtros.pais.length ? db.query("select codigo, nombre from comex_pais where codigo = any($1::text[])", [filtros.pais]) : null,
        filtros.aduana.length ? db.query("select codigo, nombre from comex_aduana where codigo = any($1::text[])", [filtros.aduana]) : null,
      ]);
      const { nombreVia } = await import("@/lib/comex/codigos");
      return {
        imp: new Map<number, string>((imp?.rows ?? []).map((x) => [x.id, x.nombre])),
        pais: new Map<string, string>((pais?.rows ?? []).map((x) => [x.codigo, x.nombre])),
        via: new Map<string, string>(filtros.via.map((c) => [c, nombreVia(c)])),
        aduana: new Map<string, string>((aduana?.rows ?? []).map((x) => [x.codigo, x.nombre])),
      };
    };

    if (tipo === "detalle" && sp.get("flujo") === "expo") {
      const r = await consultarExpo(db, sp, { limite: MAX_DESCARGA, offset: 0, contar: false });
      f = r.filtros;
      const ws = wb.addWorksheet("Detalle");
      encabezado(ws, descripcionFiltros(f, await nombresDe(f)), f, r.registros.length);
      const titulos = ["Partida Aduanera", "Descripción de la Partida Aduanera", "Mes", "Aduana", "País de Destino", "Vía", "Kg (neto)", "Qty", "Und", "U$ FOB Tot", "U$ FOB Und", "Declaraciones"];
      filaTitulos(ws, titulos, [14, 50, 10, 22, 18, 12, 14, 12, 10, 14, 12, 12]);
      r.registros.forEach((x, i) => {
        ws.getRow(7 + i).values = [x.ncm, x.descripcion, `${x.periodo.slice(4)}/${x.periodo.slice(0, 4)}`, x.aduana, x.paisDestino.toUpperCase(), x.via.toUpperCase(),
          x.kg, x.cantidad, x.unidad, x.fob, x.precio, x.declaraciones];
      });
      for (const c of [7, 8, 10]) ws.getColumn(c).numFmt = "#,##0.00";
      ws.getColumn(11).numFmt = "#,##0.000";
      ws.getColumn(12).numFmt = "#,##0";
      ws.autoFilter = { from: { row: 6, column: 1 }, to: { row: 6, column: titulos.length } };
    } else if (tipo === "detalle") {
      const r = await consultarRegistros(db, sp, { limite: MAX_DESCARGA, offset: 0, contar: false });
      f = r.filtros;
      const ws = wb.addWorksheet("Detalle");
      encabezado(ws, descripcionFiltros(f, await nombresDe(f)), f, r.registros.length);
      const grupos = GRUPOS_IMPUESTO.filter((g) => g !== "En garantía" && r.registros.some((x) => x.impuestosPorGrupo[g]));
      const titulos = ["Partida Aduanera", "Descripción de la Partida Aduanera", "Aduana", "Reg. Aduana", "Ítem", "Mes", "Cod. Tributario", "Importador",
        "Kg (neto)", "Qty", "Und", "U$ FOB Tot", "U$ FOB Und", "País de Origen", "País de Procedencia", "Vía", "Moneda del despacho", "FOB total del despacho (en su moneda)",
        ...grupos.map((g) => `U$ ${g}`), "U$ Total impuestos", "U$ En garantía"];
      filaTitulos(ws, titulos, [14, 50, 22, 20, 6, 10, 14, 34, 14, 12, 10, 14, 12, 18, 18, 12, 16, 18, ...grupos.map(() => 16), 16, 14]);
      r.registros.forEach((x, i) => {
        ws.getRow(7 + i).values = [
          x.ncm, x.descripcion, x.aduana, x.despacho, x.item, `${x.periodo.slice(4)}/${x.periodo.slice(0, 4)}`, x.cuit, legible(x.importador),
          x.kg, x.cantidad, x.unidad, x.fob, x.precio, x.paisOrigen.toUpperCase(), x.paisProcedencia?.toUpperCase() ?? null, x.via.toUpperCase(),
          x.moneda, x.fobTotalDespacho, ...grupos.map((g) => x.impuestosPorGrupo[g] ?? null), x.impuestos, x.garantia || null,
        ];
      });
      for (let c = 9; c <= titulos.length; c++) if (c !== 11 && c !== 13 && (c < 14 || c > 17)) ws.getColumn(c).numFmt = "#,##0.00";
      ws.getColumn(13).numFmt = "#,##0.000";
      ws.autoFilter = { from: { row: 6, column: 1 }, to: { row: 6, column: titulos.length } };

      // Segunda hoja: un renglón por concepto liquidado, con su código y nombre.
      const wi = wb.addWorksheet("Impuestos por ítem");
      encabezado(wi, descripcionFiltros(f, await nombresDe(f)), f, r.registros.length);
      filaTitulos(wi, ["Reg. Aduana", "Ítem", "Mes", "Importador", "Partida Aduanera", "Código", "Concepto", "Grupo", "U$ Monto"], [20, 6, 10, 34, 14, 8, 44, 26, 14]);
      let fila = 7;
      const TOPE = 200000;
      for (const x of r.registros) {
        if (fila - 7 >= TOPE) break;
        for (const t of x.impuestosDetalle) {
          wi.getRow(fila++).values = [x.despacho, x.item, `${x.periodo.slice(4)}/${x.periodo.slice(0, 4)}`, legible(x.importador), x.ncm, t.codigo, t.nombre, t.grupo, t.monto];
        }
      }
      wi.getColumn(9).numFmt = "#,##0.00";
      wi.autoFilter = { from: { row: 6, column: 1 }, to: { row: 6, column: 9 } };
    } else {
      const r = await ejecutarBusqueda(db, sp);
      f = r.filtros;
      hojas(wb, tipo, r, descripcionFiltros(f, await nombresDe(f)));
    }

    const buffer = await wb.xlsx.writeBuffer();
    const nombre = `RADAR_${f.flujo === "expo" ? "exportaciones" : "importaciones"}_${tipo}_${f.desde}-${f.hasta}.xlsx`;
    return new NextResponse(Buffer.from(buffer as ArrayBuffer), {
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": `attachment; filename="${nombre}"`,
      },
    });
  } catch (e) {
    if (e instanceof ErrorBusqueda) return NextResponse.json({ error: e.message }, { status: e.status });
    return errorComex(e, "No se pudo armar el Excel. Probá acotar el período.");
  }
}
