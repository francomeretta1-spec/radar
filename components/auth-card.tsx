import Link from "next/link";
import { RadarSweep } from "@/components/radar-sweep";

// Marco común de "Iniciar sesión" y "Crear cuenta": tarjeta centrada sobre fondo de la marca,
// con el logo arriba y un pie para el enlace a la otra pantalla.
export function AuthCard({ titulo, subtitulo, children, pie }: {
  titulo: string; subtitulo?: string; children: React.ReactNode; pie?: React.ReactNode;
}) {
  return (
    <main className="flex-1 relative flex items-center justify-center px-4 py-12 overflow-hidden bg-gradient-to-br from-[#0b2a6b] via-[#1d4ed8] to-[#0b2a6b]">
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-20">
        <RadarSweep size={900} />
      </div>
      <div className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl overflow-hidden">
        <div className="px-8 pt-8 pb-6">
          <Link href="/inicio" className="flex items-center justify-center gap-2 mb-6">
            <span className="font-display text-3xl font-semibold text-slate-900">Radar</span>
            <span className="w-2.5 h-2.5 rounded-full bg-(--radar) animate-pulse" />
          </Link>
          <h1 className="font-display text-2xl font-semibold text-slate-900 text-center">{titulo}</h1>
          {subtitulo && <p className="mt-2 text-sm text-slate-500 text-center">{subtitulo}</p>}
          <div className="mt-7">{children}</div>
        </div>
        {pie && <div className="border-t border-slate-200 bg-slate-50 px-8 py-4 text-center text-sm text-slate-600">{pie}</div>}
      </div>
    </main>
  );
}

export const authInput = "w-full rounded-md bg-white border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-(--radar) focus:outline-none transition-colors";
export const authLabel = "block text-sm font-medium text-slate-700 mb-1.5";
export const authBoton = "w-full rounded-md bg-(--radar) text-white font-medium text-sm py-3 hover:brightness-110 active:brightness-95 transition disabled:opacity-50";
