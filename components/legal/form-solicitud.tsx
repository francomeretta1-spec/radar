"use client";

import { useState } from "react";

export type TipoSolicitud = "arrepentimiento" | "baja" | "datos";

const OPCIONES_DATOS = [
  { v: "acceso", t: "Ver qué datos tiene Radar sobre mí" },
  { v: "consultas", t: "Saber quién consultó mi CUIT en los últimos 6 meses" },
  { v: "rectificacion", t: "Corregir o actualizar un dato" },
  { v: "supresion", t: "Borrar mis datos" },
];

// Formulario público (sin login) para arrepentimiento, baja y derechos de datos personales.
// Devuelve un código de solicitud en pantalla.
export function FormSolicitud({ tipo, boton, motivos }: { tipo: TipoSolicitud; boton: string; motivos?: string[] }) {
  const opciones = motivos ? OPCIONES_DATOS.filter((o) => motivos.includes(o.v)) : OPCIONES_DATOS;
  const [email, setEmail] = useState("");
  const [nombre, setNombre] = useState("");
  const [cuit, setCuit] = useState("");
  const [motivo, setMotivo] = useState(opciones[0].v);
  const [detalle, setDetalle] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [codigo, setCodigo] = useState<string | null>(null);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      const r = await fetch("/api/solicitudes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tipo, email, nombre, cuit, motivo: tipo === "datos" ? motivo : undefined, detalle }),
      });
      const b = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(b?.error || "No se pudo enviar la solicitud.");
      setCodigo(b.codigo);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar la solicitud.");
    } finally {
      setEnviando(false);
    }
  }

  if (codigo) {
    return (
      <div className="rounded-lg border border-(--border) bg-(--surface) p-6" role="status">
        <p className="text-(--fg) font-semibold">Recibimos tu solicitud.</p>
        <p className="mt-2">Tu código de solicitud es:</p>
        <p className="mt-2 font-mono text-2xl font-semibold text-(--fg) tracking-wider">{codigo}</p>
        <p className="mt-3">Guardalo para cualquier consulta. Te vamos a responder a {email} dentro de las 24 horas.</p>
      </div>
    );
  }

  const input = "w-full rounded-md bg-(--surface) border border-(--border) px-3.5 py-2.5 text-sm text-(--fg) focus:border-(--radar) focus:outline-none";
  const label = "block text-xs font-medium text-(--fg-muted) mb-1.5";
  return (
    <form onSubmit={enviar} className="space-y-4 max-w-md">
      {tipo === "datos" && (
        <div>
          <label htmlFor="motivo" className={label}>Qué querés pedir</label>
          <select id="motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} className={input}>
            {opciones.map((o) => <option key={o.v} value={o.v}>{o.t}</option>)}
          </select>
        </div>
      )}
      <div>
        <label htmlFor="email" className={label}>{tipo === "datos" ? "Tu mail" : "Mail de tu cuenta en Radar"}</label>
        <input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
      </div>
      <div>
        <label htmlFor="nombre" className={label}>Nombre y apellido o razón social</label>
        <input id="nombre" required maxLength={200} value={nombre} onChange={(e) => setNombre(e.target.value)} className={input} />
      </div>
      <div>
        <label htmlFor="cuit" className={label}>{tipo === "datos" ? "Tu CUIT" : "CUIT (opcional)"}</label>
        <input id="cuit" inputMode="numeric" required={tipo === "datos"} maxLength={13} value={cuit} onChange={(e) => setCuit(e.target.value)} className={input} placeholder="Solo números" />
      </div>
      <div>
        <label htmlFor="detalle" className={label}>Comentario (opcional)</label>
        <textarea id="detalle" rows={3} maxLength={2000} value={detalle} onChange={(e) => setDetalle(e.target.value)} className={input} />
      </div>
      {error && <p className="text-sm text-(--danger)" role="alert">{error}</p>}
      <button type="submit" disabled={enviando} className="rounded-md bg-(--radar) text-white font-medium text-sm px-5 py-3 hover:brightness-110 disabled:opacity-50">
        {enviando ? "Enviando…" : boton}
      </button>
    </form>
  );
}
