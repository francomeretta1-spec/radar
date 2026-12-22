import type { Metadata } from "next";
import { PaginaLegal } from "@/components/legal/pagina-legal";
import { RESPONSABLE } from "@/lib/legal";

export const metadata: Metadata = { title: "Seguridad de la información · Radar" };

export default function SeguridadPage() {
  return (
    <PaginaLegal titulo="Seguridad de la información" subtitulo="Cómo cuidamos la información que maneja Radar (Ley 25.326, artículos 9 y 10).">
      <p>
        Radar trabaja con información pública sobre empresas y personas, y con datos de sus usuarios. Cuidarla es parte del
        servicio. Estos son nuestros compromisos:
      </p>

      <h2>Qué hacemos</h2>
      <ul className="list-disc pl-5 space-y-1">
        <li><strong>Conexiones cifradas:</strong> todo el sitio funciona solo por HTTPS.</li>
        <li><strong>Contraseñas protegidas:</strong> se guardan cifradas; nadie de Radar puede verlas.</li>
        <li><strong>Permisos mínimos:</strong> cada usuario ve solo sus propias consultas, y los sistemas internos tienen acceso de solo lectura a lo que necesitan.</li>
        <li><strong>Claves separadas:</strong> las credenciales de las fuentes y de los proveedores se guardan fuera del código y no llegan al navegador.</li>
        <li><strong>Registro de accesos:</strong> anotamos quién consulta cada CUIT y cuándo.</li>
        <li><strong>Límites de uso:</strong> cupos por cuenta y frenos a las consultas automáticas, para evitar la extracción masiva.</li>
        <li><strong>Copias de seguridad</strong> de las bases de datos.</li>
        <li><strong>Mejora continua:</strong> revisamos los riesgos y actualizamos estas medidas cuando cambian el servicio o las amenazas.</li>
      </ul>

      <h2>Confidencialidad</h2>
      <p>
        Las personas que trabajan en Radar tienen deber de confidencialidad sobre los datos que conocen por su tarea, también
        después de dejar de hacerlo (artículo 10).
      </p>

      <h2>Si encontrás un problema</h2>
      <p>
        Si detectás una falla de seguridad o creés que tu cuenta fue usada por otra persona, avisanos
        {RESPONSABLE.email ? ` a ${RESPONSABLE.email}` : " desde el formulario de contacto"} lo antes posible. Investigamos cada
        aviso y, si hay datos afectados, se lo informamos a las personas involucradas.
      </p>
    </PaginaLegal>
  );
}
