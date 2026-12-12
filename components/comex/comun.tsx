"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/card";

export type Mes = { periodo: string; fob: number };
export type Monto = { nombre: string; fob: number };

export const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

export function periodoLabel(p: string | number) {
  const s = String(p);
  return `${MESES[Number(s.slice(4, 6)) - 1]} '${s.slice(2, 4)}`;
}

export function usd(v: number) {
  if (v >= 1e9) return `USD ${(v / 1e9).toLocaleString("es-AR", { maximumFractionDigits: 2 })} mil M`;
  if (v >= 1e6) return `USD ${(v / 1e6).toLocaleString("es-AR", { maximumFractionDigits: 1 })} M`;
  if (v >= 1e3) return `USD ${(v / 1e3).toLocaleString("es-AR", { maximumFractionDigits: 0 })} mil`;
  return `USD ${v.toLocaleString("es-AR", { maximumFractionDigits: 0 })}`;
}

export function numero(v: number, dec = 0) {
  return v.toLocaleString("es-AR", { maximumFractionDigits: dec });
}

// ARCA publica la Ñ como #.
export function nombreLegible(n: string) {
  return n.replace(/#/g, "Ñ");
}

export function cuitLegible(c: string) {
  return `${c.slice(0, 2)}-${c.slice(2, 10)}-${c.slice(10)}`;
}

export function Kpis({ items }: { items: { label: string; valor: string }[] }) {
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

export function GraficoMensual({ data }: { data: Mes[] }) {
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

export function Ranking({ titulo, items, total }: { titulo: string; items: Monto[]; total: number }) {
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


// La descripción de la nomenclatura viene completa ("Partida › Subpartida › Ítem"): se muestran los dos últimos niveles.
export function DescNcm({ texto, className = "" }: { texto: string | null; className?: string }) {
  if (!texto) return null;
  const [partida, ...resto] = texto.split(" › ");
  return (
    <p className={className} title={texto}>
      <span className="font-medium text-(--fg)">{partida.replace(/\.$/, "")}</span>
      {resto.length > 0 && <> › {resto.join(" › ")}</>}
    </p>
  );
}
