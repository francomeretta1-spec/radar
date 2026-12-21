import type { Metadata } from "next";
import Link from "next/link";
import { PaginaLegal } from "@/components/legal/pagina-legal";
import { RESPONSABLE, FECHA_TERMINOS, AVISO_LEY_25326, identificacionResponsable } from "@/lib/legal";

export const metadata: Metadata = { title: "Política de privacidad · Radar" };

export default function PrivacidadPage() {
  const r = RESPONSABLE;
  return (
    <PaginaLegal titulo="Política de privacidad" subtitulo={`Última actualización: ${FECHA_TERMINOS}`}>
      <p>
        Esta política cubre a dos grupos: los usuarios que se registran en Radar y las personas cuyos datos aparecen en los informes.
      </p>

      <h2>1. Responsable</h2>
      <p>
        El responsable de las bases de datos de Radar es {identificacionResponsable()}.{" "}
        {r.inscripcionAAIP
          ? `Las bases están inscriptas en el Registro Nacional de Bases de Datos de la Agencia de Acceso a la Información Pública con el número ${r.inscripcionAAIP}.`
          : "La inscripción de las bases en el Registro Nacional de Bases de Datos de la Agencia de Acceso a la Información Pública está en trámite."}
      </p>

      <h2>2. Datos de usuarios</h2>
      <p>
        Cuando creás una cuenta guardamos tu mail, contraseña cifrada, plan contratado, historial de pagos, la fecha y versión
        de los términos que aceptaste y el registro de las consultas que hacés (qué CUIT y cuándo). Los usamos para prestarte
        el servicio, cobrar, darte soporte, controlar los cupos de tu plan y cumplir obligaciones legales. Los pagos los procesa
        Mercado Pago: Radar no ve ni guarda datos de tu tarjeta.
      </p>

      <h2>3. Datos de las personas consultadas</h2>
      <p>
        Radar muestra información sobre contribuyentes obtenida de fuentes de acceso público: el padrón y la base de facturas
        apócrifas de ARCA, la información de comercio exterior que publica ARCA y la Central de Deudores del Banco Central.
        Según el artículo 5 de la Ley 25.326 no se requiere el consentimiento del titular para estos datos. La información
        crediticia se muestra dentro de los plazos del artículo 26: hasta 5 años, o 2 años desde la cancelación de la deuda.
      </p>

      <h2>4. Con quién se comparten</h2>
      <p>
        Los informes se muestran solo a usuarios registrados que los consultan. Usamos proveedores que procesan datos por cuenta
        nuestra: Vercel (Estados Unidos) para el sitio, Supabase para las cuentas, DonWeb (Argentina) para servidores y bases,
        Mercado Pago para cobros y un proveedor de inteligencia artificial del exterior para generar los informes con IA, a los
        que se envían los datos del CUIT consultado, no los tuyos. Cuando un proveedor está fuera de Argentina, la transferencia
        se hace con tu consentimiento al aceptar esta política. No vendemos tus datos de usuario a terceros.
      </p>

      <h2>5. Cuánto tiempo los guardamos</h2>
      <p>
        Los datos de tu cuenta, mientras esté activa y hasta 2 años después de la baja. El registro de consultas, al menos 6
        meses, para poder informar a cada titular quién consultó sus datos. Los comprobantes de pago, el plazo que fijen las
        normas impositivas.
      </p>

      <h2>6. Seguridad</h2>
      <p>
        Aplicamos medidas técnicas y organizativas razonables: conexiones cifradas, accesos con contraseña, permisos mínimos,
        copias de seguridad y registro de accesos.
      </p>

      <h2>7. Tus derechos</h2>
      <p>
        Cualquier persona, sea usuaria o no, puede pedir acceso a sus datos (gratis cada 6 meses), rectificación,
        actualización o supresión, y saber a quién se le informaron sus datos crediticios en los últimos 6 meses. {r.email ? `Escribinos a ${r.email} o usá` : "Usá"} los formularios de{" "}
        <Link href="/derecho-de-acceso" className="text-(--radar) hover:underline">Derecho de acceso</Link> y{" "}
        <Link href="/actualizacion-de-datos" className="text-(--radar) hover:underline">Actualización de datos</Link>.
        Respondemos acceso en 10 días corridos y rectificación o supresión en 5 días hábiles. Si los datos provienen de una
        fuente oficial que está desactualizada, te indicaremos cuál es para que también la corrijas ahí.
      </p>

      <h2 id="derechos" className="scroll-mt-6">8. Aviso legal</h2>
      <p>{AVISO_LEY_25326}</p>

      <h2>9. Cookies</h2>
      <p>Usamos solo las cookies necesarias para mantener tu sesión iniciada.</p>

      <h2>10. Cambios</h2>
      <p>Si cambiamos esta política, lo avisaremos en el sitio y por mail.</p>
    </PaginaLegal>
  );
}
