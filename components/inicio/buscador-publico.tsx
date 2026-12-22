"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Search, Lock, Ship, CheckCircle2, XCircle } from "lucide-react";

type Vista = { cuit: string; denominacion: string | null; estado: string | null; limitada: boolean; importador: boolean | null; humana?: boolean };
type Sugerencia = { nombre: string; cuit: string };

const formatoCuit = (c: string) => `${c.slice(0, 2)}-${c.slice(2, 10)}-${c.slice(10)}`;

// Buscador de la página de inicio: CUIT (o nombre, con sugerencias) y vista previa gratuita.
export function BuscadorPublico({ logueado }: { logueado: boolean }) {
  const [texto, setTexto] = useState("");
  const [sug, setSug] = useState<Sugerencia[]>([]);
  const [estado, setEstado] = useState<"inicio" | "cargando" | "error" | "ok">("inicio");
  const [error, setError] = useState("");
  const [vista, setVista] = useState<Vista | null>(null);
  const tempo = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (tempo.current) clearTimeout(tempo.current);
    const q = texto.trim();
    if (q.length < 3 || /^[\d\s.-]+$/.test(q)) { setSug([]); return; }
    tempo.current = setTimeout(async () => {
      try {
        const r = await fetch(`/api/publico/buscar?q=${encodeURIComponent(q)}`);
        if (r.ok) setSug((await r.json()).resultados ?? []);
      } catch { setSug([]); }
    }, 300);
  }, [texto]);

  async function consultar(cuit: string) {
    setSug([]);
    setEstado("cargando");
    try {
      const r = await fetch(`/api/publico/cuit/${cuit}`);
      const b = await r.json().catch(() => ({ error: "Ocurrió un error. Probá de nuevo." }));
      if (!r.ok) { setError(b.error || "Ocurrió un error."); setEstado("error"); return; }
      setVista(b);
      setEstado("ok");
    } catch {
      setError("No se pudo completar la consulta. Probá de nuevo.");
      setEstado("error");
    }
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const d = texto.replace(/\D/g, "");
    if (d.length === 11) return consultar(d);
    if (sug.length) return consultar(sug[0].cuit);
    setError("Ingresá los 11 dígitos del CUIT o elegí una empresa de la lista.");
    setEstado("error");
  }

  const activo = vista?.estado === "ACTIVO" && !vista.limitada;
  const destino = vista ? (logueado ? `/?cuit=${vista.cuit}` : `/registro?cuit=${vista.cuit}`) : "/registro";

  return (
    <div>
      <form onSubmit={onSubmit} className="relative">
        <div className="flex gap-2 rounded-xl border border-(--border) bg-(--surface) p-2 shadow-sm focus-within:border-(--radar-dim)">
          <Search size={20} className="ml-2 self-center text-(--fg-faint)" />
          <input
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="CUIT o razón social, ej. 30-12345678-9"
            aria-label="CUIT o razón social"
            className="flex-1 bg-transparent border-0 px-2 py-2.5 text-base text-(--fg) placeholder:text-(--fg-faint) outline-none focus:outline-none focus:ring-0"
          />
          <button type="submit" disabled={estado === "cargando"} className="rounded-lg bg-(--radar) px-6 text-sm font-medium text-white disabled:opacity-60">
            {estado === "cargando" ? "Buscando…" : "Buscar"}
          </button>
        </div>
        {sug.length > 0 && (
          <ul className="absolute z-10 mt-1 w-full rounded-lg border border-(--border) bg-(--surface-raised) shadow-lg overflow-hidden">
            {sug.map((s) => (
              <li key={s.cuit}>
                <button type="button" onClick={() => { setTexto(s.nombre); consultar(s.cuit); }} className="w-full flex justify-between gap-3 px-4 py-2.5 text-left text-sm hover:bg-(--surface)">
                  <span className="text-(--fg)">{s.nombre}</span>
                  <span className="text-(--fg-faint) font-mono text-xs">{formatoCuit(s.cuit)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </form>

      {estado === "error" && <p className="mt-4 text-sm text-(--danger) text-center">{error}</p>}

      {estado === "ok" && vista && (
        <div className="mt-6 rounded-xl border border-(--border) bg-(--surface) p-6 shadow-sm">
          <p className="text-xs uppercase tracking-wider text-(--radar) font-semibold mb-1">Vista previa</p>
          <h3 className="font-display text-2xl font-semibold text-(--fg)">
            {vista.humana ? "Persona humana" : vista.denominacion ?? "Razón social no disponible"}
          </h3>
          <p className="text-sm text-(--fg-muted) font-display">CUIT {formatoCuit(vista.cuit)}</p>

          {vista.humana && (
            <p className="mt-3 text-sm text-(--fg-muted)">
              Para proteger los datos personales, la información de personas humanas se muestra solo con una cuenta.
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            {(vista.estado || vista.limitada) && (
              <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${activo ? "bg-(--ok-bg) text-(--ok)" : "bg-(--danger-bg) text-(--danger)"}`}>
                {activo ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                {vista.limitada ? "CUIT limitada o cancelada en ARCA" : activo ? "CUIT activo en ARCA" : `CUIT ${String(vista.estado).toLowerCase()} en ARCA`}
              </span>
            )}
            {vista.importador && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-(--radar-dim) bg-(--radar-glow) px-3 py-1 text-xs font-medium text-(--radar)">
                <Ship size={13} /> Importador
              </span>
            )}
          </div>

          <div className="mt-5 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {["Situación en BCRA", "Score Radar", "Apócrifos", vista.importador ? "Importaciones 12 meses" : "Cheques rechazados"].map((t) => (
              <div key={t} className="rounded-lg border border-(--border) bg-(--bg) p-3">
                <p className="text-[11px] uppercase tracking-wider text-(--fg-faint) mb-1">{t}</p>
                <p className="flex items-center gap-1.5 text-sm text-(--fg-muted)"><Lock size={13} /> <span className="blur-[3px] select-none">Normal · 1,0</span></p>
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link href={destino} className="rounded-lg bg-(--radar) px-5 py-2.5 text-sm font-medium text-white">
              {logueado ? "Ver informe completo" : "Ver informe completo gratis"}
            </Link>
            {!logueado && (
              <Link href={`/login?cuit=${vista.cuit}`} className="text-sm text-(--fg-muted) hover:text-(--radar)">Ya tengo cuenta</Link>
            )}
            {!logueado && <span className="text-xs text-(--fg-faint)">15 días gratis, sin tarjeta.</span>}
          </div>
        </div>
      )}
    </div>
  );
}
