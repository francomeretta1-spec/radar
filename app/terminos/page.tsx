import type { Metadata } from "next";
import Link from "next/link";
import { PaginaLegal } from "@/components/legal/pagina-legal";
import { RESPONSABLE, FECHA_TERMINOS, AVISO_LEY_25326, identificacionResponsable } from "@/lib/legal";
import { DIAS_PRUEBA } from "@/lib/planes";

export const metadata: Metadata = { title: "Términos y condiciones · Radar" };

const enlace = "text-(--radar) hover:underline";

export default function TerminosPage() {
  const r = RESPONSABLE;
  return (
    <PaginaLegal titulo="Términos y condiciones de uso" subtitulo={`Última actualización: ${FECHA_TERMINOS}`}>
      <h2>1. Quiénes somos y aceptación</h2>
      <p>
        Radar es un servicio prestado por {identificacionResponsable()} (&quot;Radar&quot;, &quot;nosotros&quot;). Llamamos
        &quot;usuario&quot; a toda persona que use el sitio, con o sin cuenta, por cuenta propia o de una empresa, y también a la
        empresa que contrata un plan. Al crear una cuenta o usar el sitio aceptás estos términos.
      </p>

      <h2>2. Qué es el servicio</h2>
      <p>
        Radar junta en un solo informe información pública sobre contribuyentes identificados por CUIT, que de otro modo habría
        que buscar fuente por fuente: ARCA (padrón, constancia de inscripción, base de facturas apócrifas e información de
        comercio exterior) y el Banco Central (Central de Deudores y cheques rechazados). También puede generar resúmenes con
        herramientas de inteligencia artificial.
      </p>

      <h2>3. Finalidad del uso</h2>
      <p>
        Al usar Radar declarás que vas a usar la información solo para evaluar la solvencia y el riesgo de clientes, proveedores
        y otras contrapartes comerciales, o para análisis de mercado, siempre con fines lícitos. La información es una herramienta
        más para decidir: tenés que combinarla con lo que sepas por otros medios y aplicar tus propios criterios. Las decisiones
        que tomes y sus resultados son tuyos.
      </p>

      <h2>4. Uso personal y confidencialidad</h2>
      <p>
        Los informes son para uso tuyo o de la empresa para la que trabajás. Tratalos como información confidencial. No podés
        venderlos, cederlos, publicarlos ni distribuirlos a terceros sin nuestro permiso previo y por escrito.
      </p>

      <h2>5. Usos prohibidos</h2>
      <p>No podés usar Radar para perjudicar a Radar ni a terceros. Entre otras cosas, está prohibido:</p>
      <ul className="list-disc pl-5 space-y-1">
        <li>Usar la información para discriminar, acosar o dañar a personas, o violar su intimidad, honor o datos personales.</li>
        <li>Extraer datos en forma automatizada (robots, scraping), copiar la base o armar listados masivos.</li>
        <li>Intentar entrar a cuentas, sistemas o datos sin autorización, probar contraseñas o vulnerar la seguridad del sitio.</li>
        <li>Cargar virus o código dañino, o interferir con el funcionamiento de Radar o de sus proveedores.</li>
        <li>Copiar, descompilar o reproducir el software, el diseño o los contenidos de Radar.</li>
        <li>Compartir tu usuario con personas que no estén incluidas en tu plan.</li>
        <li>Cualquier uso que viole la Ley 25.326 u otras normas.</li>
      </ul>

      <h2>6. De dónde salen los datos y su calidad</h2>
      <p>
        Radar reproduce información de fuentes de acceso público e irrestricto (artículos 5, inciso 2, apartado a), y 26 de la Ley
        25.326), tal como la publican{" "}
        <a href="https://www.arca.gob.ar" target="_blank" rel="noreferrer" className={enlace}>ARCA</a> y el{" "}
        <a href="https://www.bcra.gob.ar" target="_blank" rel="noreferrer" className={enlace}>Banco Central</a> a la fecha de
        consulta. No la modificamos ni la evaluamos subjetivamente, y la actualizamos lo antes posible. Como viene de terceros,
        puede tener errores u omisiones: Radar no garantiza que sea completa, exacta ni actual, y conviene verificarla antes de
        decidir.
      </p>
      <p>
        En comercio exterior, ARCA publica al importador solo por su nombre. Cuando Radar asocia ese nombre a un CUIT lo marca
        como &quot;confirmado&quot; o &quot;posible coincidencia&quot;: en ambos casos es una estimación nuestra.
      </p>
      <p>
        Los puntajes, indicadores e informes con inteligencia artificial son orientativos. No son asesoramiento financiero,
        legal ni contable.
      </p>

      <h2>7. Plazos de la información crediticia</h2>
      <p>
        Siguiendo el artículo 26, inciso 4, de la Ley 25.326, Radar solo muestra datos de solvencia de los últimos cinco años,
        y de los últimos dos años cuando la deuda o el cheque rechazado ya se pagó. Lo que supera esos plazos no se muestra.
      </p>
      <p>
        Como se trata de un servicio de información crediticia vinculado a la actividad comercial de quien consulta, no hace
        falta el consentimiento previo del titular de los datos para informarlos (artículo 26, inciso 5).
      </p>

      <h2>8. Derechos de las personas sobre sus datos</h2>
      <p>
        Cualquier persona cuyos datos aparezcan en Radar, tenga cuenta o no, puede, sin costo y acreditando su identidad:
      </p>
      <ul className="list-disc pl-5 space-y-1">
        <li><strong>Acceso:</strong> saber qué datos tenemos sobre ella. Respondemos dentro de los 10 días corridos (artículo 14).</li>
        <li><strong>Consultas recibidas:</strong> saber quién consultó su CUIT en los últimos 6 meses (artículo 26, inciso 3).</li>
        <li>
          <strong>Rectificación, actualización o supresión:</strong> pedir que se corrija o borre un dato inexacto o incompleto.
          Lo resolvemos dentro de los 5 días hábiles, y mientras lo revisamos el dato se muestra como &quot;en revisión&quot; o deja
          de mostrarse (artículo 16). Si el error viene de la fuente oficial, te indicamos cuál es para que también lo corrijas ahí.
        </li>
      </ul>
      <p>
        Se piden desde <Link href="/derecho-de-acceso" className={enlace}>Derecho de acceso</Link> y{" "}
        <Link href="/actualizacion-de-datos" className={enlace}>Actualización de datos</Link>
        {r.email ? ` o escribiendo a ${r.email}` : ""}.
      </p>
      <p>{AVISO_LEY_25326}</p>

      <h2>9. Tu cuenta y la seguridad</h2>
      <p>
        Para crear una cuenta tenés que dar datos verdaderos. Tu contraseña es personal: lo que se haga con tu usuario y
        contraseña es tu responsabilidad. Si creés que alguien entró a tu cuenta, avisanos enseguida.
      </p>
      <p>
        Aplicamos medidas técnicas y organizativas para proteger los datos contra accesos no autorizados (artículos 9 y 10 de la
        Ley 25.326): conexiones cifradas, contraseñas guardadas en forma cifrada, permisos mínimos y registro de accesos. Los
        datos de tu cuenta se tratan según la <Link href="/privacidad" className={enlace}>Política de privacidad</Link>.
      </p>

      <h2>10. Planes, precios y prueba gratuita</h2>
      <p>
        Los planes, cupos y precios vigentes están publicados en la <Link href="/inicio#precios" className={enlace}>página de
        precios</Link> e incluyen IVA. Al registrarte tenés {DIAS_PRUEBA} días de prueba sin cargo; si al terminar no contratás
        un plan, la cuenta queda limitada y no se te cobra nada. Los planes se pagan por mes adelantado a través de Mercado Pago y
        se renuevan automáticamente hasta que los des de baja. Las consultas no usadas no se acumulan. Podemos cambiar los precios
        avisando con al menos 30 días de anticipación por mail; si no estás de acuerdo, podés darte de baja antes del cambio.
      </p>

      <h2>11. Botón de arrepentimiento</h2>
      <p>
        Si sos consumidor, podés revocar la contratación dentro de los 10 días corridos desde que la hiciste, sin costo ni
        explicación, desde el <Link href="/arrepentimiento" className={enlace}>botón de arrepentimiento</Link>, sin necesidad de
        iniciar sesión. Te damos un código de solicitud en el momento y te devolvemos lo pagado por el mismo medio.
      </p>

      <h2>12. Baja</h2>
      <p>
        Podés dar de baja tu plan en cualquier momento desde <Link href="/baja" className={enlace}>Baja del servicio</Link>, por
        el mismo medio por el que contrataste y sin trámites adicionales. La baja frena la renovación siguiente; el servicio sigue
        activo hasta el fin del período pagado.
      </p>

      <h2>13. Continuidad del servicio</h2>
      <p>
        Hacemos lo posible para que Radar funcione siempre, pero depende de servicios de terceros (ARCA, BCRA, proveedores de
        infraestructura) que pueden fallar o cambiar. No respondemos por interrupciones, demoras o caídas causadas por esos
        terceros. Si una fuente deja de estar disponible en forma permanente, podemos modificar el servicio avisando con
        anticipación razonable.
      </p>

      <h2>14. Limitación de responsabilidad</h2>
      <p>En la medida que lo permita la ley, Radar no responde por:</p>
      <ul className="list-disc pl-5 space-y-1">
        <li>Daños derivados del mal uso del servicio o de la información, por parte tuya o de terceros.</li>
        <li>Errores u omisiones de las fuentes públicas, ni por las decisiones tomadas en base a ellos.</li>
        <li>Accesos no autorizados, copias o alteraciones hechas por terceros pese a las medidas de seguridad.</li>
        <li>Productos o servicios de sitios de terceros a los que se llegue por enlaces desde Radar.</li>
      </ul>
      <p>
        En cualquier caso, la responsabilidad de Radar frente a un cliente se limita al monto que ese cliente pagó en los últimos
        3 meses. Nada de esto limita los derechos que la Ley 24.240 reconoce a los consumidores.
      </p>

      <h2>15. Suspensión</h2>
      <p>Podemos suspender o cerrar cuentas que violen estos términos, avisando por mail salvo urgencia.</p>

      <h2>16. Registro de la base de datos</h2>
      <p>
        {r.inscripcionAAIP
          ? `Las bases de datos de Radar están inscriptas en el Registro Nacional de Bases de Datos de la Agencia de Acceso a la Información Pública con el número ${r.inscripcionAAIP}.`
          : "La inscripción de las bases de datos de Radar en el Registro Nacional de Bases de Datos de la Agencia de Acceso a la Información Pública está en trámite."}
      </p>

      <h2>17. Propiedad intelectual</h2>
      <p>
        El software, el diseño, la forma de presentar la información y la marca Radar son de {r.titular} y están protegidos por
        la Ley 11.723. Los datos de origen público pertenecen a sus fuentes.
      </p>

      <h2>18. Cambios a estos términos</h2>
      <p>Si cambiamos estos términos, avisaremos por mail y en el sitio con 30 días de anticipación.</p>

      <h2>19. Ley aplicable y jurisdicción</h2>
      <p>
        Se aplica la ley argentina. Para clientes empresa, son competentes los tribunales ordinarios{" "}
        {r.ciudad ? `de ${r.ciudad}` : "que correspondan"}. Los consumidores pueden reclamar ante los tribunales de su domicilio y
        ante la autoridad de defensa del consumidor (Ventanilla Federal de Reclamos).
      </p>
    </PaginaLegal>
  );
}
