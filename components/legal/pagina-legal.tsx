import Link from "next/link";

// Marco de las páginas públicas de términos, privacidad y solicitudes.
export function PaginaLegal({ titulo, subtitulo, children }: { titulo: string; subtitulo?: string; children: React.ReactNode }) {
  return (
    <main className="flex-1 px-6 py-12">
      <div className="max-w-3xl mx-auto">
        <Link href="/inicio" className="inline-flex items-center gap-2 mb-8">
          <span className="font-display text-2xl font-semibold text-(--fg)">Radar</span>
          <span className="w-2 h-2 rounded-full bg-(--radar)" />
        </Link>
        <h1 className="font-display text-3xl font-semibold text-(--fg)">{titulo}</h1>
        {subtitulo && <p className="mt-2 text-sm text-(--fg-muted)">{subtitulo}</p>}
        <div className="mt-8 space-y-4 text-sm leading-relaxed text-(--fg-muted) [&_h2]:mt-8 [&_h2]:font-semibold [&_h2]:text-(--fg) [&_h2]:text-base [&_strong]:text-(--fg)">
          {children}
        </div>
      </div>
    </main>
  );
}
