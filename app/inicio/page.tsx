import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { BuscadorPublico } from "@/components/inicio/buscador-publico";
import { RadarSweep } from "@/components/radar-sweep";
import { Landmark, FileCheck2, ShieldAlert, Ship, Gauge, FileDown } from "lucide-react";

export const metadata: Metadata = {
  title: "Radar · Conocé a tu cliente antes de operar",
  description: "Situación en BCRA, datos fiscales y apócrifos en ARCA, e importaciones y exportaciones, en un solo informe por CUIT.",
};

const FUNCIONES = [
  { icono: Landmark, titulo: "Riesgo crediticio en BCRA", texto: "Situación en cada banco, deuda de los últimos 24 meses y cheques rechazados." },
  { icono: Gauge, titulo: "Score Radar", texto: "Una lectura propia del riesgo que pondera la deuda por entidad, no solo la peor calificación." },
  { icono: FileCheck2, titulo: "Datos fiscales en ARCA", texto: "Estado del CUIT, impuestos, actividad, domicilio y antigüedad de la empresa." },
  { icono: ShieldAlert, titulo: "Apócrifos y CUIT limitadas", texto: "Alerta si la empresa figura como apócrifa o en la base de contribuyentes no confiables." },
  { icono: Ship, titulo: "Comercio exterior", texto: "Importaciones por empresa y exportaciones por producto desde 2017, al estilo de las plataformas de comex." },
  { icono: FileDown, titulo: "Informe en PDF y Excel", texto: "Descargá el informe del CUIT o las tablas de comercio exterior para compartir." },
];

export default async function Inicio() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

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
        </div>
      </section>

      <section className="px-6 py-14 border-t border-(--border) bg-(--surface)">
        <div className="max-w-5xl mx-auto">
          <h2 className="font-display text-2xl font-semibold text-(--fg) text-center mb-10">Qué trae el informe completo</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {FUNCIONES.map((f) => (
              <div key={f.titulo} className="rounded-xl border border-(--border) bg-(--bg) p-5">
                <f.icono size={22} className="text-(--radar) mb-3" />
                <p className="font-medium text-(--fg) mb-1">{f.titulo}</p>
                <p className="text-sm text-(--fg-muted)">{f.texto}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="px-6 py-14 text-center">
        <h2 className="font-display text-2xl font-semibold text-(--fg)">Probalo 15 días gratis</h2>
        <p className="mt-2 text-sm text-(--fg-muted)">Creá tu cuenta con tu email y empezá a consultar. Sin tarjeta.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href={user ? "/" : "/registro"} className="rounded-lg bg-(--radar) px-6 py-3 text-sm font-medium text-white">{user ? "Ir a Radar" : "Crear cuenta gratis"}</Link>
          {!user && <Link href="/login" className="rounded-lg border border-(--border) px-6 py-3 text-sm text-(--fg-muted) hover:text-(--fg)">Ya tengo cuenta</Link>}
        </div>
      </section>

      <footer className="px-6 py-6 text-center text-xs text-(--fg-faint) border-t border-(--border)">
        Radar · Datos de fuentes oficiales: BCRA (Central de Deudores) y ARCA.
      </footer>
    </main>
  );
}
