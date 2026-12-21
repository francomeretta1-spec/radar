import { RESPONSABLE, AVISO_LEY_25326, identificacionResponsable } from "@/lib/legal";

// Bloques comunes de Derecho de acceso y Actualización de datos.
export function ComoAcreditar() {
  return (
    <>
      <p>
        <strong>Acreditar identidad.</strong> Para proteger tus datos, antes de responder te vamos a pedir por mail una copia de
        tu documento de identidad vigente, de los dos lados. Así evitamos que otra persona vea o cambie tu información
        haciéndose pasar por vos.
      </p>
      <p>
        <strong>Empresas.</strong> Si el pedido es sobre una persona jurídica, lo tiene que hacer quien la represente, con la
        documentación que lo acredite (poder, acta de designación o similar).
      </p>
      <p>
        <strong>Personas fallecidas.</strong> Pueden hacer el pedido sus herederos, acreditando el vínculo.
      </p>
    </>
  );
}

export function NotaFormulario() {
  return (
    <>
      <p className="pt-4 text-xs text-(--fg-faint)">
        Los datos que cargás en este formulario son necesarios para atender tu pedido y se usan solo para eso. Tienen que ser
        exactos y completos. Los guarda {identificacionResponsable()}, responsable de la base de datos
        {RESPONSABLE.email ? `; por cualquier duda escribinos a ${RESPONSABLE.email}` : ""}.
      </p>
      <p className="text-xs text-(--fg-faint)">{AVISO_LEY_25326}</p>
    </>
  );
}
