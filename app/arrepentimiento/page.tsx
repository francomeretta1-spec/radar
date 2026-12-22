import type { Metadata } from "next";
import { PaginaLegal } from "@/components/legal/pagina-legal";
import { FormSolicitud } from "@/components/legal/form-solicitud";

export const metadata: Metadata = { title: "Botón de arrepentimiento · Radar" };

export default function ArrepentimientoPage() {
  return (
    <PaginaLegal titulo="Botón de arrepentimiento" subtitulo="No hace falta iniciar sesión.">
      <p>
        Si contrataste un plan, tenés <strong>10 días corridos</strong> desde la contratación para arrepentirte, sin costo y
        sin dar explicaciones (artículo 34 de la Ley 24.240). Te devolvemos lo pagado por el mismo medio de pago.
      </p>
      <p>Completá el formulario y te damos un código de solicitud en el momento.</p>
      <FormSolicitud tipo="arrepentimiento" boton="Me arrepiento de la contratación" />
    </PaginaLegal>
  );
}
