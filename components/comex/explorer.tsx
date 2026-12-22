"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, ArrowLeft } from "lucide-react";
import { Card } from "@/components/ui/card";
import { BusquedaComex, MesAnio } from "@/components/comex/busqueda";
import { Kpis, GraficoMensual, Ranking, periodoLabel, usd, numero, nombreLegible, cuitLegible, DescNcm, type Mes, type Monto } from "@/components/comex/comun";

type Modo = "busqueda" | "importador" | "producto";
type Rango = string; // "AAAAMM-AAAAMM"

type RangoInfo = { desde: number; hasta: number; ultimo: number | null; primero: number | null };

type ListaImportadores = {
  rango: RangoInfo;
  resultados: { id: number; nombre: string; cuit: string | null; fob: number; despachos: number; desde: number | null; hasta: number | null }[];
};

type FichaImportador = {
  rango: RangoInfo;
  importador: { id: number; nombre: string; cuit: string | null };
  totales: { fob: number; items: number; despachos: number; meses: number; productos: number };
  porMes: Mes[];
  productos: { ncm: string; descripcion: string | null; unidad: string; fob: number; cantidad: number; precio: number | null; despachos: number; paises: string[] }[];
  paises: Monto[];
  aduanas: Monto[];
  vias: Monto[];
};

type FichaProducto = {
  rango: RangoInfo;
  ncm: string;
  unidad: string | null;
  totales: { fob: number; despachos: number; importadores: number };
  porMes: Mes[];
  posiciones: { ncm: string; descripcion: string | null; fob: number }[];
  paises: Monto[];
  importadores: { id: number; nombre: string; cuit: string | null; fob: number; despachos: number; cantidad: number; precio: number | null; desde: number; hasta: number }[];
};

type Vista =
  | { tipo: "inicio" }
  | { tipo: "busqueda" }
  | { tipo: "cargando" }
  | { tipo: "error"; mensaje: string }
  | { tipo: "lista"; data: ListaImportadores }
  | { tipo: "importador"; data: FichaImportador }
  | { tipo: "producto"; data: FichaProducto };

function restar(p: number, k: number) {
  let a = Math.floor(p / 100), m = (p % 100) - k;
  while (m <= 0) { m += 12; a--; }
  return a * 100 + m;
}

