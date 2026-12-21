import type { Metadata } from "next";
import { PaginaLegal } from "@/components/legal/pagina-legal";
import { FormSolicitud } from "@/components/legal/form-solicitud";
import { AVISO_LEY_25326, RESPONSABLE, identificacionResponsable } from "@/lib/legal";

export const metadata: Metadata = { title: "Mis datos personales · Radar" };

export default function MisDatosPage() {
  const r = RESPONSABLE;
  return (
    <PaginaLegal titulo="Mis datos personales" subtitulo="Acceso, consultas recibidas, corrección y supresión (Ley 25.326). Para cualquier persona, tenga cuenta en Radar o no.">
      <h2>Qué podés pedir</h2>
      <ul className="list-disc pl-5 space-y-1">
        <li><strong>Ver tus datos:</strong> qué información sobre vos o tu CUIT muestra Radar (artículo 14).</li>
        <li><strong>Quién te consultó:</strong> qué usuarios consultaron tu CUIT en los últimos 6 meses (artículo 26, inciso 3).</li>
        <li><strong>Corregir o actualizar</strong> un dato inexacto o incompleto (artículo 16).</li>
        <li><strong>Borrar</strong> un dato cuando corresponda (artículo 16).</li>
      </ul>

      <h2>Cómo pedirlo</h2>
      <p>
        Completá el formulario de abajo{r.email ? ` o escribinos a ${r.email}` : ""}. Te damos un código de solicitud en el
        momento y te respondemos al mail que nos indiques.
      </p>
      <p>
        <strong>Acreditar identidad.</strong> Para proteger tus datos, antes de responder te vamos a pedir por mail una copia de
        tu documento de identidad vigente, de los dos lados. Así evitamos que otra persona acceda a tu información o la modifique
        haciéndose pasar por vos.
      </p>
      <p>
        <strong>Empresas.</strong> Si el pedido es sobre una persona jurídica, lo tiene que hacer alguien que la represente: te
        vamos a pedir además la documentación que lo acredite (poder, acta de designación o similar).
      </p>
      <p>
        <strong>Personas fallecidas.</strong> Pueden hacer el pedido sus herederos, acreditando el vínculo (artículo 14, inciso 4).
      </p>

      <h2>Plazos</h2>
      <ul className="list-disc pl-5 space-y-1">
        <li>Acceso y consultas recibidas: dentro de los <strong>10 días corridos</strong>.</li>
        <li>Corrección, actualización o supresión: dentro de los <strong>5 días hábiles</strong>. Mientras lo revisamos, el dato se marca como &quot;en revisión&quot; o deja de mostrarse.</li>
      </ul>
      <p>
        El acceso es gratuito cada 6 meses, o antes si acreditás un interés legítimo. Si no respondemos en plazo o la respuesta no
        te alcanza, podés iniciar la acción de hábeas data (artículo 43 de la Constitución Nacional y Ley 25.326). Si el error
        viene de la fuente oficial (ARCA o BCRA), te indicamos cuál es para que también lo corrijas ahí.
      </p>

      <h2>Formulario</h2>
      <FormSolicitud tipo="datos" boton="Enviar solicitud" />

      <p className="pt-4 text-xs text-(--fg-faint)">
        Los datos que cargás en este formulario son necesarios para atender tu pedido y se usan solo para eso. Tienen que ser
        exactos y completos. Los guarda {identificacionResponsable()}, responsable de la base de datos.
      </p>
      <p className="text-xs text-(--fg-faint)">{AVISO_LEY_25326}</p>
    </PaginaLegal>
  );
}
