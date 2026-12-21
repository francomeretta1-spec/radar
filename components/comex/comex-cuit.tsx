"use client";

import { useEffect, useState } from "react";
import { Ship, ArrowRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { usd, numero, periodoLabel, DescNcm, type Mes, type Monto } from "@/components/comex/comun";

// Comercio exterior de un CUIT dentro del informe de "Consultar CUIT":
// una etiqueta "Importador" arriba y un resumen de sus importaciones.
export type ComexCuit =
  | { importador: false }
  | {
      importador: true;
      coincidencia: "confirmado" | "posible";
      nombres: { id: number; nombre: string }[];
      historia: { desde: number | null; hasta: number | null; fob: number; despachos: number };
      ultimo: { fob: number; registros: number; meses: number };
      rango: { desde: number; hasta: number };
      porMes: Mes[];
      productos: { ncm: string; descripcion: string | null; fob: number }[];
      paises: Monto[];
    };

// Una sola consulta por CUIT aunque la usen la etiqueta y la tarjeta.
const cache = new Map<string, Promise<ComexCuit | null>>();
// Para el informe de ejemplo: datos fijos en lugar de consultar la base.
export function precargarComex(cuit: string, d: ComexCuit) {
  cache.set(cuit, Promise.resolve(d));
}
function pedir(cuit: string) {
  if (!cache.has(cuit)) {
    cache.set(cuit, fetch(`/api/comex/cuit/${cuit}`).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  }
  return cache.get(cuit)!;
}

function useComexCuit(cuit: string) {
  const [data, setData] = useState<ComexCuit | null | undefined>(undefined);
  useEffect(() => {
    let vivo = true;
    pedir(cuit).then((d) => vivo && setData(d));
    return () => { vivo = false; };
  }, [cuit]);
  return data;
}

export function ComexEtiqueta({ cuit }: { cuit: string }) {
  const d = useComexCuit(cuit);
  if (!d?.importador) return null;
  return (
    <a href="#comercio-exterior" className="inline-flex items-center gap-1.5 rounded-full border border-(--radar-dim) bg-(--radar-glow) px-3 py-1 text-xs font-medium text-(--radar) hover:bg-(--radar) hover:text-white transition-colors">
      <Ship size={13} /> {d.coincidencia === "posible" ? "Posible importador" : "Importador"}
      {d.ultimo.fob > 0 ? ` · ${usd(d.ultimo.fob)} en 12 meses` : ""}
    </a>
  );
}

export function ComexTarjeta({ cuit }: { cuit: string }) {
  const d = useComexCuit(cuit);
  if (d === undefined || d === null) return null; // cargando, o la base no está disponible
  if (!d.importador) {
    return (
      <Card eyebrow="ARCA · Comercio exterior" className="!p-4">
        <p className="text-sm text-(--fg-muted)">No registra importaciones en los datos de ARCA.</p>
      </Card>
    );
  }
  const maxProd = d.productos[0]?.fob ?? 0;
  const totalPaises = d.paises.reduce((s, x) => s + x.fob, 0);
  // Los 12 meses siempre, con cero en los que no importó.
  const fobMes = new Map(d.porMes.map((m) => [Number(m.periodo), m.fob]));
  const meses: Mes[] = [];
  for (let p = d.rango.desde; p <= d.rango.hasta && meses.length < 24; p = p % 100 === 12 ? p + 89 : p + 1) meses.push({ periodo: String(p), fob: fobMes.get(p) ?? 0 });
  const max = Math.max(1, ...meses.map((m) => m.fob));
  return (
    <div id="comercio-exterior" className="scroll-mt-6">
      <Card eyebrow="ARCA · Comercio exterior" title="Importaciones">
        <div className="space-y-5">
          <p className="text-xs text-(--fg-faint)">
            {d.coincidencia === "posible"
              ? <><strong className="text-(--fg-muted)">Posible coincidencia.</strong> El nombre que publica ARCA coincide con este CUIT y con otros parecidos. </>
              : <>CUIT confirmado por Radar. </>}
            ARCA publica el importador por nombre; el CUIT es una estimación de Radar.
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              ["Importado, últimos 12 meses", usd(d.ultimo.fob)],
              ["Registros, últimos 12 meses", numero(d.ultimo.registros)],
              ["Meses con importaciones", `${d.ultimo.meses} de 12`],
              ["Total desde " + (d.historia.desde ? periodoLabel(d.historia.desde) : "2018"), usd(d.historia.fob)],
            ].map(([label, valor]) => (
              <div key={label} className="rounded-lg border border-(--border) bg-(--surface) p-3">
                <p className="text-[11px] uppercase tracking-wider text-(--fg-faint) mb-1">{label}</p>
                <p className="font-display text-base font-semibold text-(--fg)">{valor}</p>
              </div>
            ))}
          </div>

          {meses.length > 0 && (
            <div>
              <p className="text-xs text-(--fg-faint) mb-2">FOB importado por mes (últimos 12 meses)</p>
              <div className="flex items-end gap-1 h-16">
                {meses.map((m) => (
                  <div key={m.periodo} className={`flex-1 rounded-t ${m.fob > 0 ? "bg-(--radar)" : "bg-(--surface-raised)"}`} style={{ height: `${m.fob > 0 ? Math.max(6, (m.fob / max) * 100) : 4}%` }} title={`${periodoLabel(m.periodo)}: ${usd(m.fob)}`} />
                ))}
              </div>
              <div className="flex justify-between text-[10px] text-(--fg-faint) mt-1">
                <span>{periodoLabel(meses[0].periodo)}</span>
                <span>{periodoLabel(meses[meses.length - 1].periodo)}</span>
              </div>
            </div>
          )}

          {(d.productos.length > 0 || d.paises.length > 0) && (
            <div className="grid sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-6">
              <div>
                <p className="text-xs uppercase tracking-wider text-(--fg-faint) mb-2">Principales productos (12 meses)</p>
                <ul className="space-y-2.5">
                  {d.productos.map((x) => (
                    <li key={x.ncm} className="text-sm">
                      <div className="flex justify-between gap-3">
                        <span className="font-mono text-xs text-(--radar)">{x.ncm}</span>
                        <span className="text-(--fg-muted) whitespace-nowrap">{usd(x.fob)}</span>
                      </div>
                      <DescNcm texto={x.descripcion} className="text-xs text-(--fg-muted) line-clamp-2" />
                      <div className="h-1 rounded-full bg-(--surface-raised) mt-1">
                        <div className="h-1 rounded-full bg-(--radar)" style={{ width: `${maxProd > 0 ? Math.max(2, (x.fob / maxProd) * 100) : 0}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wider text-(--fg-faint) mb-2">Países de origen (12 meses)</p>
                <ul className="space-y-2">
                  {d.paises.map((x) => (
                    <li key={x.nombre} className="text-sm flex justify-between gap-3">
                      <span className="text-(--fg)">{x.nombre}</span>
                      <span className="text-(--fg-muted)">{totalPaises > 0 ? `${numero((x.fob / totalPaises) * 100)}%` : ""}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          <a href={`/comex?importador=${d.nombres.map((x) => x.id).join(",")}&nombre=${encodeURIComponent(d.nombres.map((x) => x.nombre).join("|"))}`} className="inline-flex items-center gap-1.5 text-sm text-(--radar) hover:underline">
            Ver todo en Comercio exterior <ArrowRight size={14} />
          </a>
        </div>
      </Card>
    </div>
  );
}
