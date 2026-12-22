import type { Metadata } from "next";
import { PaginaLegal } from "@/components/legal/pagina-legal";

export const metadata: Metadata = { title: "Legislación · Radar" };

const GRUPOS = [
  {
    titulo: "Datos personales",
    normas: [
      "Constitución Nacional, artículo 43 (hábeas data).",
      "Ley 25.326 de Protección de los Datos Personales.",
      "Decreto 1558/2001, reglamentación de la Ley 25.326.",
      "Disposición 10/2008 de la Dirección Nacional de Protección de Datos Personales (leyendas obligatorias).",
      "Ley 27.275 de Acceso a la Información Pública.",
    ],
  },
  {
    titulo: "Defensa del consumidor y contratación a distancia",
    normas: [
      "Ley 24.240 de Defensa del Consumidor.",
      "Código Civil y Comercial de la Nación, contratos de consumo y a distancia (artículos 1092 a 1122).",
      "Disposición 954/2025 de la Subsecretaría de Defensa del Consumidor (botones de arrepentimiento y de baja).",
    ],
  },
  {
    titulo: "Información del Banco Central",
    normas: [
      "Ley 24.452 de Cheques.",
      "Ley 25.730 de cheques rechazados y multas.",
      "Normas del BCRA sobre la Central de Deudores del Sistema Financiero y la Central de Cheques Rechazados.",
    ],
  },
  {
    titulo: "Información de ARCA",
    normas: [
      "Ley 11.683 de Procedimiento Tributario, artículo 101 (secreto fiscal; Radar solo usa lo que ARCA publica).",
      "Ley 17.622 (secreto estadístico) y normas de ARCA sobre la difusión de información de comercio exterior.",
    ],
  },
  {
    titulo: "Propiedad intelectual",
    normas: ["Ley 11.723 de Propiedad Intelectual."],
  },
];

export default function LegislacionPage() {
  return (
    <PaginaLegal titulo="Legislación" subtitulo="Normas que rigen el servicio de Radar.">
      {GRUPOS.map((g) => (
        <section key={g.titulo}>
          <h2>{g.titulo}</h2>
          <ul className="mt-2 list-disc pl-5 space-y-1">
            {g.normas.map((n) => <li key={n}>{n}</li>)}
          </ul>
        </section>
      ))}
      <p className="pt-4">
        Los textos actualizados se pueden consultar en{" "}
        <a href="https://www.argentina.gob.ar/normativa" target="_blank" rel="noreferrer" className="text-(--radar) hover:underline">argentina.gob.ar/normativa</a>.
      </p>
    </PaginaLegal>
  );
}
