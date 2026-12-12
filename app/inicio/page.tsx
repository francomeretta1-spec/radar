import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { BuscadorPublico } from "@/components/inicio/buscador-publico";
import { RadarSweep } from "@/components/radar-sweep";
import { Landmark, FileCheck2, ShieldAlert, Ship, Check, TrendingUp, Sparkles } from "lucide-react";
import { resumenPublico } from "@/lib/publico/resumen";

export const revalidate = 21600;

export const metadata: Metadata = {
  title: "Radar · Conocé a tu cliente antes de operar",
  description: "Situación en BCRA, datos fiscales y apócrifos en ARCA, e importaciones y exportaciones, en un solo informe por CUIT.",
};

const FUNCIONES = [
  { icono: Landmark, titulo: "BCRA", texto: "Situación en cada banco, deuda de los últimos 24 meses, cheques rechazados y el Score Radar, que pondera la deuda por entidad." },
  { icono: FileCheck2, titulo: "ARCA", texto: "Estado del CUIT, impuestos inscriptos, actividad, domicilio fiscal y antigüedad de la empresa." },
  { icono: ShieldAlert, titulo: "Apócrifos", texto: "Alerta si la empresa figura como apócrifa o como CUIT limitada en la base de contribuyentes no confiables." },
  { icono: Ship, titulo: "Comercio exterior", texto: "Qué importa, de dónde y por cuánto, mes a mes desde 2017. Exportaciones por producto, país y aduana." },
];

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const mes = (p: number) => `${MESES[(p % 100) - 1]} ${Math.floor(p / 100)}`;
const miles = (v: number) => v.toLocaleString("es-AR");
function usd(v: number) {
  if (v >= 1e9) return `USD ${(v / 1e9).toLocaleString("es-AR", { maximumFractionDigits: 1 })} mil M`;
  if (v >= 1e6) return `USD ${(v / 1e6).toLocaleString("es-AR", { maximumFractionDigits: 1 })} M`;
  return `USD ${Math.round(v / 1e3).toLocaleString("es-AR")} mil`;
}
// Precios finales con IVA incluido.
const PLANES = [
  { nombre: "Prueba gratis", precio: "15 días", nota: "Sin tarjeta. Al terminar, elegís si seguís.", boton: "Empezar gratis", destacado: false,
    items: ["Informe completo por CUIT", "Comercio exterior con todas las pestañas", "Descarga en PDF y Excel"] },
  { nombre: "Informe suelto", precio: "$6.900", nota: "Un informe completo de un CUIT, sin suscripción.", boton: "Comprar informe", destacado: false,
    items: ["Situación en BCRA y Score Radar", "Datos fiscales de ARCA y apócrifos", "Descarga en PDF"] },
  { nombre: "Plan Básico", precio: "$29.900", por: "por mes", nota: "Para controlar clientes y proveedores.", boton: "Elegir Básico", destacado: false,
    items: ["Consultas de CUIT todos los meses", "BCRA, ARCA y apócrifos", "Descarga en PDF"] },
  { nombre: "Plan Pro", precio: "$59.900", por: "por mes", nota: "Todo Radar, con comercio exterior.", boton: "Elegir Pro", destacado: true,
    items: ["Todo lo del plan Básico", "Comercio exterior desde 2017", "Mis búsquedas, productos e importadores", "Descarga en Excel", "Informe con IA"] },
];

