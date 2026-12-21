import type { Metadata } from "next";
import Link from "next/link";
import { PaginaLegal } from "@/components/legal/pagina-legal";
import { RESPONSABLE, FECHA_TERMINOS, AVISO_LEY_25326, identificacionResponsable } from "@/lib/legal";
import { DIAS_PRUEBA } from "@/lib/planes";

export const metadata: Metadata = { title: "Términos y condiciones · Radar" };

export default function TerminosPage() {
  const r = RESPONSABLE;
  return (
    <PaginaLegal titulo="Términos y condiciones de uso" subtitulo={`Última actualización: ${FECHA_TERMINOS}`}>
      <h2>1. Quiénes somos</h2>
      <p>
        Radar es un servicio prestado por {identificacionResponsable()}{" "}
        (&quot;Radar&quot;, &quot;nosotros&quot;). Al crear una cuenta o usar el sitio aceptás estos términos.
      </p>

      <h2>2. Qué es el servicio</h2>
      <p>
        Radar reúne y presenta información pública sobre contribuyentes identificados por CUIT, obtenida de fuentes oficiales
        como ARCA (padrón, constancia de inscripción, base de facturas apócrifas e información de comercio exterior) y el Banco
        Central (Central de Deudores). También puede generar informes resumidos con herramientas de inteligencia artificial.
      </p>

      <h2>3. Uso permitido</h2>
      <p>
        Podés usar Radar para evaluar clientes, proveedores y contrapartes comerciales, y para análisis de mercado. No podés:
        (a) usar la información para discriminar, acosar o perjudicar a personas; (b) revender, publicar o redistribuir los
        informes de forma masiva; (c) extraer datos en forma automatizada o intentar copiar la base; (d) compartir tu usuario
        con personas fuera de los cupos de tu plan; (e) usar el servicio en violación de la Ley 25.326 u otras normas.
      </p>

      <h2>4. Naturaleza de la información</h2>
      <p>
        La información proviene de terceros y se muestra tal como la publican las fuentes a la fecha de consulta. Radar no
        garantiza que sea completa, exacta ni actual. En comercio exterior, ARCA publica el importador por nombre: cuando Radar
        asocia ese nombre a un CUIT, lo indica como &quot;confirmado&quot; o &quot;posible coincidencia&quot;, y es una estimación.
        Los puntajes, indicadores e informes con inteligencia artificial son orientativos y no constituyen asesoramiento
        financiero, legal ni contable. Las decisiones que tomes con esa información son tuyas.
      </p>

      <h2>5. Cuenta</h2>
      <p>Tenés que dar datos verdaderos y cuidar tu contraseña. Sos responsable por el uso de tu cuenta.</p>

      <h2>6. Planes, precios y prueba gratuita</h2>
      <p>
        Los planes, cupos y precios vigentes están publicados en la <Link href="/inicio#precios" className="text-(--radar) hover:underline">página de precios</Link> e
        incluyen IVA. Al registrarte tenés {DIAS_PRUEBA} días de prueba sin cargo; si al terminar no contratás un plan, la cuenta
        queda limitada y no se te cobra nada. Los planes se pagan por mes adelantado a través de Mercado Pago y se renuevan
        automáticamente hasta que los des de baja. Las consultas no usadas no se acumulan. Podemos cambiar los precios avisando
        con al menos 30 días de anticipación por mail; si no estás de acuerdo, podés darte de baja antes del cambio.
      </p>

      <h2>7. Botón de arrepentimiento</h2>
      <p>
        Si sos consumidor, podés revocar la contratación dentro de los 10 días corridos desde que la hiciste, sin costo ni
        explicación, desde el <Link href="/arrepentimiento" className="text-(--radar) hover:underline">botón de arrepentimiento</Link> visible
        en el sitio, sin necesidad de iniciar sesión. Te enviaremos un código de solicitud dentro de las 24 horas y
        reintegraremos lo pagado por el mismo medio.
      </p>

      <h2>8. Baja</h2>
      <p>
        Podés dar de baja tu plan en cualquier momento desde el botón <Link href="/baja" className="text-(--radar) hover:underline">Baja del servicio</Link>,
        por el mismo medio por el que contrataste y sin trámites adicionales. La baja frena la renovación siguiente; el
        servicio sigue activo hasta el fin del período pagado.
      </p>

      <h2>9. Disponibilidad</h2>
      <p>
        Hacemos lo posible para que Radar funcione siempre, pero depende de servicios de terceros (ARCA, BCRA, proveedores de
        infraestructura) que pueden fallar o cambiar. No respondemos por interrupciones causadas por esos terceros. Si una
        fuente deja de estar disponible en forma permanente, podemos modificar el servicio avisando con anticipación razonable.
      </p>

      <h2>10. Limitación de responsabilidad</h2>
      <p>
        En la medida que lo permita la ley, la responsabilidad de Radar frente a un cliente se limita al monto pagado por ese
        cliente en los últimos 3 meses. Esta limitación no se aplica a consumidores en lo que la Ley 24.240 no permita.
      </p>

      <h2>11. Suspensión</h2>
      <p>Podemos suspender o cerrar cuentas que violen estos términos, avisando por mail salvo urgencia.</p>

      <h2>12. Datos personales</h2>
      <p>
        El tratamiento de datos se rige por la <Link href="/privacidad" className="text-(--radar) hover:underline">Política de privacidad</Link>.
        Si sos titular de datos que aparecen en Radar, podés pedir acceso, corrección o supresión desde{" "}
        <Link href="/mis-datos" className="text-(--radar) hover:underline">Mis datos personales</Link>.
      </p>
      <p>{AVISO_LEY_25326}</p>

      <h2>13. Propiedad intelectual</h2>
      <p>El software, el diseño y la marca Radar son de {r.titular}. Los datos de origen público pertenecen a sus fuentes.</p>

      <h2>14. Cambios a estos términos</h2>
      <p>Si cambiamos estos términos, avisaremos por mail y en el sitio con 30 días de anticipación.</p>

      <h2>15. Ley y jurisdicción</h2>
      <p>
        Se aplica la ley argentina. Para clientes empresa, son competentes los tribunales ordinarios {r.ciudad ? `de ${r.ciudad}` : "que correspondan"}. Los
        consumidores pueden reclamar ante los tribunales de su domicilio y ante la autoridad de defensa del consumidor
        (Ventanilla Federal de Reclamos).
      </p>
    </PaginaLegal>
  );
}