export function ComexExplorer() {
  const [seccion, setSeccion] = useState<"impo" | "expo">("impo");
  const [modo, setModo] = useState<Modo>("busqueda");
  const [meses, setMeses] = useState<{ primero: number; ultimo: number } | null>(null);
  const [periodo, setPeriodo] = useState<{ desde: number; hasta: number } | null>(null);
  const rango: Rango = periodo ? `${periodo.desde}-${periodo.hasta}` : "12";

  useEffect(() => {
    fetch("/api/comex/opciones").then((r) => r.json()).then((b) => {
      if (b?.meses?.primero && b?.meses?.ultimo) {
        setMeses({ primero: b.meses.primero, ultimo: b.meses.ultimo });
        setPeriodo({ desde: Math.max(b.meses.primero, restar(b.meses.ultimo, 11)), hasta: b.meses.ultimo });
      }
    }).catch(() => { /* queda "últimos 12 meses" por defecto */ });
  }, []);

  const anios = useMemo(() => {
    if (!meses) return [];
    const out: number[] = [];
    for (let a = Math.floor(meses.ultimo / 100); a >= Math.floor(meses.primero / 100); a--) out.push(a);
    return out;
  }, [meses]);
  const [texto, setTexto] = useState("");
  const [vista, setVista] = useState<Vista>({ tipo: "inicio" });
  const [historial, setHistorial] = useState<Vista[]>([]);

  async function pedir<T>(url: string): Promise<T | null> {
    setVista({ tipo: "cargando" });
    try {
      const res = await fetch(url);
      const body = await res.json().catch(() => ({ error: res.status === 504 ? "La base de comercio exterior no respondió a tiempo (probablemente el puerto del servidor está bloqueado)." : `Error del servidor (${res.status}).` }));
      if (!res.ok) {
        setVista({ tipo: "error", mensaje: body.error || "Ocurrió un error." });
        return null;
      }
      return body as T;
    } catch {
      setVista({ tipo: "error", mensaje: "No se pudo completar la búsqueda. Probá de nuevo." });
      return null;
    }
  }

  function recordar() {
    if (modo === "busqueda") {
      setHistorial([{ tipo: "busqueda" }]);
      return;
    }
    if (vista.tipo === "lista" || vista.tipo === "importador" || vista.tipo === "producto") {
      setHistorial((h) => [...h, vista]);
    }
  }

  async function buscarImportadores(q: string, r: Rango = rango) {
    const data = await pedir<ListaImportadores>(`/api/comex/importadores?q=${encodeURIComponent(q)}&rango=${r}`);
    if (data) setVista({ tipo: "lista", data });
  }

  async function abrirImportador(id: number, r: Rango = rango) {
    recordar();
    setModo("importador");
    const data = await pedir<FichaImportador>(`/api/comex/importador/${id}?rango=${r}`);
    if (data) setVista({ tipo: "importador", data });
  }

  async function abrirProducto(ncm: string, r: Rango = rango) {
    recordar();
    setModo("producto");
    setTexto(ncm);
    const data = await pedir<FichaProducto>(`/api/comex/producto?ncm=${encodeURIComponent(ncm)}&rango=${r}`);
    if (data) setVista({ tipo: "producto", data });
  }

  // Desde el informe de "Consultar CUIT": /comex?importador=ID&nombre=...&desde=AAAAMM
  // abre Mis búsquedas con ese importador como filtro y la búsqueda hecha.
  const [inicial, setInicial] = useState<{ importadores: { codigo: string; nombre: string }[]; desde: number | null } | null>(null);
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const ids = (sp.get("importador") ?? "").split(",").map(Number).filter((x) => Number.isInteger(x) && x > 0).slice(0, 10);
    if (ids.length) {
      const nombres = (sp.get("nombre") ?? "").split("|");
      const desde = Number(sp.get("desde"));
      setInicial({
        importadores: ids.map((id, i) => ({ codigo: String(id), nombre: nombres[i] || `Importador ${id}` })),
        desde: /^\d{6}$/.test(String(desde)) ? desde : null,
      });
    }
  }, []);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = texto.trim();
    if (!q) return;
    setHistorial([]);
    if (modo === "importador") buscarImportadores(q);
    else abrirProducto(q);
  }

  function cambiarPeriodo(desde: number, hasta: number) {
    setPeriodo({ desde, hasta });
    cambiarRango(`${desde}-${hasta}`);
  }

  function cambiarRango(r: Rango) {
    if (vista.tipo === "lista") buscarImportadores(texto.trim(), r);
    if (vista.tipo === "importador") pedir<FichaImportador>(`/api/comex/importador/${vista.data.importador.id}?rango=${r}`).then((d) => d && setVista({ tipo: "importador", data: d }));
    if (vista.tipo === "producto") pedir<FichaProducto>(`/api/comex/producto?ncm=${encodeURIComponent(vista.data.ncm)}&rango=${r}`).then((d) => d && setVista({ tipo: "producto", data: d }));
  }

  function volver() {
    const anterior = historial[historial.length - 1];
    if (!anterior) return;
    setHistorial((h) => h.slice(0, -1));
    if (anterior.tipo === "busqueda") {
      setModo("busqueda");
      setVista({ tipo: "inicio" });
      return;
    }
    setVista(anterior);
  }

  return (
    <div className="max-w-[1500px] mx-auto w-full px-6 py-10">
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-(--radar) mb-1">Comercio exterior</h1>
        <p className="text-sm text-(--fg-muted)">
          Importaciones y exportaciones declaradas en la Aduana desde 2017, según los datos de ARCA.
        </p>
      </div>

      <div className="flex gap-6 border-b border-(--border) mb-4">
        {([["impo", "Importaciones"], ["expo", "Exportaciones"]] as const).map(([v, label]) => (
          <button
            key={v}
            onClick={() => setSeccion(v)}
            className={`-mb-px pb-2 text-base font-medium border-b-2 transition-colors ${seccion === v ? "border-(--radar) text-(--radar)" : "border-transparent text-(--fg-muted) hover:text-(--fg)"}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className={seccion === "expo" ? "" : "hidden"}>
        <BusquedaComex flujo="expo" onImportador={() => {}} onProducto={() => {}} />
      </div>

      <div className={seccion === "impo" ? "" : "hidden"}>
      <div className="flex gap-1 mb-3">
        {(["busqueda", "importador", "producto"] as Modo[]).map((m) => (
          <button
            key={m}
            onClick={() => { setModo(m); setTexto(""); setVista({ tipo: "inicio" }); setHistorial([]); }}
            className={`px-3 py-1.5 rounded-md text-sm transition-colors ${modo === m ? "bg-(--radar) text-white" : "text-(--fg-muted) hover:text-(--fg) bg-(--surface) border border-(--border)"}`}
          >
            {m === "busqueda" ? "Mis búsquedas" : m === "importador" ? "Ficha de importador" : "Ficha de producto"}
          </button>
        ))}
      </div>

      <div className={modo === "busqueda" ? "" : "hidden"}>
        <BusquedaComex key={inicial ? inicial.importadores.map((x) => x.codigo).join(",") : "inicio"} inicial={inicial} onImportador={(id) => abrirImportador(id)} onProducto={(ncm) => abrirProducto(ncm)} />
      </div>

      {modo !== "busqueda" && (
        <>
      <form onSubmit={onSubmit} className="flex gap-2">
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder={modo === "importador" ? "Nombre o CUIT de la empresa importadora" : "Posición arancelaria, ej. 8471 o 8471.30.12"}
          aria-label={modo === "importador" ? "Nombre del importador" : "Posición arancelaria"}
          className="flex-1 rounded-md bg-(--surface) border border-(--border) px-4 py-3 text-base text-(--fg) placeholder:text-(--fg-faint) focus:border-(--radar-dim) transition-colors"
        />
        <button
          type="submit"
          disabled={vista.tipo === "cargando"}
          className="flex items-center gap-2 rounded-md bg-(--radar) text-white px-5 text-sm font-medium disabled:opacity-60"
        >
          <Search size={16} /> Buscar
        </button>
      </form>

      {meses && periodo && (
        <div className="flex flex-wrap items-center gap-3 mt-3">
          <span className="text-sm text-(--fg-muted)">De</span>
          <MesAnio valor={periodo.desde} anios={anios} primero={meses.primero} ultimo={meses.ultimo} onChange={(v) => cambiarPeriodo(v, Math.max(v, periodo.hasta))} />
          <span className="text-sm text-(--fg-muted)">a</span>
          <MesAnio valor={periodo.hasta} anios={anios} primero={meses.primero} ultimo={meses.ultimo} onChange={(v) => cambiarPeriodo(Math.min(v, periodo.desde), v)} />
          <div className="flex flex-wrap gap-1 text-xs">
            {([["Último mes", 0], ["Últimos 12", 11], ["Últimos 24", 23], ["Desde 2017", -1]] as const).map(([label, k]) => {
              const desde = k < 0 ? meses.primero : Math.max(meses.primero, restar(meses.ultimo, k));
              const activo = periodo.desde === desde && periodo.hasta === meses.ultimo;
              return (
                <button key={label} type="button" onClick={() => cambiarPeriodo(desde, meses.ultimo)}
                  className={`rounded-full border px-2.5 py-1 transition-colors ${activo ? "border-(--radar) text-(--radar) bg-(--radar-glow)" : "border-(--border) text-(--fg-muted) hover:text-(--fg)"}`}>
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-8 space-y-4">
        {historial.length > 0 && vista.tipo !== "cargando" && (
          <button onClick={volver} className="flex items-center gap-1 text-sm text-(--fg-muted) hover:text-(--fg)">
            <ArrowLeft size={14} /> Volver
          </button>
        )}
        {vista.tipo === "inicio" && (
          <p className="text-sm text-(--fg-muted) py-10 text-center">
            {modo === "importador"
              ? "Buscá una empresa para ver todo lo que importó: productos, países de origen, aduanas y evolución mes a mes."
              : "Buscá un producto por su posición arancelaria para ver quién lo importa, cuánto, de dónde y a qué precio."}
          </p>
        )}
        {vista.tipo === "cargando" && <p className="text-sm text-(--fg-muted) py-10 text-center">Buscando…</p>}
        {vista.tipo === "error" && <p className="text-sm text-(--danger) py-6">{vista.mensaje}</p>}
        {vista.tipo === "lista" && <Lista data={vista.data} onAbrir={(id) => abrirImportador(id)} />}
        {vista.tipo === "importador" && <Importador data={vista.data} onProducto={(ncm) => abrirProducto(ncm)} />}
        {vista.tipo === "producto" && <Producto data={vista.data} onImportador={(id) => abrirImportador(id)} onPosicion={(ncm) => abrirProducto(ncm)} />}
      </div>
        </>
      )}
      </div>
    </div>
  );
}

function RangoTexto({ r }: { r: RangoInfo }) {
  if (!r.ultimo) return <p className="text-xs text-(--fg-faint)">Todavía no hay meses cargados.</p>;
  return (
    <p className="text-xs text-(--fg-faint)">
      Período: {periodoLabel(r.desde)} a {periodoLabel(r.hasta)} · Fuente: ARCA. Montos FOB en dólares.
    </p>
  );
}

function Lista({ data, onAbrir }: { data: ListaImportadores; onAbrir: (id: number) => void }) {
  if (data.resultados.length === 0) return <p className="text-sm text-(--fg-muted)">No encontramos importadores con ese nombre.</p>;
  return (
    <Card title={`${data.resultados.length} importadores encontrados`}>
      <RangoTexto r={data.rango} />
      <table className="w-full text-sm mt-3">
        <thead>
          <tr className="text-left text-xs text-(--fg-faint) border-b border-(--border)">
            <th className="py-2 font-medium">Importador</th>
            <th className="py-2 font-medium text-right">FOB en el período</th>
            <th className="py-2 font-medium text-right">Despachos</th>
          </tr>
        </thead>
        <tbody>
          {data.resultados.map((r) => (
            <tr key={r.id} className="border-b border-(--border-soft) hover:bg-(--surface-raised) cursor-pointer" onClick={() => onAbrir(r.id)}>
              <td className="py-2 text-(--radar)">
                {nombreLegible(r.nombre)}
                {r.cuit && <span className="ml-2 text-xs text-(--fg-faint)">CUIT {cuitLegible(r.cuit)}</span>}
              </td>
              <td className="py-2 text-right">{r.fob > 0 ? usd(r.fob) : "—"}</td>
              <td className="py-2 text-right">{r.despachos > 0 ? numero(r.despachos) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function Importador({ data, onProducto }: { data: FichaImportador; onProducto: (ncm: string) => void }) {
  const t = data.totales;
  return (
    <>
      <div>
        <h2 className="font-display text-xl font-semibold text-(--fg)">{nombreLegible(data.importador.nombre)}</h2>
        {data.importador.cuit && <p className="text-sm text-(--fg-muted)">CUIT {cuitLegible(data.importador.cuit)} (según el padrón de ARCA)</p>}
        <RangoTexto r={data.rango} />
      </div>
      {t.fob === 0 ? (
        <p className="text-sm text-(--fg-muted)">No registra importaciones en este período. Probá con un rango más largo.</p>
      ) : (
        <>
          <Kpis items={[
            { label: "FOB importado", valor: usd(t.fob) },
            { label: "Despachos", valor: numero(t.despachos) },
            { label: "Meses con operaciones", valor: numero(t.meses) },
            { label: "Productos distintos", valor: numero(t.productos) },
          ]} />
          <GraficoMensual data={data.porMes} />
          <Card title="Qué importó">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-(--fg-faint) border-b border-(--border)">
                    <th className="py-2 font-medium">Posición</th>
                    <th className="py-2 font-medium">Origen</th>
                    <th className="py-2 font-medium text-right">FOB</th>
                    <th className="py-2 font-medium text-right">Cantidad</th>
                    <th className="py-2 font-medium text-right">USD por unidad</th>
                  </tr>
                </thead>
                <tbody>
                  {data.productos.map((p) => (
                    <tr key={p.ncm + p.unidad} className="border-b border-(--border-soft)">
                      <td className="py-2">
                        <button onClick={() => onProducto(p.ncm)} className="text-(--radar) hover:underline font-mono text-xs">{p.ncm}</button>
                        <DescNcm texto={p.descripcion} className="text-xs text-(--fg-muted)" />
                      </td>
                      <td className="py-2 text-xs text-(--fg-muted)">{p.paises.slice(0, 3).join(", ")}{p.paises.length > 3 ? "…" : ""}</td>
                      <td className="py-2 text-right">{usd(p.fob)}</td>
                      <td className="py-2 text-right text-xs">{numero(p.cantidad, 2)} {p.unidad}</td>
                      <td className="py-2 text-right text-xs">{p.precio !== null ? numero(p.precio, 2) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <div className="grid sm:grid-cols-3 gap-4">
            <Ranking titulo="País de origen" items={data.paises} total={t.fob} />
            <Ranking titulo="Aduana" items={data.aduanas} total={t.fob} />
            <Ranking titulo="Vía de transporte" items={data.vias} total={t.fob} />
          </div>
        </>
      )}
    </>
  );
}

function Producto({ data, onImportador, onPosicion }: { data: FichaProducto; onImportador: (id: number) => void; onPosicion: (ncm: string) => void }) {
  const t = data.totales;
  return (
    <>
      <div>
        <h2 className="font-display text-xl font-semibold text-(--fg)">Posición {data.ncm}</h2>
        <RangoTexto r={data.rango} />
      </div>
      {t.fob === 0 ? (
        <p className="text-sm text-(--fg-muted)">No hay importaciones de esa posición en este período.</p>
      ) : (
        <>
          <Kpis items={[
            { label: "FOB importado", valor: usd(t.fob) },
            { label: "Importadores", valor: numero(t.importadores) },
            { label: "Despachos", valor: numero(t.despachos) },
            { label: "Posiciones incluidas", valor: numero(data.posiciones.length) },
          ]} />
          <GraficoMensual data={data.porMes} />
          <Card title="Quién lo importó">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-(--fg-faint) border-b border-(--border)">
                    <th className="py-2 font-medium">Importador</th>
                    <th className="py-2 font-medium text-right">FOB</th>
                    <th className="py-2 font-medium text-right">Participación</th>
                    <th className="py-2 font-medium text-right">Cantidad{data.unidad ? ` (${data.unidad})` : ""}</th>
                    <th className="py-2 font-medium text-right">USD por {data.unidad ?? "unidad"}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.importadores.map((i) => (
                    <tr key={i.id} className="border-b border-(--border-soft)">
                      <td className="py-2">
                        <button onClick={() => onImportador(i.id)} className="text-(--radar) hover:underline text-left">{nombreLegible(i.nombre)}</button>
                      </td>
                      <td className="py-2 text-right">{usd(i.fob)}</td>
                      <td className="py-2 text-right text-xs">{numero((i.fob / t.fob) * 100, 1)}%</td>
                      <td className="py-2 text-right text-xs">{i.cantidad > 0 ? numero(i.cantidad, 2) : "—"}</td>
                      <td className="py-2 text-right text-xs">{i.precio !== null ? numero(i.precio, 2) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <div className="grid sm:grid-cols-2 gap-4">
            <Ranking titulo="País de origen" items={data.paises} total={t.fob} />
            {data.posiciones.length > 1 ? (
              <Card title="Posiciones incluidas">
                <ul className="space-y-1 text-sm">
                  {data.posiciones.slice(0, 15).map((p) => (
                    <li key={p.ncm} className="flex justify-between gap-2">
                      <button onClick={() => onPosicion(p.ncm)} className="text-(--radar) hover:underline font-mono text-xs">{p.ncm}</button>
                      <span className="text-(--fg-muted)">{usd(p.fob)}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            ) : <div />}
          </div>
        </>
      )}
    </>
  );
}

