import type { ConsultaCompleta } from "@/lib/api/types";

// Texto de fuentes del informe. El BCRA se consulta en el momento; los datos de ARCA salen de
// archivos públicos que se cargan en la base propia, así que se informa la fecha de cada uno.
export function textoFuentes(data: ConsultaCompleta, hoy = new Date()): string {
  const bcra = `BCRA, Central de Deudores (consultada el ${hoy.toLocaleDateString("es-AR")})`;
  const f = data.arcaActualizado;
  if (!f) return `Fuentes: ${bcra} y ARCA.`;
  const partes = [
    f.padron && `padrón de ARCA actualizado al ${f.padron}`,
    f.apocrifos && `base de facturas apócrifas de ARCA al ${f.apocrifos}`,
    f.sociedades && `Registro Nacional de Sociedades al ${f.sociedades}`,
  ].filter(Boolean);
  return partes.length ? `Fuentes: ${bcra}; ${partes.join("; ")}.` : `Fuentes: ${bcra} y ARCA.`;
}
