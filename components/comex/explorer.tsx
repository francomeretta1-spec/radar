"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Search, ArrowLeft } from "lucide-react";
import { Card } from "@/components/ui/card";

type Modo = "importador" | "producto";
type Rango = "12" | "24" | "todo";

type RangoInfo = { desde: number; hasta: number; ultimo: number | null; primero: number | null };
type Mes = { periodo: string; fob: number };
type Monto = { nombre: string; fob: number };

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
  | { tipo: "cargando" }
  | { tipo: "error"; mensaje: string }
  | { tipo: "lista"; data: ListaImportadores }
  | { tipo: "importador"; data: FichaImportador }
  | { tipo: "producto"; data: FichaProducto };

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

function periodoLabel(p: string | number) {
  const s = String(p);
  return `${MESES[Number(s.slice(4, 6)) - 1]} '${s.slice(2, 4)}`;
}

function usd(v: number) {
  if (v >= 1e9) return `USD ${(v / 1e9).toLocaleString("es-AR", { maximumFractionDigits: 2 })} mil M`;
  if (v >= 1e6) return `USD ${(v / 1e6).toLocaleString("es-AR", { maximumFractionDigits: 1 })} M`;
  if (v >= 1e3) return `USD ${(v / 1e3).toLocaleString("es-AR", { maximumFractionDigits: 0 })} mil`;
  return `USD ${v.toLocaleString("es-AR", { maximumFractionDigits: 0 })}`;
}

function numero(v: number, dec = 0) {
  return v.toLocaleString("es-AR", { maximumFractionDigits: dec });
}

