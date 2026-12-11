"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Search, X, Plus, Download, Bookmark, Filter } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { Kpis, GraficoMensual, MESES, periodoLabel, usd, numero, nombreLegible, cuitLegible, type Mes } from "@/components/comex/comun";

// Búsqueda combinada al estilo de las plataformas de comercio exterior: se suman criterios
// (producto, importador, país, vía, aduana) y un rango de meses, y el resultado se abre en tablas.

type Opcion = { codigo: string; nombre: string };
type Opciones = {
  meses: { primero: number | null; ultimo: number | null; primeroDetalle: number | null };
  paises: Opcion[];
  vias: Opcion[];
  aduanas: Opcion[];
  descripciones: boolean;
};

type Filtros = {
  palabra: string;
  ncm: string[];
  imp: Opcion[];      // codigo = id del importador
  pais: Opcion[];
  via: Opcion[];
  aduana: Opcion[];
  desde: number;
  hasta: number;
};

type Fila = { codigo: string; nombre: string; fob: number; items: number; importadores?: number; kg: number | null; usdKg: number | null };
type Resultado = {
  totales: { fob: number; items: number; importadores: number; partidas: number; kg: number | null; usdKg: number | null };
  porMes: Mes[];
  posicionesPorPalabra: number | null;
  partidas: (Fila & { descripcion: string | null; unidad: string | null; cantidad: number | null; precio: number | null })[];
  paises: Fila[];
  importadores: (Fila & { id: number; cuit: string | null; partidas: number; desde: number; hasta: number })[];
  vias: Fila[];
  aduanas: Fila[];
};

type Registro = {
  periodo: string; aduana: string; despacho: string; item: number; importador: string; cuit: string | null;
  ncm: string; descripcion: string | null; paisOrigen: string; paisProcedencia: string | null; via: string;
  unidad: string; cantidad: number; fob: number; precio: number | null; impuestos: number | null;
};
type Registros = { total: number; pagina: number; porPagina: number; maxDescarga: number; registros: Registro[] };

type Pestana = "partidas" | "paises" | "importadores" | "vias" | "aduanas" | "registros";
type Guardada = { nombre: string; filtros: Filtros };

const GUARDADAS = "radar-comex-busquedas";

function mesesEntre(desde: number, hasta: number) {
  const out: number[] = [];
  let a = Math.floor(desde / 100), m = desde % 100;
  while (a * 100 + m <= hasta && out.length < 400) {
    out.push(a * 100 + m);
    m++; if (m > 12) { m = 1; a++; }
  }
  return out;
}

function restarMeses(p: number, k: number) {
  let a = Math.floor(p / 100), m = (p % 100) - k;
  while (m <= 0) { m += 12; a--; }
  return a * 100 + m;
}

function mesLargo(p: number) {
  return `${MESES[(p % 100) - 1]} ${Math.floor(p / 100)}`;
}

function query(f: Filtros) {
  const sp = new URLSearchParams();
  sp.set("desde", String(f.desde));
  sp.set("hasta", String(f.hasta));
  if (f.palabra.trim()) sp.set("palabra", f.palabra.trim());
  if (f.ncm.length) sp.set("ncm", f.ncm.join(","));
  if (f.imp.length) sp.set("imp", f.imp.map((x) => x.codigo).join(","));
  if (f.pais.length) sp.set("pais", f.pais.map((x) => x.codigo).join(","));
  if (f.via.length) sp.set("via", f.via.map((x) => x.codigo).join(","));
  if (f.aduana.length) sp.set("aduana", f.aduana.map((x) => x.codigo).join(","));
  return sp.toString();
}

