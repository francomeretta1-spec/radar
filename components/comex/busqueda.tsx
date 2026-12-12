"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Search, X, Bookmark, FileSpreadsheet, ArrowDownUp, ArrowDown, ArrowUp, RotateCcw, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { GraficoMensual, MESES, periodoLabel, usd, numero, nombreLegible, cuitLegible, DescNcm, type Mes } from "@/components/comex/comun";

// Búsqueda combinada con el flujo de las plataformas de comercio exterior (tipo Veritrade):
// se cargan criterios con "Agregar a filtros", se elige el rango de meses y el resultado se abre
// en pestañas (Resumen, Productos, Importadores, Países, Vías, Aduanas y Detalle), cada una con
// tabla ordenable, casillas para "Aplicar filtros", torta y descarga a Excel.

type Opcion = { codigo: string; nombre: string };
type Opciones = {
  meses: { primero: number | null; ultimo: number | null; primeroDetalle: number | null };
  paises: Opcion[];
  vias: Opcion[];
  aduanas: Opcion[];
  descripciones: boolean;
};

type Flujo = "impo" | "expo";
type Filtros = {
  flujo?: Flujo;      // sin valor = importaciones
  palabra: string;
  ncm: string[];
  imp: Opcion[];      // codigo = id del importador
  pais: Opcion[];
  via: Opcion[];
  aduana: Opcion[];
  desde: number;
  hasta: number;
};
type Campo = "ncm" | "imp" | "pais" | "via" | "aduana";

type Fila = { codigo: string; nombre: string; fob: number; items: number; importadores?: number; kg: number | null; usdKg: number | null; sinDetalle?: boolean };
type FilaPartida = Fila & { descripcion: string | null; unidad: string | null; cantidad: number | null; precio: number | null };
type FilaImportador = Fila & { id: number; cuit: string | null; partidas: number; desde: number; hasta: number };
type Resultado = {
  totales: { fob: number; items: number; importadores: number; partidas: number; kg: number | null; usdKg: number | null };
  porMes: Mes[];
  posicionesPorPalabra: number | null;
  partidas: FilaPartida[];
  paises: Fila[];
  importadores: FilaImportador[];
  vias: Fila[];
  aduanas: Fila[];
  mesesSoloTotales: number[];
};

type Registro = {
  periodo: string; aduana: string; despacho: string; item: number; importador: string; cuit: string | null;
  ncm: string; descripcion: string | null; paisOrigen: string; paisProcedencia: string | null; via: string;
  unidad: string; cantidad: number; fob: number; precio: number | null; impuestos: number | null;
  moneda: string | null; fobTotalDespacho: number | null; garantia: number;
  impuestosDetalle: { codigo: string; nombre: string; grupo: string; monto: number }[];
};
type Registros = { total: number; pagina: number; porPagina: number; maxDescarga: number; registros: Registro[] };
type RegistroExpo = {
  periodo: string; aduana: string; ncm: string; descripcion: string | null; paisDestino: string; via: string;
  unidad: string; cantidad: number; kg: number | null; fob: number; precio: number | null; declaraciones: number;
};

type Pestana = "resumen" | "partidas" | "importadores" | "paises" | "vias" | "aduanas" | "registros";
type Guardada = { nombre: string; filtros: Filtros };

const GUARDADAS_IMPO = "radar-comex-busquedas";
const GUARDADAS_EXPO = "radar-comex-busquedas-expo";
const MIS_PRODUCTOS = "radar-comex-mis-productos";
const MIS_IMPORTADORES = "radar-comex-mis-importadores";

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
  if (f.flujo === "expo") sp.set("flujo", "expo");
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

function leer<T>(clave: string, defecto: T): T {
  try { return JSON.parse(localStorage.getItem(clave) ?? "") as T; } catch { return defecto; }
}

function sumar(f0: Filtros, campo: Campo, valores: Opcion[]): Filtros {
  if (campo === "ncm") {
    const nuevos = valores.map((v) => v.codigo).filter((c) => !f0.ncm.includes(c));
    return { ...f0, ncm: [...f0.ncm, ...nuevos] };
  }
  const nuevos = valores.filter((v) => !f0[campo].some((x) => x.codigo === v.codigo));
  return { ...f0, [campo]: [...f0[campo], ...nuevos] };
}

const inputCls = "w-full rounded-md bg-(--surface) border border-(--border) px-3 py-2 text-sm text-(--fg) placeholder:text-(--fg-faint) focus:border-(--radar-dim) transition-colors";
const botonSec = "rounded-md border border-(--border) px-3 py-2 text-sm text-(--fg-muted) hover:text-(--fg) hover:border-(--radar-dim) transition-colors";

const etiquetas = (expo: boolean): Record<Campo | "palabra", string> => ({
  palabra: "Descripción", ncm: "Partida", imp: "Importador", pais: expo ? "País de destino" : "País de origen", via: "Vía", aduana: "Aduana",
});

