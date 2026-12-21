import Link from "next/link";
import { RESPONSABLE, identificacionResponsable } from "@/lib/legal";

// Pie de todas las páginas: términos, privacidad, botones de arrepentimiento y de baja
// (visibles sin iniciar sesión, Disposición 954/2025), datos del responsable y aviso de la
// enlace a los derechos de la Ley 25.326. La leyenda completa de la Disp. 10/2008 está en
// privacidad, términos, "Mis datos" y el formulario de registro.
export function PieLegal() {
  const enlace = "hover:text-(--radar) hover:underline";
  return (
    <footer className="px-6 py-4 border-t border-(--border) bg-(--surface) text-xs text-(--fg-faint)">
      <div className="max-w-5xl mx-auto flex flex-col items-center gap-2 text-center">
        <nav className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-(--fg-muted)">
          <Link href="/terminos" className={enlace}>Términos</Link>
          <Link href="/privacidad" className={enlace}>Privacidad</Link>
          <Link href="/mis-datos" className={enlace}>Tus datos personales (Ley 25.326)</Link>
          <Link href="/arrepentimiento" className={`font-semibold text-(--fg) ${enlace}`}>Botón de arrepentimiento</Link>
          <Link href="/baja" className={`font-semibold text-(--fg) ${enlace}`}>Baja del servicio</Link>
        </nav>
        <p>
          Radar · Datos de BCRA y ARCA · Responsable: {identificacionResponsable()}
          {RESPONSABLE.email && ` · Atención: ${RESPONSABLE.horario}`}
        </p>
      </div>
    </footer>
  );
}