function descargarCsv(nombre: string, cab: string[], filas: (string | number | null)[][]) {
  const celda = (v: string | number | null) => {
    if (v === null) return "";
    if (typeof v === "number") return String(Math.round(v * 100) / 100).replace(".", ",");
    return /[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  };
  const texto = "﻿" + [cab, ...filas].map((f) => f.map(celda).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob([texto], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = nombre; a.click();
  URL.revokeObjectURL(url);
}

const inputCls = "w-full rounded-md bg-(--surface) border border-(--border) px-3 py-2 text-sm text-(--fg) placeholder:text-(--fg-faint) focus:border-(--radar-dim) transition-colors";

export function BusquedaComex({ onImportador, onProducto }: { onImportador: (id: number) => void; onProducto: (ncm: string) => void }) {
  const [op, setOp] = useState<Opciones | null>(null);
  const [errorOp, setErrorOp] = useState<string | null>(null);
  const [f, setF] = useState<Filtros>({ palabra: "", ncm: [], imp: [], pais: [], via: [], aduana: [], desde: 0, hasta: 0 });
  const [ncmTexto, setNcmTexto] = useState("");
  const [impTexto, setImpTexto] = useState("");
  const [impSugerencias, setImpSugerencias] = useState<Opcion[]>([]);
  const [estado, setEstado] = useState<"inicio" | "cargando" | "listo" | "error">("inicio");
  const [error, setError] = useState("");
  const [res, setRes] = useState<Resultado | null>(null);
  const [buscado, setBuscado] = useState<Filtros | null>(null);
  const [pestana, setPestana] = useState<Pestana>("partidas");
  const [guardadas, setGuardadas] = useState<Guardada[]>([]);

  useEffect(() => {
    fetch("/api/comex/opciones").then(async (r) => {
      const body = await r.json();
      if (!r.ok) { setErrorOp(body.error || "No se pudo cargar la búsqueda."); return; }
      setOp(body);
      const ultimo = body.meses.ultimo as number | null;
      if (ultimo) setF((x) => ({ ...x, desde: restarMeses(ultimo, 11), hasta: ultimo }));
    }).catch(() => setErrorOp("No se pudo cargar la búsqueda."));
    try { setGuardadas(JSON.parse(localStorage.getItem(GUARDADAS) ?? "[]")); } catch { /* nada guardado */ }
  }, []);

  // Sugerencias de importador mientras se escribe.
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (temporizador.current) clearTimeout(temporizador.current);
    const q = impTexto.trim();
    if (q.length < 3) { setImpSugerencias([]); return; }
    temporizador.current = setTimeout(async () => {
      try {
        const r = await fetch(`/api/comex/importadores?q=${encodeURIComponent(q)}&rango=todo`);
        const body = await r.json();
        if (r.ok) setImpSugerencias(body.resultados.slice(0, 10).map((x: { id: number; nombre: string; cuit: string | null }) => ({
          codigo: String(x.id), nombre: nombreLegible(x.nombre) + (x.cuit ? ` · ${cuitLegible(x.cuit)}` : ""),
        })));
      } catch { /* sin sugerencias */ }
    }, 300);
  }, [impTexto]);

  const meses = useMemo(() => (op?.meses.primero && op.meses.ultimo ? mesesEntre(op.meses.primero, op.meses.ultimo).reverse() : []), [op]);

  async function buscar(filtros: Filtros = f) {
    if (!filtros.desde) return;
    setF(filtros);
    setEstado("cargando");
    try {
      const r = await fetch(`/api/comex/buscar?${query(filtros)}`);
      const body = await r.json();
      if (!r.ok) { setError(body.error || "Ocurrió un error."); setEstado("error"); return; }
      setRes(body);
      setBuscado(filtros);
      setEstado("listo");
      if (pestana === "registros") setPestana("partidas");
    } catch {
      setError("No se pudo completar la búsqueda. Probá de nuevo.");
      setEstado("error");
    }
  }

  function agregarNcm() {
    const d = ncmTexto.replace(/\D/g, "");
    if (d.length < 2) return;
    if (!f.ncm.includes(ncmTexto.trim())) setF({ ...f, ncm: [...f.ncm, ncmTexto.trim()] });
    setNcmTexto("");
  }

  function agregar(campo: "imp" | "pais" | "via" | "aduana", o: Opcion, f0: Filtros = f): Filtros {
    if (f0[campo].some((x) => x.codigo === o.codigo)) return f0;
    return { ...f0, [campo]: [...f0[campo], o] };
  }

  // "Afinar": suma al filtro la fila elegida de una tabla y vuelve a buscar.
  function afinar(p: Pestana, fila: Fila) {
    const base = buscado ?? f;
    if (p === "partidas") buscar({ ...base, ncm: base.ncm.includes(fila.codigo) ? base.ncm : [...base.ncm.filter((x) => !fila.codigo.replace(/\D/g, "").startsWith(x.replace(/\D/g, ""))), fila.codigo], palabra: "" });
    if (p === "paises") buscar(agregar("pais", { codigo: fila.codigo, nombre: fila.nombre }, base));
    if (p === "importadores") buscar(agregar("imp", { codigo: fila.codigo, nombre: nombreLegible(fila.nombre) }, base));
    if (p === "vias") buscar(agregar("via", { codigo: fila.codigo, nombre: fila.nombre }, base));
    if (p === "aduanas") buscar(agregar("aduana", { codigo: fila.codigo, nombre: fila.nombre }, base));
  }

  function limpiar() {
    setF((x) => ({ ...x, palabra: "", ncm: [], imp: [], pais: [], via: [], aduana: [] }));
    setRes(null); setBuscado(null); setEstado("inicio");
  }

  function guardar() {
    const base = buscado ?? f;
    const partes = [base.palabra, ...base.ncm, ...base.imp.map((x) => x.nombre), ...base.pais.map((x) => x.nombre)].filter(Boolean);
    const nombre = window.prompt("Nombre para esta búsqueda", partes.slice(0, 3).join(" · ") || "Mi búsqueda");
    if (!nombre) return;
    const nuevas = [...guardadas.filter((g) => g.nombre !== nombre), { nombre, filtros: base }];
    setGuardadas(nuevas);
    localStorage.setItem(GUARDADAS, JSON.stringify(nuevas));
  }

  function borrarGuardada(nombre: string) {
    const nuevas = guardadas.filter((g) => g.nombre !== nombre);
    setGuardadas(nuevas);
    localStorage.setItem(GUARDADAS, JSON.stringify(nuevas));
  }

  function usarGuardada(g: Guardada) {
    // Mantiene la misma cantidad de meses pero corrida al último mes disponible.
    const ultimo = op?.meses.ultimo;
    const largo = mesesEntre(g.filtros.desde, g.filtros.hasta).length;
    const filtros = ultimo && g.filtros.hasta < ultimo ? { ...g.filtros, hasta: ultimo, desde: restarMeses(ultimo, largo - 1) } : g.filtros;
    buscar(filtros);
  }

  if (errorOp) return <p className="text-sm text-(--danger) py-6">{errorOp}</p>;
  if (!op) return <p className="text-sm text-(--fg-muted) py-10 text-center">Cargando…</p>;
  if (!op.meses.ultimo) return <p className="text-sm text-(--fg-muted) py-10 text-center">Todavía no hay meses cargados en la base.</p>;

  const hayCriterio = f.palabra.trim() || f.ncm.length || f.imp.length || f.pais.length || f.via.length || f.aduana.length;

  return (
    <div className="space-y-4">
      {guardadas.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-(--fg-faint)">Mis búsquedas:</span>
          {guardadas.map((g) => (
            <span key={g.nombre} className="inline-flex items-center gap-1 rounded-full border border-(--border) bg-(--surface) pl-3 pr-1 py-0.5 text-xs">
              <button onClick={() => usarGuardada(g)} className="text-(--radar) hover:underline">{g.nombre}</button>
              <button onClick={() => borrarGuardada(g.nombre)} aria-label={`Borrar ${g.nombre}`} className="p-0.5 text-(--fg-faint) hover:text-(--fg)"><X size={12} /></button>
            </span>
          ))}
        </div>
      )}

      <Card title="Buscar importaciones">
        <form onSubmit={(e) => { e.preventDefault(); buscar(); }} className="space-y-3">
          <Campo etiqueta="Descripción del producto">
            <input
              value={f.palabra}
              onChange={(e) => setF({ ...f, palabra: e.target.value })}
              placeholder={op.descripciones ? "Palabras como aparecen en la nomenclatura, ej. notebook, celulosa" : "Disponible cuando se cargue la nomenclatura de productos"}
              disabled={!op.descripciones}
              className={inputCls + " disabled:opacity-50"}
            />
          </Campo>

          <Campo etiqueta="Posición arancelaria">
            <div className="flex gap-2">
              <input
                value={ncmTexto}
                onChange={(e) => setNcmTexto(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); agregarNcm(); } }}
                placeholder="Capítulo, partida o posición, ej. 8471 o 8471.30.12"
                className={inputCls}
              />
              <button type="button" onClick={agregarNcm} className="shrink-0 flex items-center gap-1 rounded-md border border-(--border) px-3 text-sm text-(--fg-muted) hover:text-(--fg)">
                <Plus size={14} /> Agregar
              </button>
            </div>
            <Chips valores={f.ncm.map((x) => ({ codigo: x, nombre: x }))} onQuitar={(c) => setF({ ...f, ncm: f.ncm.filter((x) => x !== c) })} mono />
          </Campo>

          <Campo etiqueta="Importador">
            <div className="relative">
              <input value={impTexto} onChange={(e) => setImpTexto(e.target.value)} placeholder="Nombre o CUIT de la empresa" className={inputCls} />
              {impSugerencias.length > 0 && (
                <ul className="absolute z-10 mt-1 w-full rounded-md border border-(--border) bg-(--surface-raised) shadow-lg max-h-64 overflow-y-auto">
                  {impSugerencias.map((s) => (
                    <li key={s.codigo}>
                      <button
                        type="button"
                        onClick={() => { setF(agregar("imp", { codigo: s.codigo, nombre: s.nombre.split(" · ")[0] })); setImpTexto(""); setImpSugerencias([]); }}
                        className="w-full text-left px-3 py-2 text-sm hover:bg-(--surface)"
                      >
                        {s.nombre}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <Chips valores={f.imp} onQuitar={(c) => setF({ ...f, imp: f.imp.filter((x) => x.codigo !== c) })} />
          </Campo>

          <div className="grid sm:grid-cols-3 gap-3">
            <Selector etiqueta="País de origen" opciones={op.paises} todos="Todos los países" elegidos={f.pais} onElegir={(o) => setF(agregar("pais", o))} onQuitar={(c) => setF({ ...f, pais: f.pais.filter((x) => x.codigo !== c) })} />
            <Selector etiqueta="Vía de transporte" opciones={op.vias} todos="Todas las vías" elegidos={f.via} onElegir={(o) => setF(agregar("via", o))} onQuitar={(c) => setF({ ...f, via: f.via.filter((x) => x.codigo !== c) })} />
            <Selector etiqueta="Aduana" opciones={op.aduanas} todos="Todas las aduanas" elegidos={f.aduana} onElegir={(o) => setF(agregar("aduana", o))} onQuitar={(c) => setF({ ...f, aduana: f.aduana.filter((x) => x.codigo !== c) })} />
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <Campo etiqueta="Desde">
              <select value={f.desde} onChange={(e) => setF({ ...f, desde: Number(e.target.value) })} className={inputCls}>
                {meses.map((m) => <option key={m} value={m}>{mesLargo(m)}</option>)}
              </select>
            </Campo>
            <Campo etiqueta="Hasta">
              <select value={f.hasta} onChange={(e) => setF({ ...f, hasta: Number(e.target.value) })} className={inputCls}>
                {meses.map((m) => <option key={m} value={m}>{mesLargo(m)}</option>)}
              </select>
            </Campo>
            <div className="flex gap-2 ml-auto">
              {hayCriterio ? (
                <button type="button" onClick={limpiar} className="rounded-md border border-(--border) px-4 py-2 text-sm text-(--fg-muted) hover:text-(--fg)">Limpiar</button>
              ) : null}
              <button type="submit" disabled={estado === "cargando"} className="flex items-center gap-2 rounded-md bg-(--radar) text-white px-5 py-2 text-sm font-medium disabled:opacity-60">
                <Search size={16} /> Buscar
              </button>
            </div>
          </div>
          <p className="text-xs text-(--fg-faint)">
            Información disponible desde {mesLargo(op.meses.primero!)} hasta {mesLargo(op.meses.ultimo)}.
            {op.meses.primeroDetalle ? ` El detalle por importador empieza en ${mesLargo(op.meses.primeroDetalle)} (ARCA no lo publicó para casi todo 2017 y 2018).` : ""}
          </p>
        </form>
      </Card>

      {estado === "inicio" && (
        <p className="text-sm text-(--fg-muted) py-6 text-center">
          Combiná uno o más criterios y elegí los meses. Sin criterios, la búsqueda muestra todas las importaciones del período.
        </p>
      )}
      {estado === "cargando" && <p className="text-sm text-(--fg-muted) py-10 text-center">Buscando…</p>}
      {estado === "error" && <p className="text-sm text-(--danger) py-6">{error}</p>}
      {estado === "listo" && res && buscado && (
        <ResultadoVista
          res={res}
          filtros={buscado}
          pestana={pestana}
          setPestana={setPestana}
          onAfinar={afinar}
          onGuardar={guardar}
          onImportador={onImportador}
          onProducto={onProducto}
        />
      )}
    </div>
  );
}

function Campo({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <label className="block flex-1 min-w-0">
      <span className="block text-xs font-medium text-(--fg-muted) mb-1">{etiqueta}</span>
      {children}
    </label>
  );
}

function Chips({ valores, onQuitar, mono }: { valores: Opcion[]; onQuitar: (codigo: string) => void; mono?: boolean }) {
  if (!valores.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5 mt-2">
      {valores.map((v) => (
        <span key={v.codigo} className={`inline-flex items-center gap-1 rounded-full bg-(--radar-glow) border border-(--radar-dim) text-(--radar) pl-2.5 pr-1 py-0.5 text-xs ${mono ? "font-mono" : ""}`}>
          {v.nombre}
          <button type="button" onClick={() => onQuitar(v.codigo)} aria-label={`Quitar ${v.nombre}`} className="p-0.5 hover:text-(--fg)"><X size={12} /></button>
        </span>
      ))}
    </div>
  );
}

function Selector({ etiqueta, opciones, todos, elegidos, onElegir, onQuitar }: {
  etiqueta: string; opciones: Opcion[]; todos: string; elegidos: Opcion[]; onElegir: (o: Opcion) => void; onQuitar: (codigo: string) => void;
}) {
  return (
    <Campo etiqueta={etiqueta}>
      <select
        value=""
        onChange={(e) => { const o = opciones.find((x) => x.codigo === e.target.value); if (o) onElegir(o); }}
        className={inputCls}
      >
        <option value="">{elegidos.length ? "Agregar otro…" : todos}</option>
        {opciones.filter((o) => !elegidos.some((x) => x.codigo === o.codigo)).map((o) => <option key={o.codigo} value={o.codigo}>{o.nombre}</option>)}
      </select>
      <Chips valores={elegidos} onQuitar={onQuitar} />
    </Campo>
  );
}

const PESTANAS: { valor: Pestana; label: string }[] = [
  { valor: "partidas", label: "Partidas" },
  { valor: "importadores", label: "Importadores" },
  { valor: "paises", label: "Países" },
  { valor: "vias", label: "Vías" },
  { valor: "aduanas", label: "Aduanas" },
  { valor: "registros", label: "Ver registros" },
];

function ResultadoVista({ res, filtros, pestana, setPestana, onAfinar, onGuardar, onImportador, onProducto }: {
  res: Resultado; filtros: Filtros; pestana: Pestana; setPestana: (p: Pestana) => void;
  onAfinar: (p: Pestana, fila: Fila) => void; onGuardar: () => void; onImportador: (id: number) => void; onProducto: (ncm: string) => void;
}) {
  const t = res.totales;
  const periodo = `${periodoLabel(filtros.desde)} a ${periodoLabel(filtros.hasta)}`;
  if (t.fob === 0) {
    return <p className="text-sm text-(--fg-muted) py-6">No hay importaciones con esos criterios entre {periodo}. Probá con más meses o menos filtros.</p>;
  }
  const conteos: Record<Pestana, number | null> = {
    partidas: res.partidas.length, importadores: res.importadores.length, paises: res.paises.length,
    vias: res.vias.length, aduanas: res.aduanas.length, registros: null,
  };
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-(--fg-faint)">
          {periodo} · Fuente: ARCA, información agregada de comercio exterior. Montos FOB en dólares.
          {res.posicionesPorPalabra ? ` La descripción coincide con ${res.posicionesPorPalabra} posiciones.` : ""}
        </p>
        <button onClick={onGuardar} className="flex items-center gap-1 text-xs text-(--radar) hover:underline">
          <Bookmark size={13} /> Guardar búsqueda
        </button>
      </div>
      <Kpis items={[
        { label: "FOB importado", valor: usd(t.fob) },
        { label: "Importadores", valor: numero(t.importadores) },
        { label: "Partidas", valor: numero(t.partidas) },
        { label: t.kg ? "Kg · USD por kg" : "Ítems declarados", valor: t.kg ? `${numero(t.kg / 1000, 0)} t · ${numero(t.usdKg ?? 0, 2)}` : numero(t.items) },
      ]} />
      {res.porMes.length > 1 && <GraficoMensual data={res.porMes} />}

      <div className="flex flex-wrap gap-1 border-b border-(--border)">
        {PESTANAS.map((p) => (
          <button
            key={p.valor}
            onClick={() => setPestana(p.valor)}
            className={`px-3 py-2 text-sm -mb-px border-b-2 transition-colors ${pestana === p.valor ? "border-(--radar) text-(--radar)" : "border-transparent text-(--fg-muted) hover:text-(--fg)"}`}
          >
            {p.label}{conteos[p.valor] !== null ? <span className="ml-1 text-xs text-(--fg-faint)">{conteos[p.valor]}</span> : null}
          </button>
        ))}
      </div>

      {pestana === "partidas" && (
        <Tabla
          total={t.fob}
          filas={res.partidas}
          archivo="partidas"
          columnas={[
            { titulo: "Posición", celda: (x) => (
              <div>
                <button onClick={() => onProducto(x.codigo)} className="text-(--radar) hover:underline font-mono text-xs">{x.codigo}</button>
                {x.descripcion && <p className="text-xs text-(--fg-muted)">{x.descripcion}</p>}
              </div>
            ), csv: (x) => x.codigo },
            { titulo: "Descripción", oculta: true, celda: () => null, csv: (x) => x.descripcion },
            { titulo: "Importadores", derecha: true, celda: (x) => numero(x.importadores ?? 0), csv: (x) => x.importadores ?? 0 },
            { titulo: "Cantidad", derecha: true, celda: (x) => x.cantidad ? `${numero(x.cantidad, 0)} ${x.unidad ?? ""}` : "—", csv: (x) => x.cantidad },
            { titulo: "Unidad", oculta: true, celda: () => null, csv: (x) => x.unidad },
            { titulo: "USD por unidad", derecha: true, celda: (x) => x.precio !== null ? numero(x.precio, 2) : "—", csv: (x) => x.precio },
          ]}
          onAfinar={(x) => onAfinar("partidas", x)}
        />
      )}
      {pestana === "importadores" && (
        <Tabla
          total={t.fob}
          filas={res.importadores}
          archivo="importadores"
          columnas={[
            { titulo: "Importador", celda: (x) => (
              <div>
                <button onClick={() => onImportador(x.id)} className="text-(--radar) hover:underline text-left">{nombreLegible(x.nombre)}</button>
                {x.cuit && <p className="text-xs text-(--fg-faint)">CUIT {cuitLegible(x.cuit)}</p>}
              </div>
            ), csv: (x) => nombreLegible(x.nombre) },
            { titulo: "CUIT", oculta: true, celda: () => null, csv: (x) => x.cuit },
            { titulo: "Partidas", derecha: true, celda: (x) => numero(x.partidas), csv: (x) => x.partidas },
            { titulo: "Ítems", derecha: true, celda: (x) => numero(x.items), csv: (x) => x.items },
            { titulo: "Primer y último mes", derecha: true, celda: (x) => `${periodoLabel(x.desde)} – ${periodoLabel(x.hasta)}`, csv: (x) => `${x.desde}-${x.hasta}` },
          ]}
          onAfinar={(x) => onAfinar("importadores", x)}
        />
      )}
      {(pestana === "paises" || pestana === "vias" || pestana === "aduanas") && (
        <Tabla
          total={t.fob}
          filas={pestana === "paises" ? res.paises : pestana === "vias" ? res.vias : res.aduanas}
          archivo={pestana}
          columnas={[
            { titulo: pestana === "paises" ? "País de origen" : pestana === "vias" ? "Vía de transporte" : "Aduana", celda: (x) => <span className="text-(--fg)">{x.nombre}</span>, csv: (x) => x.nombre },
            ...(pestana === "paises" ? [{ titulo: "Importadores", derecha: true, celda: (x: Fila) => numero(x.importadores ?? 0), csv: (x: Fila) => x.importadores ?? 0 }] : []),
            { titulo: "Ítems", derecha: true, celda: (x) => numero(x.items), csv: (x) => x.items },
          ]}
          onAfinar={(x) => onAfinar(pestana, x)}
        />
      )}
      {pestana === "registros" && <RegistrosVista key={query(filtros)} filtros={filtros} />}

      <p className="text-xs text-(--fg-faint)">
        ARCA publica el nombre del importador recortado a 30 caracteres y sin CUIT; el CUIT se asigna con el padrón de ARCA y puede faltar si hay empresas con nombres parecidos. Las búsquedas guardadas quedan en este navegador.
      </p>
    </>
  );
}

type Columna<T> = { titulo: string; celda: (x: T) => React.ReactNode; csv: (x: T) => string | number | null; derecha?: boolean; oculta?: boolean };

function Tabla<T extends Fila>({ filas, columnas, total, archivo, onAfinar }: {
  filas: T[]; columnas: Columna<T>[]; total: number; archivo: string; onAfinar: (x: T) => void;
}) {
  const visibles = columnas.filter((c) => !c.oculta);
  const [todas, setTodas] = useState(false);
  const mostradas = todas ? filas : filas.slice(0, 25);
  function descargar() {
    descargarCsv(`radar-comex-${archivo}.csv`, [...columnas.map((c) => c.titulo), "Kg", "USD por kg", "FOB USD", "Participación %"],
      filas.map((x) => [...columnas.map((c) => c.csv(x)), x.kg, x.usdKg, x.fob, total > 0 ? (x.fob / total) * 100 : null]));
  }
  return (
    <Card>
      <div className="flex justify-end -mt-2 mb-2">
        <button onClick={descargar} className="flex items-center gap-1 text-xs text-(--fg-muted) hover:text-(--fg)"><Download size={13} /> Descargar Excel</button>
      </div>
      <Torta filas={filas} total={total} />
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-(--fg-faint) border-b border-(--border)">
              <th className="py-2 font-medium w-8">#</th>
              {visibles.map((c) => <th key={c.titulo} className={`py-2 font-medium ${c.derecha ? "text-right" : ""}`}>{c.titulo}</th>)}
              <th className="py-2 font-medium text-right" title="Solo ítems declarados en kg o toneladas">Kg</th>
              <th className="py-2 font-medium text-right">USD/kg</th>
              <th className="py-2 font-medium text-right">FOB</th>
              <th className="py-2 font-medium text-right">Part.</th>
              <th className="py-2 w-8" />
            </tr>
          </thead>
          <tbody>
            {mostradas.map((x, i) => (
              <tr key={x.codigo} className="border-b border-(--border-soft) align-top">
                <td className="py-2 text-xs text-(--fg-faint)">{i + 1}</td>
                {visibles.map((c) => <td key={c.titulo} className={`py-2 ${c.derecha ? "text-right text-xs" : ""}`}>{c.celda(x)}</td>)}
                <td className="py-2 text-right text-xs">{x.kg ? numero(x.kg) : "—"}</td>
                <td className="py-2 text-right text-xs">{x.usdKg !== null ? numero(x.usdKg, 2) : "—"}</td>
                <td className="py-2 text-right whitespace-nowrap">{usd(x.fob)}</td>
                <td className="py-2 text-right text-xs">{total > 0 ? `${numero((x.fob / total) * 100, 1)}%` : "—"}</td>
                <td className="py-2 text-right">
                  <button onClick={() => onAfinar(x)} title="Sumar a los filtros" aria-label="Sumar a los filtros" className="p-1 text-(--fg-faint) hover:text-(--radar)"><Filter size={13} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {filas.length > mostradas.length && (
        <button onClick={() => setTodas(true)} className="mt-3 text-xs text-(--radar) hover:underline">Ver los {filas.length} resultados</button>
      )}
    </Card>
  );
}

const COLORES = ["var(--radar)", "#0ea5e9", "#14b8a6", "#f59e0b", "#8b5cf6", "#94a3b8"];

// Participación de los 5 primeros y "Otros", como la torta de Veritrade.
function Torta({ filas, total }: { filas: Fila[]; total: number }) {
  if (filas.length < 2 || total <= 0) return null;
  const top = filas.slice(0, 5).map((x) => ({ nombre: nombreLegible(x.nombre), fob: x.fob }));
  const resto = total - top.reduce((a, x) => a + x.fob, 0);
  if (resto > total * 0.005) top.push({ nombre: "Otros", fob: resto });
  return (
    <div className="flex flex-col sm:flex-row items-center gap-4 mb-4">
      <div className="w-40 h-40 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={top} dataKey="fob" nameKey="nombre" innerRadius="55%" outerRadius="100%" stroke="var(--surface)" isAnimationActive={false}>
              {top.map((_, i) => <Cell key={i} fill={COLORES[i % COLORES.length]} />)}
            </Pie>
            <Tooltip
              contentStyle={{ background: "var(--surface-raised)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }}
              formatter={((v: unknown) => [usd(Number(v) || 0), "FOB"]) as never}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="text-xs space-y-1 min-w-0">
        {top.map((x, i) => (
          <li key={x.nombre} className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: COLORES[i % COLORES.length] }} />
            <span className="truncate text-(--fg)">{x.nombre}</span>
            <span className="text-(--fg-muted) whitespace-nowrap">{numero((x.fob / total) * 100, 1)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function RegistrosVista({ filtros }: { filtros: Filtros }) {
  const [pagina, setPagina] = useState(1);
  const [data, setData] = useState<Registros | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const qs = query(filtros);

  useEffect(() => {
    let vivo = true;
    setCargando(true);
    setError(null);
    fetch(`/api/comex/registros?${qs}&pagina=${pagina}`).then(async (r) => {
      const body = await r.json();
      if (!vivo) return;
      if (!r.ok) setError(body.error || "No se pudo traer el detalle.");
      else setData(body);
    }).catch(() => vivo && setError("No se pudo traer el detalle.")).finally(() => vivo && setCargando(false));
    return () => { vivo = false; };
  }, [qs, pagina]);

  if (error) return <p className="text-sm text-(--fg-muted) py-6">{error}</p>;
  if (!data) return <p className="text-sm text-(--fg-muted) py-6 text-center">Cargando registros…</p>;
  const paginas = Math.ceil(data.total / data.porPagina);
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 -mt-2 mb-2">
        <p className="text-xs text-(--fg-muted)">{numero(data.total)} ítems de despachos{cargando ? " · actualizando…" : ""}</p>
        <a href={`/api/comex/registros?${qs}&formato=csv`} className="flex items-center gap-1 text-xs text-(--fg-muted) hover:text-(--fg)">
          <Download size={13} /> Descargar Excel{data.total > data.maxDescarga ? ` (primeros ${numero(data.maxDescarga)})` : ""}
        </a>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-(--fg-faint) border-b border-(--border)">
              <th className="py-2 pr-2 font-medium">Mes</th>
              <th className="py-2 pr-2 font-medium">Despacho</th>
              <th className="py-2 pr-2 font-medium">Importador</th>
              <th className="py-2 pr-2 font-medium">Posición</th>
              <th className="py-2 pr-2 font-medium">Origen</th>
              <th className="py-2 pr-2 font-medium">Vía</th>
              <th className="py-2 pr-2 font-medium text-right">Cantidad</th>
              <th className="py-2 pr-2 font-medium text-right">FOB USD</th>
              <th className="py-2 pr-2 font-medium text-right">USD/unidad</th>
              <th className="py-2 font-medium text-right">Impuestos</th>
            </tr>
          </thead>
          <tbody>
            {data.registros.map((r) => (
              <tr key={`${r.despacho}-${r.item}`} className="border-b border-(--border-soft) align-top">
                <td className="py-1.5 pr-2 whitespace-nowrap">{periodoLabel(r.periodo)}</td>
                <td className="py-1.5 pr-2 font-mono whitespace-nowrap">{r.despacho} · {r.item}<p className="font-sans text-(--fg-faint)">{r.aduana}</p></td>
                <td className="py-1.5 pr-2">{nombreLegible(r.importador)}</td>
                <td className="py-1.5 pr-2 font-mono">{r.ncm}{r.descripcion && <p className="font-sans text-(--fg-faint)">{r.descripcion}</p>}</td>
                <td className="py-1.5 pr-2">{r.paisOrigen}{r.paisProcedencia && r.paisProcedencia !== r.paisOrigen ? <p className="text-(--fg-faint)">vía {r.paisProcedencia}</p> : null}</td>
                <td className="py-1.5 pr-2">{r.via}</td>
                <td className="py-1.5 pr-2 text-right whitespace-nowrap">{numero(r.cantidad, 2)} {r.unidad}</td>
                <td className="py-1.5 pr-2 text-right">{numero(r.fob, 2)}</td>
                <td className="py-1.5 pr-2 text-right">{r.precio !== null ? numero(r.precio, 2) : "—"}</td>
                <td className="py-1.5 text-right">{r.impuestos !== null ? numero(r.impuestos, 2) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {paginas > 1 && (
        <div className="flex items-center justify-end gap-2 mt-3 text-xs">
          <button disabled={pagina <= 1 || cargando} onClick={() => setPagina(pagina - 1)} className="rounded border border-(--border) px-2 py-1 disabled:opacity-40">Anterior</button>
          <span className="text-(--fg-muted)">Página {pagina} de {numero(Math.min(paginas, 500))}</span>
          <button disabled={pagina >= Math.min(paginas, 500) || cargando} onClick={() => setPagina(pagina + 1)} className="rounded border border-(--border) px-2 py-1 disabled:opacity-40">Siguiente</button>
        </div>
      )}
    </Card>
  );
}