export default async function Inicio() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const r = await resumenPublico();

  return (
    <main className="flex-1 flex flex-col">
      <header className="border-b border-(--border) bg-(--surface) px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="font-display text-2xl font-semibold text-(--fg)">Radar</span>
          <span className="w-2 h-2 rounded-full bg-(--radar) animate-pulse" />
        </div>
        <nav className="flex items-center gap-3">
          {user ? (
            <Link href="/" className="rounded-lg bg-(--radar) px-4 py-2 text-sm font-medium text-white">Ir a Radar</Link>
          ) : (
            <>
              <Link href="/login" className="px-3 py-2 text-sm font-medium text-(--fg) hover:text-(--radar)">Iniciar sesión</Link>
              <Link href="/registro" className="rounded-lg bg-(--radar) px-4 py-2 text-sm font-medium text-white">Probar gratis</Link>
            </>
          )}
        </nav>
      </header>

      <section className="relative overflow-hidden px-6 pt-16 pb-12">
        <div className="pointer-events-none absolute -right-24 -top-16 opacity-25 hidden lg:block"><RadarSweep size={520} /></div>
        <div className="relative max-w-3xl mx-auto text-center">
          <p className="text-sm uppercase tracking-wider text-(--radar) font-semibold mb-3">BCRA · ARCA · Comercio exterior</p>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-(--fg) leading-tight">
            Conocé a tu cliente o proveedor <span className="text-(--radar)">antes de operar</span>
          </h1>
          <p className="mt-4 text-base text-(--fg-muted) max-w-2xl mx-auto">
            Ingresá un CUIT y en segundos ves su situación crediticia, fiscal y su actividad de comercio exterior, en un solo informe.
          </p>
          <div className="mt-8 text-left">
            <BuscadorPublico logueado={!!user} />
          </div>
          {r && (
            <div className="mt-8 flex flex-wrap justify-center gap-x-8 gap-y-3 text-sm text-(--fg-muted)">
              {r.empresas && r.empresas > 0 ? <span><strong className="text-(--fg) font-display text-lg">{miles(r.empresas)}</strong> empresas</span> : null}
              <span><strong className="text-(--fg) font-display text-lg">{miles(r.importadores)}</strong> importadores identificados</span>
              {r.primero && <span>Comercio exterior desde <strong className="text-(--fg)">{Math.floor(r.primero / 100)}</strong></span>}
              {r.ultimo && <span>Actualizado a <strong className="text-(--fg)">{mes(r.ultimo)}</strong></span>}
            </div>
          )}
        </div>
      </section>

      <section className="px-6 py-14 border-t border-(--border) bg-(--surface)">
        <div className="max-w-5xl mx-auto">
          <h2 className="font-display text-2xl font-semibold text-(--fg) text-center mb-10">Qué incluye el informe</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {FUNCIONES.map((f) => (
              <div key={f.titulo} className="rounded-xl border border-(--border) bg-(--bg) p-5">
                <f.icono size={26} className="text-(--radar) mb-3" />
                <p className="font-display text-lg font-semibold text-(--fg) mb-1">{f.titulo}</p>
                <p className="text-sm text-(--fg-muted)">{f.texto}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {r && r.ultimo && (r.ranking.length > 0 || r.nuevos.length > 0) && (
        <section className="px-6 py-14">
          <div className="max-w-5xl mx-auto">
            <h2 className="font-display text-2xl font-semibold text-(--fg) text-center">Novedades de comercio exterior</h2>
            <p className="mt-2 text-sm text-(--fg-muted) text-center">Importaciones de {mes(r.ultimo)}, según los datos de ARCA. Montos FOB.</p>
            <div className="mt-8 grid md:grid-cols-2 gap-6">
              {[
                { titulo: "Ranking de importadores", icono: TrendingUp, filas: r.ranking },
                { titulo: "Nuevos importadores del mes", icono: Sparkles, filas: r.nuevos },
              ].filter((b) => b.filas.length).map((b) => (
                <div key={b.titulo} className="rounded-xl border border-(--border) bg-(--surface) p-5">
                  <p className="flex items-center gap-2 font-medium text-(--fg) mb-3"><b.icono size={18} className="text-(--radar)" /> {b.titulo}</p>
                  <ol className="divide-y divide-(--border-soft)">
                    {b.filas.map((x, i) => (
                      <li key={x.nombre} className="flex items-center justify-between gap-3 py-2 text-sm">
                        <span className="flex items-center gap-3 min-w-0"><span className="w-5 text-right text-(--fg-faint)">{i + 1}</span><span className="truncate text-(--fg)">{x.nombre}</span></span>
                        <span className="text-(--fg-muted) whitespace-nowrap">{usd(x.fob)}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
            <p className="mt-4 text-center text-sm">
              <Link href={user ? "/comex" : "/registro"} className="text-(--radar) hover:underline">{user ? "Ver todo en Comercio exterior →" : "Creá tu cuenta para ver el detalle por producto, país y aduana →"}</Link>
            </p>
          </div>
        </section>
      )}

      <section className="px-6 py-14 border-t border-(--border) bg-(--surface)">
        <div className="max-w-6xl mx-auto">
          <h2 className="font-display text-2xl font-semibold text-(--fg) text-center mb-10">Precios</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {PLANES.map((p) => (
              <div key={p.nombre} className={`flex flex-col rounded-2xl bg-(--bg) p-6 ${p.destacado ? "border-2 border-(--radar) shadow-lg" : "border border-(--border)"}`}>
                <p className="text-sm uppercase tracking-wider text-(--radar) font-semibold">{p.nombre}</p>
                <p className="mt-2 font-display text-3xl font-semibold text-(--fg)">
                  {p.precio}{p.por && <span className="ml-1 text-sm font-normal text-(--fg-muted)">{p.por}</span>}
                </p>
                <p className="mt-1 text-sm text-(--fg-muted)">{p.nota}</p>
                <ul className="mt-5 mb-6 space-y-2 text-sm text-(--fg)">
                  {p.items.map((x) => (
                    <li key={x} className="flex gap-2"><Check size={16} className="shrink-0 text-(--ok) mt-0.5" /> {x}</li>
                  ))}
                </ul>
                <Link href={user ? "/" : "/registro"} className={`mt-auto block rounded-lg px-4 py-3 text-center text-sm font-medium ${p.destacado ? "bg-(--radar) text-white" : "border border-(--radar) text-(--radar) hover:bg-(--radar-glow)"}`}>{user ? "Ir a Radar" : p.boton}</Link>
              </div>
            ))}
          </div>
          <p className="mt-6 text-center text-xs text-(--fg-faint)">Precios finales en pesos, IVA incluido.</p>
        </div>
      </section>

      <footer className="px-6 py-6 text-center text-xs text-(--fg-faint) border-t border-(--border)">
        Radar · Datos de fuentes oficiales: BCRA y ARCA.
      </footer>
    </main>
  );
}