// ARCA publica la Ñ como #.
function nombreLegible(n: string) {
  return n.replace(/#/g, "Ñ");
}

function cuitLegible(c: string) {
  return `${c.slice(0, 2)}-${c.slice(2, 10)}-${c.slice(10)}`;
}

const RANGOS: { valor: Rango; label: string }[] = [
  { valor: "12", label: "Últimos 12 meses" },
  { valor: "24", label: "Últimos 24 meses" },
  { valor: "todo", label: "Desde 2017" },
];

export function ComexExplorer() {
  const [modo, setModo] = useState<Modo>("importador");
  const [rango, setRango] = useState<Rango>("12");
  const [texto, setTexto] = useState("");
  const [vista, setVista] = useState<Vista>({ tipo: "inicio" });
  const [historial, setHistorial] = useState<Vista[]>([]);

  async function pedir<T>(url: string): Promise<T | null> {
    setVista({ tipo: "cargando" });
    try {
      const res = await fetch(url);
      const body = await res.json();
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

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = texto.trim();
    if (!q) return;
    setHistorial([]);
    if (modo === "importador") buscarImportadores(q);
    else abrirProducto(q);
  }

  function cambiarRango(r: Rango) {
    setRango(r);
    if (vista.tipo === "lista") buscarImportadores(texto.trim(), r);
    if (vista.tipo === "importador") pedir<FichaImportador>(`/api/comex/importador/${vista.data.importador.id}?rango=${r}`).then((d) => d && setVista({ tipo: "importador", data: d }));
    if (vista.tipo === "producto") pedir<FichaProducto>(`/api/comex/producto?ncm=${encodeURIComponent(vista.data.ncm)}&rango=${r}`).then((d) => d && setVista({ tipo: "producto", data: d }));
  }

  function volver() {
    const anterior = historial[historial.length - 1];
    if (!anterior) return;
    setHistorial((h) => h.slice(0, -1));
    setVista(anterior);
  }

  return (
    <div className="max-w-5xl mx-auto w-full px-6 py-10">
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-(--radar) mb-1">Comercio exterior</h1>
        <p className="text-sm text-(--fg-muted)">
          Importaciones declaradas en la Aduana desde 2017, según los datos públicos de ARCA.
        </p>
      </div>

      <div className="flex gap-1 mb-3">
        {(["importador", "producto"] as Modo[]).map((m) => (
          <button
            key={m}
            onClick={() => { setModo(m); setTexto(""); setVista({ tipo: "inicio" }); setHistorial([]); }}
            className={`px-3 py-1.5 rounded-md text-sm transition-colors ${modo === m ? "bg-(--radar) text-white" : "text-(--fg-muted) hover:text-(--fg) bg-(--surface) border border-(--border)"}`}
          >
            {m === "importador" ? "Por importador" : "Por producto"}
          </button>
        ))}
      </div>

      <form onSubmit={onSubmit} className="flex gap-2">
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder={modo === "importador" ? "Nombre o CUIT de la empresa, ej. Papelera San Andrés" : "Posición arancelaria, ej. 4703 o 4703.29.00"}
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

      <div className="flex flex-wrap items-center gap-2 mt-3">
        {RANGOS.map((r) => (
          <button
            key={r.valor}
            onClick={() => cambiarRango(r.valor)}
            className={`px-2.5 py-1 rounded-full text-xs border transition-colors ${rango === r.valor ? "border-(--radar) text-(--radar) bg-(--radar-glow)" : "border-(--border) text-(--fg-muted)"}`}
          >
            {r.label}
          </button>
        ))}
      </div>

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
    </div>
  );
}

function RangoTexto({ r }: { r: RangoInfo }) {
  if (!r.ultimo) return <p className="text-xs text-(--fg-faint)">Todavía no hay meses cargados.</p>;
  return (
    <p className="text-xs text-(--fg-faint)">
      Período: {periodoLabel(r.desde)} a {periodoLabel(r.hasta)} · Fuente: ARCA, información agregada de comercio exterior. Montos FOB en dólares.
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

function Kpis({ items }: { items: { label: string; valor: string }[] }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {items.map((k) => (
        <div key={k.label} className="rounded-xl border border-(--border) bg-(--surface) p-4">
          <p className="text-[11px] uppercase tracking-wider text-(--fg-faint) mb-1">{k.label}</p>
          <p className="font-display text-lg font-semibold text-(--fg)">{k.valor}</p>
        </div>
      ))}
    </div>
  );
}

function GraficoMensual({ data }: { data: Mes[] }) {
  const puntos = data.map((m) => ({ periodo: periodoLabel(m.periodo), fob: m.fob }));
  return (
    <Card title="FOB importado por mes">
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={puntos} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis dataKey="periodo" tick={{ fill: "var(--fg-muted)", fontSize: 11 }} axisLine={{ stroke: "var(--border)" }} tickLine={false} />
          <YAxis tick={{ fill: "var(--fg-muted)", fontSize: 11 }} axisLine={false} tickLine={false} width={0} />
          <Tooltip
            cursor={{ fill: "var(--radar-glow)" }}
            contentStyle={{ background: "var(--surface-raised)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }}
            formatter={((v: unknown) => [usd(Number(v) || 0), "FOB"]) as never}
          />
          <Bar dataKey="fob" fill="var(--radar)" radius={[3, 3, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </Card>
  );
}

function Ranking({ titulo, items, total }: { titulo: string; items: Monto[]; total: number }) {
  return (
    <Card title={titulo}>
      <ul className="space-y-2">
        {items.slice(0, 10).map((x) => (
          <li key={x.nombre} className="text-sm">
            <div className="flex justify-between gap-2">
              <span className="text-(--fg)">{x.nombre}</span>
              <span className="text-(--fg-muted)">{usd(x.fob)}</span>
            </div>
            <div className="h-1.5 rounded-full bg-(--surface-raised) mt-1">
              <div className="h-1.5 rounded-full bg-(--radar)" style={{ width: `${total > 0 ? Math.max(2, (x.fob / total) * 100) : 0}%` }} />
            </div>
          </li>
        ))}
      </ul>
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
                        {p.descripcion && <p className="text-xs text-(--fg-muted)">{p.descripcion}</p>}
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
      <Aviso />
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
      <Aviso />
    </>
  );
}

function Aviso() {
  return (
    <p className="text-xs text-(--fg-faint)">
      ARCA publica el nombre del importador recortado a 30 caracteres y sin CUIT, por lo que puede haber coincidencias entre empresas con nombres parecidos. Los precios por unidad son promedios simples (FOB dividido cantidad declarada).
    </p>
  );
}
