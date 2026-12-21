import type { Metadata } from "next";
import { PaginaLegal } from "@/components/legal/pagina-legal";
import { FormSolicitud } from "@/components/legal/form-solicitud";
import { ComoAcreditar, NotaFormulario } from "@/components/legal/como-pedirlo";
import { RESPONSABLE } from "@/lib/legal";

export const metadata: Metadata = { title: "Actualización de datos · Radar" };

export default function ActualizacionDeDatosPage() {
  return (
    <PaginaLegal titulo="Actualización de datos" subtitulo="Pedido de corrección, actualización o supresión de tus datos personales en Radar (Ley 25.326, artículo 16).">
      <p>
        Si ves en Radar un dato tuyo que está mal, desactualizado o incompleto, o que no debería mostrarse, podés pedir que lo
        corrijamos o lo borremos. No tiene costo.
      </p>

      <h2>Cómo pedirlo</h2>
      <p>
        Completá el formulario de abajo{RESPONSABLE.email ? ` o escribinos a ${RESPONSABLE.email}` : ""}. Contanos qué dato es,
        qué dice y qué debería decir. Si tenés un comprobante (por ejemplo, la constancia de pago de una deuda), te lo vamos a
        pedir por mail.
      </p>
      <ComoAcreditar />

      <h2>Plazo y qué pasa mientras tanto</h2>
      <p>
        Lo resolvemos dentro de los <strong>5 días hábiles</strong>. Mientras lo revisamos, el dato se muestra como &quot;en
        revisión&quot; o deja de mostrarse.
      </p>
      <p>
        Radar reproduce lo que publican ARCA y el Banco Central. Si el error viene de esa fuente, te indicamos cuál es para que
        también lo corrijas ahí; si no, la próxima vez que la consultemos el dato volvería a aparecer.
      </p>

      <h2>Formulario</h2>
      <FormSolicitud tipo="datos" motivos={["rectificacion", "supresion"]} boton="Enviar pedido de actualización" />
      <NotaFormulario />
    </PaginaLegal>
  );
}