export function BusquedaComex({ flujo = "impo", inicial, onImportador, onProducto }: {
  flujo?: Flujo; inicial?: { importadores: Opcion[]; desde: number | null } | null;
  onImportador: (id: number) => void; onProducto: (ncm: string) => void;
}) {
  const expo = flujo === "expo";
  const ETIQUETAS = etiquetas(expo);
  const GUARDADAS = expo ? GUARDADAS_EXPO : GUARDADAS_IMPO;
  const vacio = (desde: number, hasta: number): Filtros => ({ ...(expo ? { flujo: "expo" as const } : {}), palabra: "", ncm: [], imp: [], pais: [], via: [], aduana: [], desde, hasta });
  const [op, setOp] = useState<Opciones | null>(null);
  const [errorOp, setErrorOp] = useState<string | null>(null);
  const [f, setF] = useState<Filtros>(() => vacio(0, 0));
  const [palabraTexto, setPalabraTexto] = useState("");
  const [ncmTexto, setNcmTexto] = useState("");
  const [impTexto, setImpTexto] = useState("");
  const [impElegido, setImpElegido] = useState<Opcion | null>(null);
  const [impSugerencias, setImpSugerencias] = useState<Opcion[]>([]);
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set());
  const [estado, setEstado] = useState<"inicio" | "cargando" | "listo" | "error">("inicio");
  const [error, setError] = useState("");
  const [res, setRes] = useState<Resultado | null>(null);
  const [buscado, setBuscado] = useState<Filtros | null>(null);
  const [pestana, setPestana] = useState<Pestana>("resumen");
  const [guardadas, setGuardadas] = useState<Guardada[]>([]);
  const [misProductos, setMisProductos] = useState<Opcion[]>([]);
  const [misImportadores, setMisImportadores] = useState<Opcion[]>([]);
  const [panel, setPanel] = useState<"productos" | "importadores" | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/comex/opciones${expo ? "?flujo=expo" : ""}`).then(async (r) => {
      const body = await r.json().catch(() => ({ error: `Error del servidor (${r.status}).` }));
      if (!r.ok) { setErrorOp(body.error || "No se pudo cargar la búsqueda."); return; }
      setOp(body);
      const ultimo = body.meses.ultimo as number | null;
      if (ultimo && inicial) {
        // Viene del informe de un CUIT: todo lo que importó, con todas las pestañas.
        const primero = (body.meses.primero as number | null) ?? ultimo;
        const desde = Math.min(ultimo, Math.max(primero, inicial.desde ?? primero));
        buscar({ ...vacio(desde, ultimo), imp: inicial.importadores.map((x) => ({ codigo: x.codigo, nombre: nombreLegible(x.nombre) })) });
      } else if (ultimo) setF((x) => ({ ...x, desde: ultimo, hasta: ultimo }));
    }).catch(() => setErrorOp("No se pudo cargar la búsqueda."));
    setGuardadas(leer(GUARDADAS, []));
    setMisProductos(leer(MIS_PRODUCTOS, []));
    setMisImportadores(leer(MIS_IMPORTADORES, []));
  }, [expo, GUARDADAS]);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 3500);
    return () => clearTimeout(t);
  }, [aviso]);

  // Sugerencias de importador mientras se escribe.
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (temporizador.current) clearTimeout(temporizador.current);
    const q = impTexto.trim();
    if (q.length < 3 || (impElegido && impElegido.nombre === impTexto)) { setImpSugerencias([]); return; }
    temporizador.current = setTimeout(async () => {
      try {
        const r = await fetch(`/api/comex/importadores?q=${encodeURIComponent(q)}&rango=todo`);
        const body = await r.json();
        if (r.ok) setImpSugerencias(body.resultados.slice(0, 10).map((x: { id: number; nombre: string; cuit: string | null }) => ({
          codigo: String(x.id), nombre: nombreLegible(x.nombre) + (x.cuit ? ` · ${cuitLegible(x.cuit)}` : ""),
        })));
      } catch { /* sin sugerencias */ }
    }, 300);
  }, [impTexto, impElegido]);

  // Pasa a la lista de filtros lo que esté escrito en los campos.
  function agregarAFiltros(f0: Filtros = f): Filtros {
    let nf = f0;
    if (palabraTexto.trim()) nf = { ...nf, palabra: palabraTexto.trim() };
    const d = ncmTexto.replace(/\D/g, "");
    if (d.length >= 2) nf = sumar(nf, "ncm", [{ codigo: ncmTexto.trim(), nombre: ncmTexto.trim() }]);
    const imp = impElegido ?? (impSugerencias.length === 1 ? impSugerencias[0] : null);
    if (imp) nf = sumar(nf, "imp", [{ codigo: imp.codigo, nombre: imp.nombre.split(" · ")[0] }]);
    else if (impTexto.trim().length >= 3) setAviso("Elegí el importador de la lista que aparece al escribir.");
    setPalabraTexto(""); setNcmTexto("");
    if (imp) { setImpTexto(""); setImpElegido(null); setImpSugerencias([]); }
    setF(nf);
    return nf;
  }

  async function buscar(filtros: Filtros, destino?: Pestana) {
    if (!filtros.desde) return;
    setF(filtros);
    setEstado("cargando");
    try {
      const r = await fetch(`/api/comex/buscar?${query(filtros)}`);
      const body = await r.json().catch(() => ({ error: r.status === 504 ? "La base de comercio exterior no respondió a tiempo. Probá con menos meses o sumá un filtro." : `Error del servidor (${r.status}).` }));
      if (!r.ok) { setError(body.error || "Ocurrió un error."); setEstado("error"); return; }
      setRes(body);
      setBuscado(filtros);
      setEstado("listo");
      setPestana(destino ?? (pestana === "registros" ? "resumen" : pestana));
    } catch {
      setError("No se pudo completar la búsqueda. Probá de nuevo.");
      setEstado("error");
    }
  }

  // "Aplicar filtros" desde las tablas: suma las filas marcadas y vuelve a buscar.
  function aplicar(campo: Campo, filas: Opcion[], destino?: Pestana) {
    if (!filas.length) { setAviso("Marcá al menos una fila con la casilla de la derecha."); return; }
    let base = buscado ?? f;
    if (campo === "ncm") {
      // Una posición elegida reemplaza a la palabra y a los prefijos que la contienen.
      const codigos = filas.map((x) => x.codigo.replace(/\D/g, ""));
      base = { ...base, palabra: "", ncm: base.ncm.filter((x) => !codigos.some((c) => c.startsWith(x.replace(/\D/g, "")))) };
    }
    buscar(sumar(base, campo, filas), destino);
  }

  function quitarSeleccionados() {
    const nf = { ...f };
    if (seleccion.has("palabra:")) nf.palabra = "";
    nf.ncm = f.ncm.filter((x) => !seleccion.has(`ncm:${x}`));
    for (const c of ["imp", "pais", "via", "aduana"] as const) nf[c] = f[c].filter((x) => !seleccion.has(`${c}:${x.codigo}`));
    setF(nf);
    setSeleccion(new Set());
  }

  function restablecer() {
    const ultimo = op?.meses.ultimo ?? 0;
    setF(vacio(ultimo, ultimo));
    setPalabraTexto(""); setNcmTexto(""); setImpTexto(""); setImpElegido(null); setSeleccion(new Set());
    setRes(null); setBuscado(null); setEstado("inicio"); setPestana("resumen");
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
    buscar(g.filtros);
  }

  function agregarAMis(tipo: "productos" | "importadores", filas: Opcion[]) {
    if (!filas.length) { setAviso("Marcá al menos una fila con la casilla de la derecha."); return; }
    const [lista, set, clave] = tipo === "productos" ? [misProductos, setMisProductos, MIS_PRODUCTOS] as const : [misImportadores, setMisImportadores, MIS_IMPORTADORES] as const;
    const nueva = [...lista, ...filas.filter((x) => !lista.some((y) => y.codigo === x.codigo))];
    set(nueva);
    localStorage.setItem(clave, JSON.stringify(nueva));
    setAviso(`${filas.length === 1 ? "Se agregó 1" : `Se agregaron ${filas.length}`} a Mis ${tipo}.`);
  }

  function quitarDeMis(tipo: "productos" | "importadores", codigos: string[]) {
    const [lista, set, clave] = tipo === "productos" ? [misProductos, setMisProductos, MIS_PRODUCTOS] as const : [misImportadores, setMisImportadores, MIS_IMPORTADORES] as const;
    const nueva = lista.filter((x) => !codigos.includes(x.codigo));
    set(nueva);
    localStorage.setItem(clave, JSON.stringify(nueva));
  }

  const anios = useMemo(() => {
    if (!op?.meses.primero || !op.meses.ultimo) return [];
    const out: number[] = [];
    for (let a = Math.floor(op.meses.ultimo / 100); a >= Math.floor(op.meses.primero / 100); a--) out.push(a);
    return out;
  }, [op]);

  if (errorOp) return <p className="text-sm text-(--danger) py-6">{errorOp}</p>;
  if (!op) return <p className="text-sm text-(--fg-muted) py-10 text-center">Cargando…</p>;
  if (!op.meses.ultimo || !op.meses.primero) return <p className="text-sm text-(--fg-muted) py-10 text-center">Todavía no hay meses cargados en la base.</p>;

  const lineasFiltro: { clave: string; etiqueta: string; texto: string }[] = [
    ...(f.palabra ? [{ clave: "palabra:", etiqueta: ETIQUETAS.palabra, texto: f.palabra }] : []),
    ...f.ncm.map((x) => ({ clave: `ncm:${x}`, etiqueta: ETIQUETAS.ncm, texto: x })),
    ...f.imp.map((x) => ({ clave: `imp:${x.codigo}`, etiqueta: ETIQUETAS.imp, texto: x.nombre })),
    ...f.pais.map((x) => ({ clave: `pais:${x.codigo}`, etiqueta: ETIQUETAS.pais, texto: x.nombre })),
    ...f.via.map((x) => ({ clave: `via:${x.codigo}`, etiqueta: ETIQUETAS.via, texto: x.nombre })),
    ...f.aduana.map((x) => ({ clave: `aduana:${x.codigo}`, etiqueta: ETIQUETAS.aduana, texto: x.nombre })),
  ];

  const primero = op.meses.primero, ultimo = op.meses.ultimo;

  return (
    <div className="space-y-4">
      <Card>
        <form onSubmit={(e) => { e.preventDefault(); buscar(agregarAFiltros()); }} className="space-y-3">
          <Fila2 etiqueta={ETIQUETAS.pais}>
            <select
              value=""
              onChange={(e) => { const o = op.paises.find((x) => x.codigo === e.target.value); if (o) setF(sumar(f, "pais", [o])); }}
              className={inputCls}
            >
              <option value="">{f.pais.length ? "Agregar otro país…" : "Todos los países"}</option>
              {op.paises.filter((o) => !f.pais.some((x) => x.codigo === o.codigo)).map((o) => <option key={o.codigo} value={o.codigo}>{o.nombre}</option>)}
            </select>
          </Fila2>

          <Fila2 etiqueta="Descripción" boton={
            <button type="button" onClick={() => agregarAFiltros()} className="w-full rounded-md bg-(--radar) text-white px-3 py-2 text-sm font-medium hover:opacity-90">Agregar a filtros</button>
          }>
            <input
              value={palabraTexto}
              onChange={(e) => setPalabraTexto(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); agregarAFiltros(); } }}
              placeholder={op.descripciones ? "Palabras del producto como figuran en la nomenclatura, ej. notebook, neumáticos" : "Disponible cuando se cargue la nomenclatura de productos"}
              disabled={!op.descripciones}
              className={inputCls + " disabled:opacity-50"}
            />
          </Fila2>

          <Fila2 etiqueta="Partida aduanera" boton={
            <button type="button" onClick={() => setPanel(panel === "productos" ? null : "productos")} className={botonSec + " w-full"}>Mis productos{misProductos.length ? ` (${misProductos.length})` : ""}</button>
          }>
            <input
              value={ncmTexto}
              onChange={(e) => setNcmTexto(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); agregarAFiltros(); } }}
              placeholder="Código de la partida o sus primeros dígitos, ej. 8471 o 8471.30.12"
              className={inputCls}
            />
          </Fila2>

          {!expo && <Fila2 etiqueta="Importador" boton={
            <button type="button" onClick={() => setPanel(panel === "importadores" ? null : "importadores")} className={botonSec + " w-full"}>Mis importadores{misImportadores.length ? ` (${misImportadores.length})` : ""}</button>
          }>
            <div className="relative">
              <input
                value={impTexto}
                onChange={(e) => { setImpTexto(e.target.value); setImpElegido(null); }}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); agregarAFiltros(); } }}
                placeholder="Nombre o CUIT de la empresa importadora"
                className={inputCls}
              />
              {impSugerencias.length > 0 && !impElegido && (
                <ul className="absolute z-10 mt-1 w-full rounded-md border border-(--border) bg-(--surface-raised) shadow-lg max-h-64 overflow-y-auto">
                  {impSugerencias.map((s) => (
                    <li key={s.codigo}>
                      <button
                        type="button"
                        onClick={() => { setF(sumar(f, "imp", [{ codigo: s.codigo, nombre: s.nombre.split(" · ")[0] }])); setImpTexto(""); setImpElegido(null); setImpSugerencias([]); }}
                        className="w-full text-left px-3 py-2 text-sm hover:bg-(--surface)"
                      >
                        {s.nombre}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Fila2>}

          {panel && (
            <MiLista
              titulo={panel === "productos" ? "Mis productos" : "Mis importadores"}
              items={panel === "productos" ? misProductos : misImportadores}
              vacio={panel === "productos"
                ? "Todavía no guardaste productos. Marcalos en la pestaña Productos de un resultado y tocá \"Agregar a Mis productos\"."
                : "Todavía no guardaste importadores. Marcalos en la pestaña Importadores de un resultado y tocá \"Agregar a Mis importadores\"."}
              onUsar={(items) => { setF(sumar(f, panel === "productos" ? "ncm" : "imp", items)); setPanel(null); }}
              onQuitar={(codigos) => quitarDeMis(panel, codigos)}
              onCerrar={() => setPanel(null)}
            />
          )}

          {lineasFiltro.length > 0 && (
            <Fila2 etiqueta="Filtros" boton={
              <button type="button" disabled={!seleccion.size} onClick={quitarSeleccionados} className={botonSec + " w-full disabled:opacity-40"}>Eliminar seleccionados</button>
            }>
              <ul className="rounded-md border border-(--border) bg-(--surface) max-h-40 overflow-y-auto divide-y divide-(--border-soft)">
                {lineasFiltro.map((l) => (
                  <li key={l.clave} className="flex items-center gap-2 px-3 py-1.5 text-sm">
                    <input
                      type="checkbox"
                      checked={seleccion.has(l.clave)}
                      onChange={(e) => { const s = new Set(seleccion); if (e.target.checked) s.add(l.clave); else s.delete(l.clave); setSeleccion(s); }}
                      aria-label={`Seleccionar ${l.texto}`}
                    />
                    <span className="text-(--fg-faint)">[{l.etiqueta}]</span>
                    <span className="text-(--fg) truncate">{l.texto}</span>
                  </li>
                ))}
              </ul>
            </Fila2>
          )}

          <p className="text-xs text-(--radar) pt-1">
            Información disponible desde {mesLargo(primero)} hasta {mesLargo(ultimo)}.
            {!expo && op.meses.primeroDetalle ? <span className="text-(--fg-faint)"> Detalle por importador desde {mesLargo(op.meses.primeroDetalle)}.</span> : null}
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-(--fg-muted)">De</span>
            <MesAnio valor={f.desde} anios={anios} primero={primero} ultimo={ultimo} onChange={(v) => setF({ ...f, desde: v, hasta: Math.max(v, f.hasta) })} />
            <span className="text-sm text-(--fg-muted)">a</span>
            <MesAnio valor={f.hasta} anios={anios} primero={primero} ultimo={ultimo} onChange={(v) => setF({ ...f, hasta: v, desde: Math.min(v, f.desde) })} />
            <div className="flex gap-1 text-xs">
              {[["Último mes", 0], ["Últimos 3", 2], ["Últimos 12", 11]].map(([label, k]) => (
                <button key={label} type="button" onClick={() => setF({ ...f, hasta: ultimo, desde: Math.max(primero, restarMeses(ultimo, k as number)) })} className="rounded-full border border-(--border) px-2.5 py-1 text-(--fg-muted) hover:text-(--fg)">{label}</button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button type="submit" disabled={estado === "cargando"} className="flex items-center gap-2 rounded-md bg-(--radar) text-white px-6 py-2 text-sm font-medium disabled:opacity-60">
              <Search size={16} /> Buscar
            </button>
            <button type="button" onClick={restablecer} className={botonSec + " flex items-center gap-1.5"}><RotateCcw size={14} /> Restablecer buscador</button>
            {aviso && <span className="text-xs text-(--fg-muted)">{aviso}</span>}
          </div>
        </form>
      </Card>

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

      {estado === "inicio" && (
        <p className="text-sm text-(--fg-muted) py-6 text-center">
          Sumá uno o más criterios con &quot;Agregar a filtros&quot;, elegí el mes y el año, y tocá Buscar. Sin filtros, la búsqueda muestra todas las {expo ? "exportaciones" : "importaciones"} del período.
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
          onAplicar={aplicar}
          onMis={agregarAMis}
          onGuardar={guardar}
          onImportador={onImportador}
          onProducto={onProducto}
        />
      )}
    </div>
  );
}

// Renglón del formulario: etiqueta a la izquierda, campo al medio y botón a la derecha.
function Fila2({ etiqueta, children, boton }: { etiqueta: string; children: React.ReactNode; boton?: React.ReactNode }) {
  return (
    <div className="grid gap-1 sm:gap-3 sm:grid-cols-[150px_1fr_190px] sm:items-start">
      <span className="text-sm font-medium text-(--radar) sm:pt-2">{etiqueta}</span>
      <div className="min-w-0">{children}</div>
      <div>{boton}</div>
    </div>
  );
}

export function MesAnio({ valor, anios, primero, ultimo, onChange }: { valor: number; anios: number[]; primero: number; ultimo: number; onChange: (v: number) => void }) {
  const anio = Math.floor(valor / 100), mes = valor % 100;
  const fijar = (a: number, m: number) => onChange(Math.min(ultimo, Math.max(primero, a * 100 + m)));
  return (
    <span className="inline-flex rounded-md border border-(--border) bg-(--surface) overflow-hidden">
      <select value={mes} onChange={(e) => fijar(anio, Number(e.target.value))} className="bg-transparent px-2 py-2 text-sm text-(--fg) border-r border-(--border)" aria-label="Mes">
        {MESES.map((m, i) => {
          const p = anio * 100 + i + 1;
          return <option key={m} value={i + 1} disabled={p < primero || p > ultimo}>{m}</option>;
        })}
      </select>
      <select value={anio} onChange={(e) => fijar(Number(e.target.value), mes)} className="bg-transparent px-2 py-2 text-sm text-(--fg)" aria-label="Año">
        {anios.map((a) => <option key={a} value={a}>{a}</option>)}
      </select>
    </span>
  );
}

function MiLista({ titulo, items, vacio, onUsar, onQuitar, onCerrar }: {
  titulo: string; items: Opcion[]; vacio: string; onUsar: (items: Opcion[]) => void; onQuitar: (codigos: string[]) => void; onCerrar: () => void;
}) {
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const elegidos = items.filter((x) => marcados.has(x.codigo));
  return (
    <div className="rounded-lg border border-(--radar-dim) bg-(--surface-raised) p-3 space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-(--fg)">{titulo}</p>
        <button type="button" onClick={onCerrar} aria-label="Cerrar" className="p-1 text-(--fg-faint) hover:text-(--fg)"><X size={14} /></button>
      </div>
      {!items.length ? <p className="text-xs text-(--fg-muted)">{vacio}</p> : (
        <>
          <ul className="max-h-48 overflow-y-auto divide-y divide-(--border-soft)">
            {items.map((x) => (
              <li key={x.codigo} className="flex items-start gap-2 py-1.5 text-sm">
                <input type="checkbox" className="mt-1" checked={marcados.has(x.codigo)} onChange={(e) => { const s = new Set(marcados); if (e.target.checked) s.add(x.codigo); else s.delete(x.codigo); setMarcados(s); }} />
                <span className="text-(--fg)">{x.nombre}</span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!elegidos.length} onClick={() => onUsar(elegidos)} className="rounded-md bg-(--radar) text-white px-3 py-1.5 text-xs font-medium disabled:opacity-40">Agregar a filtros</button>
            <button type="button" onClick={() => onUsar(items)} className={botonSec + " text-xs py-1.5"}>Usar todos</button>
            <button type="button" disabled={!elegidos.length} onClick={() => { onQuitar(elegidos.map((x) => x.codigo)); setMarcados(new Set()); }} className={botonSec + " text-xs py-1.5 flex items-center gap-1 disabled:opacity-40"}><Trash2 size={12} /> Quitar de la lista</button>
          </div>
        </>
      )}
    </div>
  );
}

const PESTANAS: { valor: Pestana; label: string }[] = [
  { valor: "resumen", label: "Resumen" },
  { valor: "partidas", label: "Productos" },
  { valor: "importadores", label: "Importadores" },
  { valor: "paises", label: "Países de origen" },
  { valor: "vias", label: "Vías de transporte" },
  { valor: "aduanas", label: "Aduanas" },
  { valor: "registros", label: "Detalle - Excel" },
];

const CAMPO: Record<Exclude<Pestana, "resumen" | "registros">, Campo> = { partidas: "ncm", importadores: "imp", paises: "pais", vias: "via", aduanas: "aduana" };

function ResultadoVista({ res, filtros, pestana, setPestana, onAplicar, onMis, onGuardar, onImportador, onProducto }: {
  res: Resultado; filtros: Filtros; pestana: Pestana; setPestana: (p: Pestana) => void;
  onAplicar: (campo: Campo, filas: Opcion[], destino?: Pestana) => void;
  onMis: (tipo: "productos" | "importadores", filas: Opcion[]) => void;
  onGuardar: () => void; onImportador: (id: number) => void; onProducto: (ncm: string) => void;
}) {
  const t = res.totales;
  const expo = filtros.flujo === "expo";
  const periodo = filtros.desde === filtros.hasta ? mesLargo(filtros.desde) : `${mesLargo(filtros.desde)} a ${mesLargo(filtros.hasta)}`;
  if (t.fob === 0) {
    return <p className="text-sm text-(--fg-muted) py-6">No hay {expo ? "exportaciones" : "importaciones"} con esos filtros en {periodo}. Probá con más meses o menos filtros.</p>;
  }
  const qs = query(filtros);
  const pestanas = expo
    ? PESTANAS.filter((p) => p.valor !== "importadores").map((p) => (p.valor === "paises" ? { ...p, label: "Países de destino" } : p))
    : PESTANAS;
  const titulo = pestanas.find((p) => p.valor === pestana)?.label ?? "Resumen";
  const registrosTxt = expo ? "Declaraciones" : "Registros";
  const excel = `/api/comex/excel?tipo=${pestana === "partidas" ? "partidas" : pestana === "registros" ? "detalle" : pestana}&${qs}`;

  const opcionPartida = (x: FilaPartida): Opcion => ({ codigo: x.codigo, nombre: `${x.codigo} ${x.descripcion ?? ""}`.trim() });
  const opcionImp = (x: FilaImportador): Opcion => ({ codigo: x.codigo, nombre: nombreLegible(x.nombre) });
  const opcion = (x: Fila): Opcion => ({ codigo: x.codigo, nombre: x.nombre });
  const verRegistros = (campo: Campo) => (o: Opcion) => onAplicar(campo, [o], "registros");

  const tablaPartidas = (compacta: boolean) => (
    <TablaV
      titulo="Productos" filas={res.partidas} totales={t} compacta={compacta}
      texto={(x) => `${x.codigo} ${x.descripcion ?? ""}`}
      etiquetaTorta={(x) => x.codigo}
      nombre={(x) => (
        <div>
          <button onClick={() => (expo ? onAplicar("ncm", [opcionPartida(x)]) : onProducto(x.codigo))} className="text-(--radar) hover:underline font-mono text-xs">{x.codigo}</button>
          <DescNcm texto={x.descripcion} className="text-xs text-(--fg-muted)" />
        </div>
      )}
      aOpcion={opcionPartida}
      onAplicar={(filas) => onAplicar("ncm", filas)}
      onVerRegistros={verRegistros("ncm")}
      onMis={(filas) => onMis("productos", filas)} mis="Agregar a Mis productos"
      cantidad={(x) => x.cantidad ? { cantidad: x.cantidad, unidad: x.unidad ?? "", precio: x.precio } : null}
      registros={registrosTxt}
    />
  );
  const tablaImportadores = (compacta: boolean) => (
    <TablaV
      titulo="Importadores" filas={res.importadores} totales={t} compacta={compacta}
      texto={(x) => `${nombreLegible(x.nombre)} ${x.cuit ?? ""}`}
      etiquetaTorta={(x) => nombreLegible(x.nombre)}
      nombre={(x) => (
        <div>
          <button onClick={() => onImportador(x.id)} className="text-(--radar) hover:underline text-left">{nombreLegible(x.nombre)}</button>
          {x.cuit && <p className="text-xs text-(--fg-faint)">CUIT {cuitLegible(x.cuit)}</p>}
        </div>
      )}
      aOpcion={opcionImp}
      onAplicar={(filas) => onAplicar("imp", filas)}
      onVerRegistros={verRegistros("imp")}
      onMis={(filas) => onMis("importadores", filas)} mis="Agregar a Mis importadores"
      registros={registrosTxt}
    />
  );
  const tablaSimple = (p: "paises" | "vias" | "aduanas", compacta: boolean) => (
    <TablaV
      titulo={p === "paises" ? (expo ? "Países de destino" : "Países de origen") : p === "vias" ? "Vías de transporte" : "Aduanas"}
      filas={p === "paises" ? res.paises : p === "vias" ? res.vias : res.aduanas} totales={t} compacta={compacta}
      texto={(x) => x.nombre}
      etiquetaTorta={(x) => x.nombre}
      nombre={(x) => <span className="text-(--fg)">{x.nombre}</span>}
      aOpcion={opcion}
      onAplicar={(filas) => onAplicar(CAMPO[p], filas)}
      onVerRegistros={verRegistros(CAMPO[p])}
      registros={registrosTxt}
    />
  );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-(--fg-muted) italic">
          Se encontraron {numero(t.items)} {expo ? "declaraciones" : "registros"} · {usd(t.fob)} FOB{expo ? "" : ` · ${numero(t.importadores)} importadores`} · {periodo}
          {res.posicionesPorPalabra ? ` · la descripción coincide con ${res.posicionesPorPalabra} posiciones` : ""}
        </p>
        <button onClick={onGuardar} className="flex items-center gap-1 text-xs text-(--radar) hover:underline">
          <Bookmark size={13} /> Guardar búsqueda
        </button>
      </div>

      <div className="rounded-xl border border-(--border) bg-(--surface)">
        <div className="flex flex-wrap gap-1 border-b border-(--border) px-2 pt-2">
          {pestanas.map((p) => (
            <button
              key={p.valor}
              onClick={() => setPestana(p.valor)}
              className={`px-3 py-2 text-sm rounded-t-md -mb-px border transition-colors ${pestana === p.valor ? "bg-(--radar) border-(--radar) text-white" : "border-transparent text-(--fg-muted) hover:text-(--fg)"}`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="p-4 space-y-4">
          <p className="text-xs text-(--fg-faint) italic flex items-center gap-1.5">
            Si querés, descargá los resultados de la pestaña <span className="text-(--radar) not-italic">{titulo}</span> a un archivo Excel
            <a href={excel} title={`Descargar ${titulo} en Excel`} className="text-emerald-600 hover:opacity-80"><FileSpreadsheet size={20} /></a>
          </p>

          {pestana === "resumen" && (
            <>
              {res.porMes.length > 1 && <GraficoMensual data={res.porMes} />}
              <div className="grid lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-x-8 gap-y-10 items-start">
                {tablaPartidas(true)}
                {tablaSimple("paises", true)}
                {expo ? tablaSimple("aduanas", true) : tablaImportadores(true)}
                {tablaSimple("vias", true)}
              </div>
            </>
          )}
          {pestana === "partidas" && tablaPartidas(false)}
          {pestana === "importadores" && !expo && tablaImportadores(false)}
          {(pestana === "paises" || pestana === "vias" || pestana === "aduanas") && tablaSimple(pestana, false)}
          {pestana === "registros" && (expo
            ? <RegistrosExpo key={qs} filtros={filtros} />
            : <RegistrosVista key={qs} filtros={filtros} mesesSoloTotales={res.mesesSoloTotales} />)}
        </div>
      </div>

      <p className="text-xs text-(--fg-faint)">
        Fuente: ARCA. Montos FOB en dólares.
      </p>
    </>
  );
}

const SINGULAR: Record<string, string> = { unidades: "unidad", toneladas: "tonelada", pares: "par", litros: "litro", docenas: "docena", gramos: "gramo", quilates: "quilate", millares: "millar", hectolitros: "hectolitro", packs: "pack", gruesas: "gruesa", "kg brutos": "kg bruto" };
const singular = (u: string) => SINGULAR[u] ?? u;

type Orden = "fob" | "items" | "kg" | "usdKg" | "nombre";

function TablaV<T extends Fila>({ titulo, filas, totales, compacta, nombre, texto, etiquetaTorta, aOpcion, onAplicar, onVerRegistros, onMis, mis, cantidad, registros = "Registros" }: {
  titulo: string; filas: T[]; totales: Resultado["totales"]; compacta: boolean;
  nombre: (x: T) => React.ReactNode; texto: (x: T) => string; etiquetaTorta: (x: T) => string;
  aOpcion: (x: T) => Opcion; onAplicar: (filas: Opcion[]) => void; onVerRegistros: (o: Opcion) => void;
  onMis?: (filas: Opcion[]) => void; mis?: string;
  cantidad?: (x: T) => { cantidad: number; unidad: string; precio: number | null } | null;
  registros?: string;
}) {
  const porPagina = compacta ? 5 : 10;
  const [orden, setOrden] = useState<{ col: Orden; desc: boolean }>({ col: "fob", desc: true });
  const [buscar, setBuscar] = useState("");
  const [pagina, setPagina] = useState(1);
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());

  const visibles = useMemo(() => {
    const q = buscar.trim().toLowerCase();
    // El renglón "sin detalle" va siempre al final.
    const lista = (q ? filas.filter((x) => texto(x).toLowerCase().includes(q)) : filas).filter((x) => !x.sinDetalle);
    const v = (x: T) => orden.col === "nombre" ? texto(x) : (x[orden.col] ?? -1);
    lista.sort((a, b) => {
      const va = v(a), vb = v(b);
      const c = typeof va === "string" ? va.localeCompare(String(vb)) : (va as number) - (vb as number);
      return orden.desc ? -c : c;
    });
    return lista;
  }, [filas, buscar, orden, texto]);
  // Fijo al pie de cada página, para que el % de las demás filas se lea contra el total.
  const fijas = buscar.trim() ? [] : filas.filter((x) => x.sinDetalle);

  const paginas = Math.max(1, Math.ceil(visibles.length / porPagina));
  const pag = Math.min(pagina, paginas);
  const mostradas = [...visibles.slice((pag - 1) * porPagina, pag * porPagina), ...fijas];
  const elegidas = filas.filter((x) => marcadas.has(x.codigo)).map(aOpcion);
  const marcables = mostradas.filter((x) => !x.sinDetalle);
  const todasMarcadas = marcables.length > 0 && marcables.every((x) => marcadas.has(x.codigo));

  const ordenar = (col: Orden) => { setOrden((o) => ({ col, desc: o.col === col ? !o.desc : col !== "nombre" })); setPagina(1); };
  const flecha = (col: Orden) => orden.col !== col ? <ArrowDownUp size={11} className="opacity-60" /> : orden.desc ? <ArrowDown size={11} /> : <ArrowUp size={11} />;
  const th = "px-2 py-2 font-semibold text-left align-bottom";

  const tabla = (
    <div className="min-w-0">
      <div className="overflow-x-auto rounded-md border border-(--border)">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-(--radar) text-white">
              <th className={th}>
                <button onClick={() => ordenar("nombre")} className="flex items-center gap-1 uppercase tracking-wide">{titulo} {flecha("nombre")}</button>
                <input
                  value={buscar}
                  onChange={(e) => { setBuscar(e.target.value); setPagina(1); }}
                  placeholder="Filtrar en la tabla…"
                  className="mt-1 w-full min-w-24 max-w-72 rounded bg-white/95 px-2 py-0.5 text-xs font-normal text-slate-800 placeholder:text-slate-400"
                />
              </th>
              <th className={th + " text-right"}><button onClick={() => ordenar("items")} className="ml-auto flex items-center gap-1 uppercase">{registros} {flecha("items")}</button></th>
              <th className={th + " text-right"}><button onClick={() => ordenar("fob")} className="ml-auto flex items-center gap-1 uppercase">Total US$ FOB {flecha("fob")}</button></th>
              <th className={th + " text-right"}>%</th>
              {!compacta && <th className={th + " text-right"}><button onClick={() => ordenar("kg")} className="ml-auto flex items-center gap-1 uppercase" title="Solo ítems declarados en kilos o toneladas">{cantidad ? "Total kg / cant." : "Total kg"} {flecha("kg")}</button></th>}
              {!compacta && <th className={th + " text-right"}><button onClick={() => ordenar("usdKg")} className="ml-auto flex items-center gap-1 uppercase">{cantidad ? "US$/kg / unid." : "US$/kg"} {flecha("usdKg")}</button></th>}
              <th className={th + " w-8 text-center"}>
                <input
                  type="checkbox"
                  checked={todasMarcadas}
                  onChange={(e) => { const s = new Set(marcadas); for (const x of marcables) { if (e.target.checked) s.add(x.codigo); else s.delete(x.codigo); } setMarcadas(s); }}
                  aria-label="Marcar todas las filas de la página"
                />
              </th>
            </tr>
          </thead>
          <tbody>
            {mostradas.map((x) => (
              <tr key={x.sinDetalle ? "sin-detalle" : `c-${x.codigo}`} className="border-b border-(--border-soft) align-top">
                <td className={`px-2 py-2 ${compacta ? "" : "min-w-64"}`}>
                  {x.sinDetalle
                    ? <span className="italic text-(--fg-muted)" title="ARCA publica el total del producto pero no lo abre en este cuadro cuando hay pocas declaraciones">{x.nombre}</span>
                    : nombre(x)}
                </td>
                <td className="px-2 py-2 text-right">
                  {x.sinDetalle
                    ? <span className="text-(--fg-muted)">{x.items ? numero(x.items) : "—"}</span>
                    : <button onClick={() => onVerRegistros(aOpcion(x))} title="Ver el detalle" className="underline text-(--fg) hover:text-(--radar)">{numero(x.items)}</button>}
                </td>
                <td className="px-2 py-2 text-right whitespace-nowrap">{numero(x.fob)}</td>
                <td className="px-2 py-2 text-right whitespace-nowrap">{totales.fob > 0 ? `${numero((x.fob / totales.fob) * 100, 2)}%` : "—"}</td>
                {!compacta && (() => {
                  const c = !x.kg && cantidad ? cantidad(x) : null;
                  return (
                    <>
                      <td className="px-2 py-2 text-right whitespace-nowrap" title={c ? "ARCA no publica el peso de este producto: es la cantidad declarada en su unidad" : undefined}>
                        {x.kg ? numero(x.kg) : c ? <span className="text-(--fg-muted)">{numero(c.cantidad, 2)} {c.cantidad === 1 ? singular(c.unidad) : c.unidad}</span> : "—"}
                      </td>
                      <td className="px-2 py-2 text-right whitespace-nowrap">
                        {x.usdKg !== null ? numero(x.usdKg, 3) : c && c.precio !== null ? <span className="text-(--fg-muted)">{numero(c.precio, 2)} <span className="text-[10px]">/ {singular(c.unidad)}</span></span> : "—"}
                      </td>
                    </>
                  );
                })()}
                <td className="px-2 py-2 text-center">
                  {!x.sinDetalle && <input
                    type="checkbox"
                    checked={marcadas.has(x.codigo)}
                    onChange={(e) => { const s = new Set(marcadas); if (e.target.checked) s.add(x.codigo); else s.delete(x.codigo); setMarcadas(s); }}
                    aria-label="Marcar fila"
                  />}
                </td>
              </tr>
            ))}
            {!mostradas.length && (
              <tr><td colSpan={7} className="px-2 py-4 text-center text-(--fg-muted)">Nada coincide con el filtro.</td></tr>
            )}
          </tbody>
          <tfoot>
            <tr className="bg-(--radar) text-white font-semibold">
              <td className="px-2 py-2">Totales</td>
              <td className="px-2 py-2 text-right">{numero(totales.items)}</td>
              <td className="px-2 py-2 text-right whitespace-nowrap">{numero(totales.fob)}</td>
              <td className="px-2 py-2 text-right">100%</td>
              {!compacta && <td className="px-2 py-2 text-right whitespace-nowrap">{totales.kg ? numero(totales.kg) : ""}</td>}
              {!compacta && <td className="px-2 py-2" />}
              <td className="px-2 py-2" />
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 mt-2">
        <Paginado pagina={pag} paginas={paginas} onPagina={setPagina} />
        <div className="flex flex-wrap gap-2 ml-auto">
          {onMis && mis && <button onClick={() => onMis(elegidas)} className={botonSec + " text-xs py-1.5"}>{mis}</button>}
          <button onClick={() => onAplicar(elegidas)} className="rounded-md border border-(--radar-dim) bg-(--radar-glow) px-3 py-1.5 text-xs font-medium text-(--radar) hover:bg-(--radar) hover:text-white transition-colors">
            Aplicar filtros{elegidas.length ? ` (${elegidas.length})` : ""}
          </button>
        </div>
      </div>
    </div>
  );

  if (compacta) return tabla;
  return (
    <div className="grid lg:grid-cols-[minmax(0,1fr)_400px] gap-6 items-start">
      {tabla}
      <Torta titulo={titulo} filas={filas} total={totales.fob} etiqueta={etiquetaTorta} />
    </div>
  );
}

function Paginado({ pagina, paginas, onPagina }: { pagina: number; paginas: number; onPagina: (p: number) => void }) {
  if (paginas <= 1) return <span />;
  const desde = Math.max(1, Math.min(pagina - 2, paginas - 4));
  const numeros = Array.from({ length: Math.min(5, paginas) }, (_, i) => desde + i);
  const b = "min-w-7 px-2 py-1 text-xs border border-(--border) -ml-px first:ml-0 first:rounded-l last:rounded-r";
  return (
    <div className="flex">
      <button disabled={pagina <= 1} onClick={() => onPagina(pagina - 1)} className={b + " text-(--fg-muted) disabled:opacity-40"}>«</button>
      {numeros.map((p) => (
        <button key={p} onClick={() => onPagina(p)} className={b + (p === pagina ? " bg-(--radar) border-(--radar) text-white" : " text-(--radar) hover:bg-(--radar-glow)")}>{p}</button>
      ))}
      <button disabled={pagina >= paginas} onClick={() => onPagina(pagina + 1)} className={b + " text-(--fg-muted) disabled:opacity-40"}>»</button>
    </div>
  );
}

const COLORES = ["#2f6fdf", "#1f2937", "#22c55e", "#f59e0b", "#6366f1", "#e11d48"];

// Torta con los 5 primeros y "Otros", con la etiqueta y el porcentaje al lado de cada porción.
function Torta<T extends Fila>({ titulo, filas, total, etiqueta }: { titulo: string; filas: T[]; total: number; etiqueta: (x: T) => string }) {
  if (!filas.length || total <= 0) return null;
  const ordenadas = [...filas].sort((a, b) => b.fob - a.fob);
  const top = ordenadas.slice(0, 5).map((x) => ({ nombre: etiqueta(x), fob: x.fob }));
  const resto = total - top.reduce((a, x) => a + x.fob, 0);
  if (resto > total * 0.001) top.push({ nombre: "Otros", fob: resto });
  const corto = (s: string) => (s.length > 28 ? s.slice(0, 27) + "…" : s);
  return (
    <div className="rounded-md border border-(--border) p-3">
      <p className="text-center text-sm font-medium text-(--fg) mb-1">{titulo}</p>
      <ResponsiveContainer width="100%" height={300}>
        <PieChart margin={{ top: 24, right: 70, bottom: 24, left: 70 }}>
          <Pie
            data={top} dataKey="fob" nameKey="nombre" outerRadius="62%" startAngle={90} endAngle={-270}
            stroke="var(--surface)" isAnimationActive={false}
            label={({ name, value, x, y, textAnchor }) => Number(value) / total < 0.06 ? null : (
              <text x={x} y={y} textAnchor={textAnchor} dominantBaseline="central" fontSize={11} fontWeight={600} fill="var(--fg)">
                {`${corto(String(name))}: ${numero((Number(value) / total) * 100, 1)}%`}
              </text>
            )}
            labelLine={false}
          >
            {top.map((x, i) => <Cell key={x.nombre} fill={x.nombre === "Otros" ? "#94a3b8" : COLORES[i % COLORES.length]} />)}
          </Pie>
          <Tooltip
            contentStyle={{ background: "var(--surface-raised)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }}
            formatter={((v: unknown) => [`US$ ${numero(Number(v) || 0)}`, "FOB"]) as never}
          />
        </PieChart>
      </ResponsiveContainer>
      <ul className="text-xs space-y-1 px-2">
        {top.map((x, i) => (
          <li key={x.nombre} className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: x.nombre === "Otros" ? "#94a3b8" : COLORES[i % COLORES.length] }} />
            <span className="truncate text-(--fg)">{x.nombre}</span>
            <span className="ml-auto text-(--fg-muted) whitespace-nowrap">{numero((x.fob / total) * 100, 1)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

type Concepto = Registro["impuestosDetalle"][number];
function agrupar(detalle: Concepto[]) {
  const grupos: { grupo: string; monto: number; conceptos: Concepto[] }[] = [];
  for (const t of detalle) {
    let g = grupos.find((x) => x.grupo === t.grupo);
    if (!g) { g = { grupo: t.grupo, monto: 0, conceptos: [] }; grupos.push(g); }
    g.monto += t.monto;
    g.conceptos.push(t);
  }
  return grupos;
}

function RegistrosVista({ filtros, mesesSoloTotales }: { filtros: Filtros; mesesSoloTotales: number[] }) {
  const [pagina, setPagina] = useState(1);
  const [data, setData] = useState<Registros | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [abierto, setAbierto] = useState<string | null>(null);
  const clave = (r: Registro) => `${r.despacho}-${r.item}`;
  const qs = query(filtros);

  useEffect(() => {
    let vivo = true;
    setCargando(true);
    setError(null);
    fetch(`/api/comex/registros?${qs}&pagina=${pagina}`).then(async (r) => {
      const body = await r.json().catch(() => ({ error: `Error del servidor (${r.status}).` }));
      if (!vivo) return;
      if (!r.ok) setError(body.error || "No se pudo traer el detalle.");
      else setData(body);
    }).catch(() => vivo && setError("No se pudo traer el detalle.")).finally(() => vivo && setCargando(false));
    return () => { vivo = false; };
  }, [qs, pagina]);

  const aviso = mesesSoloTotales.length > 0 && (
    <p className="text-xs text-(--fg-muted) mb-2">
      {mesesSoloTotales.length === 1 ? `En ${mesLargo(mesesSoloTotales[0])}` : `En ${mesesSoloTotales.length} meses del período${mesesSoloTotales.length <= 4 ? ` (${mesesSoloTotales.map(mesLargo).join(", ")})` : ""}`} ARCA publicó solo totales, sin despachos ni importadores: están sumados en las otras pestañas.
    </p>
  );
  if (error) return <div className="py-6">{aviso}<p className="text-sm text-(--fg-muted)">{error}</p></div>;
  if (!data) return <p className="text-sm text-(--fg-muted) py-6 text-center">Cargando registros…</p>;
  const paginas = Math.min(Math.ceil(data.total / data.porPagina), 500);
  const th = "px-2 py-2 font-semibold uppercase text-center";
  return (
    <div>
      {aviso}
      <p className="text-xs text-(--fg-muted) mb-2">
        {numero(data.total)} registros{cargando ? " · actualizando…" : ""}
        {data.total > data.maxDescarga ? ` · el Excel trae los primeros ${numero(data.maxDescarga)}` : ""}
      </p>
      <div className="overflow-x-auto rounded-md border border-(--border)">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-(--radar) text-white">
              <th className={th}>N.º</th>
              <th className={th}>Mes</th>
              <th className={th}>Partida aduanera</th>
              <th className={th}>Importador</th>
              <th className={th}>Cantidad</th>
              <th className={th}>Unid.</th>
              <th className={th}>US$ FOB unit.</th>
              <th className={th}>US$ FOB</th>
              <th className={th}>País origen</th>
              <th className={th}>Vía</th>
              <th className={th}>Aduana · despacho</th>
              <th className={th}>US$ Impuestos</th>
              <th className={th + " text-left"}>Descripción de la posición</th>
            </tr>
          </thead>
          <tbody>
            {data.registros.map((r, i) => (
              <Fragment key={clave(r)}>
              <tr className="border-b border-(--border-soft) align-top">
                <td className="px-2 py-1.5 text-right text-(--fg-faint)">{(data.pagina - 1) * data.porPagina + i + 1}</td>
                <td className="px-2 py-1.5 text-center whitespace-nowrap">{periodoLabel(r.periodo)}</td>
                <td className="px-2 py-1.5 text-center font-mono whitespace-nowrap">{r.ncm}</td>
                <td className="px-2 py-1.5 text-center min-w-40">{nombreLegible(r.importador)}{r.cuit ? <p className="text-(--fg-faint)">{cuitLegible(r.cuit)}</p> : null}</td>
                <td className="px-2 py-1.5 text-right whitespace-nowrap">{numero(r.cantidad, 2)}</td>
                <td className="px-2 py-1.5 text-center">{r.unidad}</td>
                <td className="px-2 py-1.5 text-right whitespace-nowrap">{r.precio !== null ? numero(r.precio, 2) : "—"}</td>
                <td className="px-2 py-1.5 text-right whitespace-nowrap">{numero(r.fob, 2)}</td>
                <td className="px-2 py-1.5 text-center">{r.paisOrigen}{r.paisProcedencia && r.paisProcedencia !== r.paisOrigen ? <p className="text-(--fg-faint)">vía {r.paisProcedencia}</p> : null}</td>
                <td className="px-2 py-1.5 text-center">{r.via}</td>
                <td className="px-2 py-1.5 text-center whitespace-nowrap">{r.aduana}<p className="font-mono text-(--fg-faint)">{r.despacho} · {r.item}</p></td>
                <td className="px-2 py-1.5 text-right whitespace-nowrap">
                  {r.impuestos !== null ? (
                    <button onClick={() => setAbierto(abierto === clave(r) ? null : clave(r))} className="underline decoration-dotted text-(--fg) hover:text-(--radar)" title="Ver el desglose">
                      {numero(r.impuestos, 2)}
                    </button>
                  ) : "—"}
                </td>
                <td className="px-2 py-1.5 min-w-96"><DescNcm texto={r.descripcion} className="text-(--fg-muted)" /></td>
              </tr>
              {abierto === clave(r) && (
                <tr className="bg-(--surface-raised) border-b border-(--border-soft)">
                  <td colSpan={13} className="px-4 py-3">
                    <p className="font-medium text-(--fg) mb-2">
                      Impuestos del ítem {r.item} del despacho {r.despacho}
                    </p>
                    <table className="text-xs">
                      <tbody>
                        {agrupar(r.impuestosDetalle).map((g) => (
                          <tr key={g.grupo} title={g.conceptos.map((t) => `${t.codigo} ${t.nombre}: US$ ${numero(t.monto, 2)}`).join("\n")}>
                            <td className="pr-4 py-0.5 text-(--fg-faint) font-mono">{g.conceptos.map((t) => t.codigo).slice(0, 3).join(", ")}{g.conceptos.length > 3 ? "…" : ""}</td>
                            <td className="pr-4 py-0.5 text-(--fg)">{g.grupo === "En garantía" ? "En garantía (no pagado)" : g.grupo}</td>
                            <td className="pr-4 py-0.5 text-(--fg-faint)">{g.conceptos.length > 1 ? (g.grupo === "Ingresos brutos" ? `percepción en ${g.conceptos.length} jurisdicciones` : g.conceptos.map((t) => t.nombre).join(" + ")) : g.conceptos[0].nombre !== g.grupo ? g.conceptos[0].nombre : ""}</td>
                            <td className="py-0.5 text-right">US$ {numero(g.monto, 2)}</td>
                          </tr>
                        ))}
                        <tr className="font-semibold border-t border-(--border)">
                          <td /><td className="pr-4 py-1">Total pagado</td><td /><td className="py-1 text-right">US$ {numero(r.impuestos ?? 0, 2)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </td>
                </tr>
              )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-2">
        <Paginado pagina={pagina} paginas={paginas} onPagina={setPagina} />
      </div>
    </div>
  );
}

// Detalle de exportaciones: ARCA no publica despachos ni exportador; cada renglón es un mes,
// producto, país de destino, vía y aduana, con la cantidad de declaraciones.
function RegistrosExpo({ filtros }: { filtros: Filtros }) {
  const [pagina, setPagina] = useState(1);
  const [data, setData] = useState<{ total: number; pagina: number; porPagina: number; maxDescarga: number; registros: RegistroExpo[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const qs = query(filtros);

  useEffect(() => {
    let vivo = true;
    setCargando(true);
    setError(null);
    fetch(`/api/comex/registros?${qs}&pagina=${pagina}`).then(async (r) => {
      const body = await r.json().catch(() => ({ error: `Error del servidor (${r.status}).` }));
      if (!vivo) return;
      if (!r.ok) setError(body.error || "No se pudo traer el detalle.");
      else setData(body);
    }).catch(() => vivo && setError("No se pudo traer el detalle.")).finally(() => vivo && setCargando(false));
    return () => { vivo = false; };
  }, [qs, pagina]);

  if (error) return <p className="text-sm text-(--fg-muted) py-6">{error}</p>;
  if (!data) return <p className="text-sm text-(--fg-muted) py-6 text-center">Cargando registros…</p>;
  const paginas = Math.min(Math.ceil(data.total / data.porPagina), 500);
  const th = "px-2 py-2 font-semibold uppercase text-center";
  return (
    <div>
      <p className="text-xs text-(--fg-muted) mb-2">
        {numero(data.total)} registros{cargando ? " · actualizando…" : ""}
        {data.total > data.maxDescarga ? ` · el Excel trae los primeros ${numero(data.maxDescarga)}` : ""}
      </p>
      <div className="overflow-x-auto rounded-md border border-(--border)">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-(--radar) text-white">
              <th className={th}>N.º</th>
              <th className={th}>Mes</th>
              <th className={th}>Partida aduanera</th>
              <th className={th}>País destino</th>
              <th className={th}>Kg neto</th>
              <th className={th}>Cantidad</th>
              <th className={th}>Unid.</th>
              <th className={th}>US$ FOB unit.</th>
              <th className={th}>US$ FOB</th>
              <th className={th}>Vía</th>
              <th className={th}>Aduana</th>
              <th className={th}>Declara&shy;ciones</th>
              <th className={th + " text-left"}>Descripción de la posición</th>
            </tr>
          </thead>
          <tbody>
            {data.registros.map((r, i) => (
              <tr key={i} className="border-b border-(--border-soft) align-top">
                <td className="px-2 py-1.5 text-right text-(--fg-faint)">{(data.pagina - 1) * data.porPagina + i + 1}</td>
                <td className="px-2 py-1.5 text-center whitespace-nowrap">{periodoLabel(r.periodo)}</td>
                <td className="px-2 py-1.5 text-center font-mono whitespace-nowrap">{r.ncm}</td>
                <td className="px-2 py-1.5 text-center">{r.paisDestino}</td>
                <td className="px-2 py-1.5 text-right whitespace-nowrap">{r.kg !== null ? numero(r.kg) : "—"}</td>
                <td className="px-2 py-1.5 text-right whitespace-nowrap">{numero(r.cantidad, 2)}</td>
                <td className="px-2 py-1.5 text-center">{r.unidad}</td>
                <td className="px-2 py-1.5 text-right whitespace-nowrap">{r.precio !== null ? numero(r.precio, 2) : "—"}</td>
                <td className="px-2 py-1.5 text-right whitespace-nowrap">{numero(r.fob, 2)}</td>
                <td className="px-2 py-1.5 text-center">{r.via}</td>
                <td className="px-2 py-1.5 text-center whitespace-nowrap">{r.aduana}</td>
                <td className="px-2 py-1.5 text-right">{numero(r.declaraciones)}</td>
                <td className="px-2 py-1.5 min-w-96"><DescNcm texto={r.descripcion} className="text-(--fg-muted)" /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-2">
        <Paginado pagina={pagina} paginas={paginas} onPagina={setPagina} />
      </div>
    </div>
  );
}
