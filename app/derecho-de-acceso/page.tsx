import type { Metadata } from "next";
import { PaginaLegal } from "@/components/legal/pagina-legal";
import { FormSolicitud } from "@/components/legal/form-solicitud";
import { ComoAcreditar, NotaFormulario } from "@/components/legal/como-pedirlo";
import { RESPONSABLE } from "@/lib/legal";

export const metadata: Metadata = { title: "Derecho de acceso · Radar" };

export default function DerechoDeAccesoPage() {
  return (
    <PaginaLegal titulo="Derecho de acceso" subtitulo="Pedido de información sobre tus datos personales en Radar (Ley 25.326, artículos 14 y 26).">
      <p>Cualquier persona, tenga cuenta en Radar o no, puede pedir gratis:</p>
      <ul className="list-disc pl-5 space-y-1">
        <li><strong>Sus datos:</strong> qué información sobre ella o su CUIT muestra Radar y de qué fuente sale.</li>
        <li><strong>Quién la consultó:</strong> qué usuarios de Radar consultaron su CUIT en los últimos 6 meses.</li>
      </ul>

      <h2>Cómo pedirlo</h2>
      <p>
        Completá el formulario de abajo{RESPONSABLE.email ? ` o escribinos a ${RESPONSABLE.email}` : ""}. Te damos un código de
        solicitud en el momento y te mandamos la respuesta al mail que indiques.
      </p>
      <ComoAcreditar />

      <h2>Plazo</h2>
      <p>
        Respondemos dentro de los <strong>10 días corridos</strong> desde que acreditás tu identidad. El acceso es gratuito cada 6
        meses, o antes si acreditás un interés legítimo. Si no respondemos en plazo o la respuesta no te alcanza, podés iniciar la
        acción de hábeas data (artículo 43 de la Constitución Nacional).
      </p>
      <p>
        Si además querés corregir o borrar algo, usá <a href="/actualizacion-de-datos" className="text-(--radar) hover:underline">Actualización de datos</a>.
      </p>

      <h2>Formulario</h2>
      <FormSolicitud tipo="datos" motivos={["acceso", "consultas"]} boton="Enviar pedido de acceso" />
      <NotaFormulario />
    </PaginaLegal>
  );
}
