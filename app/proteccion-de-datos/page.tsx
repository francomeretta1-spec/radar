import type { Metadata } from "next";
import Link from "next/link";
import { PaginaLegal } from "@/components/legal/pagina-legal";
import { AVISO_LEY_25326, RESPONSABLE } from "@/lib/legal";

export const metadata: Metadata = { title: "Protección de datos personales · Radar" };

const enlace = "text-(--radar) hover:underline";

export default function ProteccionDeDatosPage() {
  return (
    <PaginaLegal titulo="Protección de datos personales" subtitulo="Cómo cumple Radar la Ley 25.326 con los datos de las personas y empresas que se consultan.">
      <p>
        Esta página es para quienes aparecen en Radar. Cómo tratamos los datos de quienes tienen cuenta está en la{" "}
        <Link href="/privacidad" className={enlace}>Política de privacidad</Link>.
      </p>

      <h2>Solo fuentes públicas</h2>
      <p>
        Radar no junta datos por su cuenta: reproduce lo que publican ARCA (padrón, constancia de inscripción, facturas apócrifas
        e información agregada de comercio exterior) y el Banco Central (Central de Deudores y cheques rechazados). Son fuentes de
        acceso público e irrestricto, por eso no hace falta el consentimiento del titular (artículo 5, inciso 2, apartado a).
      </p>

      <h2>Para qué se usan</h2>
      <p>
        Para que empresas evalúen la solvencia y el riesgo de clientes, proveedores y otras contrapartes comerciales. Es un
        servicio de información crediticia (artículo 26) y nuestros usuarios se comprometen a usarlo solo con ese fin.
      </p>

      <h2>Datos exactos y vigentes</h2>
      <ul className="list-disc pl-5 space-y-1">
        <li>Mostramos los datos como los publica la fuente y con la fecha de consulta, sin modificarlos.</li>
        <li>
          Respetamos los plazos del artículo 26: no mostramos información de solvencia de más de 5 años, ni de más de 2 años
          desde que la deuda o el cheque se pagó.
        </li>
        <li>
          En comercio exterior ARCA publica al importador solo por nombre. Cuando lo asociamos a un CUIT lo marcamos como
          &quot;confirmado&quot; o &quot;posible coincidencia&quot;, y aclaramos que es una estimación.
        </li>
        <li>En la búsqueda pública, sin cuenta, no mostramos datos de personas humanas.</li>
      </ul>

      <h2>Registro de consultas</h2>
      <p>
        Guardamos qué usuario consultó cada CUIT y cuándo, por al menos 6 meses, para poder decirle a cada titular quién lo
        consultó (artículo 26, inciso 3).
      </p>

      <h2>Tus derechos</h2>
      <p>
        Podés pedir ver tus datos y quién te consultó en <Link href="/derecho-de-acceso" className={enlace}>Derecho de acceso</Link>,
        y corregirlos o borrarlos en <Link href="/actualizacion-de-datos" className={enlace}>Actualización de datos</Link>.
      </p>

      <h2>Registro de la base</h2>
      <p>
        {RESPONSABLE.inscripcionAAIP
          ? `La base de datos de Radar está inscripta en el Registro Nacional de Bases de Datos de la Agencia de Acceso a la Información Pública con el número ${RESPONSABLE.inscripcionAAIP}.`
          : "La inscripción de la base de datos de Radar en el Registro Nacional de Bases de Datos de la Agencia de Acceso a la Información Pública está en trámite."}
      </p>

      <p className="pt-2 text-xs text-(--fg-faint)">{AVISO_LEY_25326}</p>
    </PaginaLegal>
  );
}
