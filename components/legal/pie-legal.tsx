import Link from "next/link";
import { RESPONSABLE, LEGALES, RECLAMOS_CONSUMIDOR, identificacionResponsable } from "@/lib/legal";

// Pie de todas las páginas. Arriba: Radar y contacto, y la sección "Legales" con todas las
// políticas. Al medio: botón de arrepentimiento y reclamos de defensa del consumidor
// (visibles sin iniciar sesión, Disposición 954/2025). Abajo: derechos y accesos rápidos.
export function PieLegal() {
  const r = RESPONSABLE;
  const enlace = "hover:text-(--radar) hover:underline";
  return (
    <footer className="border-t border-(--border) bg-(--surface) px-6 pt-8 pb-5 text-sm text-(--fg-muted)">
      <div className="max-w-6xl mx-auto">
        <div className="grid gap-8 md:grid-cols-[1fr_2fr]">
          <div>
            <p className="font-display text-lg font-semibold text-(--fg)">Radar</p>
            <p className="mt-1 text-xs text-(--fg-faint)">Informes de BCRA y ARCA por CUIT, con datos de fuentes oficiales.</p>
            {r.email && (
              <p className="mt-3 text-xs">
                Atención al cliente: <a href={`mailto:${r.email}`} className={enlace}>{r.email}</a>
                <br />
                {r.horario.charAt(0).toUpperCase() + r.horario.slice(1)}
              </p>
            )}
            {r.domicilio && <p className="mt-2 text-xs">{r.domicilio}</p>}
          </div>
          <nav aria-label="Legales">
            <p className="text-xs font-semibold uppercase tracking-wider text-(--fg)">Legales</p>
            <ul className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-2 text-xs">
              {LEGALES.map((l) => (
                <li key={l.href}><Link href={l.href} className={enlace}>{l.label}</Link></li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="mt-6 flex flex-wrap justify-center md:justify-end gap-x-6 gap-y-2 text-xs font-semibold">
          <Link href="/arrepentimiento" className="text-(--radar) hover:underline">Botón de arrepentimiento</Link>
          <Link href="/baja" className="text-(--radar) hover:underline">Botón de baja</Link>
          <a href={RECLAMOS_CONSUMIDOR} target="_blank" rel="noreferrer" className="text-(--radar) hover:underline">Reclamos Defensa del Consumidor</a>
        </div>

        <div className="mt-4 pt-4 border-t border-(--border) flex flex-col sm:flex-row sm:justify-between gap-2 text-xs text-(--fg-faint)">
          <p>© {new Date().getFullYear()} {identificacionResponsable()}. Todos los derechos reservados.</p>
          <p className="flex flex-wrap gap-x-2">
            <Link href="/terminos" className={enlace}>Términos y condiciones</Link><span>|</span>
            <Link href="/privacidad" className={enlace}>Política de privacidad</Link>
            {r.email && <><span>|</span><a href={`mailto:${r.email}`} className={enlace}>Contacto</a></>}
          </p>
        </div>
      </div>
    </footer>
  );
}
