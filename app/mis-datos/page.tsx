import type { Metadata } from "next";
import { PaginaLegal } from "@/components/legal/pagina-legal";
import { FormSolicitud } from "@/components/legal/form-solicitud";
import { AVISO_LEY_25326 } from "@/lib/legal";

export const metadata: Metadata = { title: "Mis datos personales · Radar" };

export default function MisDatosPage() {
  return (
    <PaginaLegal titulo="Mis datos personales" subtitulo="Para cualquier persona, tenga cuenta en Radar o no.">
      <p>
        Si tus datos aparecen en Radar podés pedir verlos, saber quién consultó tu CUIT en los últimos 6 meses, corregirlos o
        borrarlos (Ley 25.326). Respondemos los pedidos de acceso en 10 días corridos y los de corrección o supresión en 5 días
        hábiles. Para confirmar que sos el titular te podemos pedir que acredites tu identidad.
      </p>
      <FormSolicitud tipo="datos" boton="Enviar solicitud" />
      <p className="pt-4 text-xs text-(--fg-faint)">{AVISO_LEY_25326}</p>
    </PaginaLegal>
  );
}
