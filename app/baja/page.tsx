import type { Metadata } from "next";
import { PaginaLegal } from "@/components/legal/pagina-legal";
import { FormSolicitud } from "@/components/legal/form-solicitud";

export const metadata: Metadata = { title: "Baja del servicio · Radar" };

export default function BajaPage() {
  return (
    <PaginaLegal titulo="Baja del servicio" subtitulo="No hace falta iniciar sesión.">
      <p>
        Podés dar de baja tu plan cuando quieras. La baja frena la próxima renovación y no se te vuelve a cobrar; podés seguir
        usando Radar hasta el final del período que ya pagaste.
      </p>
      <p>Completá el formulario y te damos un código de solicitud en el momento.</p>
      <FormSolicitud tipo="baja" boton="Dar de baja mi plan" />
    </PaginaLegal>
  );
}
