import Link from "next/link";
import { RESPONSABLE, AVISO_LEY_25326 } from "@/lib/legal";

// Pie de todas las páginas: términos, privacidad, botones de arrepentimiento y de baja
// (visibles sin iniciar sesión, Disposición 954/2025), datos del responsable y aviso de la Ley 25.326.
export function PieLegal() {
  const enlace = "hover:text-(--radar) hover:underline";
  return (
    <footer className="px-6 py-6 border-t border-(--border) bg-(--surface) text-xs text-(--fg-faint)">
      <div className="max-w-5xl mx-auto space-y-3 text-center">
        <nav className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-(--fg-muted)">
          <Link href="/terminos" className={enlace}>Términos y condiciones</Link>
          <Link href="/privacidad" className={enlace}>Política de privacidad</Link>
          <Link href="/mis-datos" className={enlace}>Mis datos personales</Link>
          <Link href="/arrepentimiento" className="font-semibold text-(--fg) hover:text-(--radar) hover:underline">Botón de arrepentimiento</Link>
          <Link href="/baja" className="font-semibold text-(--fg) hover:text-(--radar) hover:underline">Baja del servicio</Link>
        </nav>
        <p>
          Radar · Datos de fuentes oficiales: BCRA y ARCA. Responsable: {RESPONSABLE.titular}, CUIT {RESPONSABLE.cuit},{" "}
          {RESPONSABLE.domicilio}. Contacto: {RESPONSABLE.email} ({RESPONSABLE.horario}).
        </p>
        <p className="max-w-3xl mx-auto leading-relaxed">{AVISO_LEY_25326}</p>
      </div>
    </footer>
  );
}
