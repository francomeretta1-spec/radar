"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { precargarComex } from "@/components/comex/comex-cuit";
import { MOSTRAR_IA } from "@/lib/planes";
import { CUIT_EJEMPLO, COMEX_EJEMPLO, DATOS_EJEMPLO, IA_EJEMPLO } from "@/lib/ejemplo";

precargarComex(CUIT_EJEMPLO, COMEX_EJEMPLO);

// El PDF (react-pdf) solo funciona en el navegador.
const ResultPanel = dynamic(() => import("@/components/result-panel").then((m) => m.ResultPanel), {
  ssr: false,
  loading: () => <p className="text-sm text-(--fg-muted)">Cargando informe…</p>,
});

export default function InformeEjemplo() {
  return (
    <main className="flex-1 flex flex-col">
      <header className="border-b border-(--border) bg-(--surface) px-6 py-4 flex items-center justify-between">
        <Link href="/inicio" className="flex items-center gap-2">
          <span className="font-display text-2xl font-semibold text-(--fg)">Radar</span>
          <span className="w-2 h-2 rounded-full bg-(--radar) animate-pulse" />
        </Link>
        <nav className="flex items-center gap-3">
          <Link href="/login" className="px-3 py-2 text-sm font-medium text-(--fg) hover:text-(--radar)">Iniciar sesión</Link>
          <Link href="/registro" className="rounded-lg bg-(--radar) px-4 py-2 text-sm font-medium text-white">Probar gratis</Link>
        </nav>
      </header>
      <div className="bg-(--radar-glow) border-b border-(--radar) px-6 py-3 text-center text-sm text-(--fg)">
        <strong>Informe de ejemplo.</strong> La empresa y todos los datos son ficticios, para que veas cómo es un informe de Radar.{" "}
        <Link href="/registro" className="font-medium text-(--radar) hover:underline">Probalo gratis con un CUIT real →</Link>
      </div>
      <div className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <ResultPanel data={DATOS_EJEMPLO} ejemplo={{ ia: MOSTRAR_IA ? IA_EJEMPLO : null }} />
      </div>
      <footer className="mt-auto px-6 py-6 text-center text-xs text-(--fg-faint) border-t border-(--border)">
        Radar · Datos de fuentes oficiales: BCRA y ARCA.
      </footer>
    </main>
  );
}
