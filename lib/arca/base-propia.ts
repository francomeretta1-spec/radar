import type { Pool } from "pg";
import type { ArcaDatos, Padron13Datos, ApocDatos } from "@/lib/api/types";

// Datos de ARCA armados con la base propia del VPS (archivos públicos que carga comex/cargar.mjs),
// con la misma forma que devolvía ARCANUM, para que el informe y el PDF no cambien:
//   arca_padron              padrón de condición tributaria (todas las personas y empresas)
//   arca_sociedad(_actividad) Registro Nacional de Sociedades (domicilio, actividades, contrato)
//   arca_apocrifos           base completa de facturas apócrifas

const MONOTRIBUTO: Record<string, string> = {
  BT: "B (trabajador promovido)",
  AP: "A (actividad primaria)",
  AC: "A (asociado a cooperativa)",
  AL: "A (monotributo social, locación)",
  AV: "A (monotributo social, ventas)",
  AT: "A (trabajador promovido)",
};

const ACTIVIDAD_MONOTRIBUTO: Record<string, string> = {
  "01": "Comercial", "02": "Profesional", "03": "Servicios u oficio", "04": "Industrial", "05": "Agropecuaria",
  "06": "Otros", "07": "Eventual", "08": "Prestación de servicios o locación", "09": "Otras actividades",
  "10": "Ventas", "11": "Agricultura familiar",
};

type FilaPadron = {
  denominacion: string; ganancias: string | null; iva: string | null; monotributo: string | null;
  integrante_soc: string | null; empleador: string | null; actividad_monotributo: string | null;
};
type FilaSociedad = {
  razon_social: string | null; fecha_contrato: string | null; tipo_societario: string | null;
  provincia: string | null; localidad: string | null; calle: string | null; numero: string | null;
  piso: string | null; departamento: string | null; cp: string | null;
};
type FilaApoc = { fecha_condicion: string | null; fecha_publicacion: string | null; descripcion: string | null };

// aaaa-mm-dd -> dd/mm/aaaa
const ddmmaaaa = (f: string | null) => (f ? f.split("-").reverse().join("/") : null);

export type DatosArcaPropios = {
  arca: ArcaDatos | null;
  arcaError: string | null;
  padron13: Padron13Datos | null;
  padron13Error: string | null;
  apoc: ApocDatos | null;
  apocError: string | null;
  actualizado: { padron: string | null; sociedades: string | null; apocrifos: string | null };
};

const FECHA = "to_char(max(cargado_en) at time zone 'America/Argentina/Buenos_Aires', 'DD/MM/YYYY')";

export async function datosArcaPropios(db: Pool, cuit: string): Promise<DatosArcaPropios> {
  const [padron, sociedad, actividades, apocrifo, fechas] = await Promise.all([
    db.query<FilaPadron>("select * from arca_padron where cuit = $1", [cuit]),
    db.query<FilaSociedad>("select *, to_char(fecha_contrato, 'YYYY-MM-DD') as fecha_contrato from arca_sociedad where cuit = $1", [cuit]),
    db.query<{ codigo: string; descripcion: string | null; orden: number }>(
      "select codigo, descripcion, orden from arca_sociedad_actividad where cuit = $1 and orden >= 1 order by orden, codigo", [cuit]),
    db.query<FilaApoc>(
      "select to_char(fecha_condicion, 'YYYY-MM-DD') fecha_condicion, to_char(fecha_publicacion, 'YYYY-MM-DD') fecha_publicacion, descripcion from arca_apocrifos where cuit = $1",
      [cuit]),
    db.query<{ padron: string | null; sociedades: string | null; apocrifos: string | null }>(
      `select (select ${FECHA} from comex_padron_carga) padron, (select ${FECHA} from arca_sociedades_carga) sociedades,
              (select ${FECHA} from arca_apocrifos_carga) apocrifos`),
  ]);
  const actualizado = fechas.rows[0] ?? { padron: null, sociedades: null, apocrifos: null };
  const p = padron.rows[0];
  const s = sociedad.rows[0];
  const a = apocrifo.rows[0];

  const apoc: ApocDatos = a
    ? { ok: true, cuit, esApocrifo: true, descripcion: "Publicado por ARCA en la base de facturas apócrifas",
        fechaCondicion: ddmmaaaa(a.fecha_condicion), fechaPublicacion: ddmmaaaa(a.fecha_publicacion), detalle: a.descripcion }
    : { ok: true, cuit, esApocrifo: false };

  if (!p && !s) {
    return {
      arca: null, arcaError: "el CUIT no figura en el padrón público de ARCA",
      padron13: null, padron13Error: null, apoc, apocError: null, actualizado,
    };
  }

  const juridica = /^(30|33|34)/.test(cuit);
  // Impuestos que informa el padrón público. Exento en IVA o Ganancias también se muestra.
  const impuestos: { descripcionImpuesto: string; estadoImpuesto: string }[] = [];
  const estado = (codigo: string | null, nombre: string) => {
    if (codigo === "AC" || codigo === "AN") impuestos.push({ descripcionImpuesto: nombre, estadoImpuesto: "AC" });
    if (codigo === "EX" || codigo === "XN") impuestos.push({ descripcionImpuesto: `${nombre} (exento)`, estadoImpuesto: "AC" });
  };
  estado(p?.ganancias ?? null, "Ganancias");
  estado(p?.iva ?? null, "IVA");
  const categoria = p?.monotributo && p.monotributo !== "NI" ? p.monotributo : null;
  if (categoria) impuestos.push({ descripcionImpuesto: "Monotributo", estadoImpuesto: "AC" });
  if (p?.empleador === "S") impuestos.push({ descripcionImpuesto: "Empleador (seguridad social)", estadoImpuesto: "AC" });

  // El padrón no trae el estado de la clave: se considera activo si tiene algún impuesto activo.
  const activo = impuestos.length > 0;

  const actividad = actividades.rows.map((x) => ({ idActividad: x.codigo, descripcionActividad: x.descripcion ?? "", orden: x.orden }));
  const direccion = s ? [s.calle, s.numero, s.piso && `piso ${s.piso}`, s.departamento && `dto. ${s.departamento}`].filter(Boolean).join(" ") : "";

  const arca: ArcaDatos = {
    ok: true,
    cuit,
    datos: {
      datosGenerales: {
        razonSocial: s?.razon_social || p?.denominacion,
        tipoPersona: juridica ? "JURIDICA" : "FISICA",
        estadoClave: activo ? "ACTIVO" : undefined,
        domicilioFiscal: s && (direccion || s.localidad)
          ? { direccion, localidad: s.localidad ?? undefined, descripcionProvincia: s.provincia ?? undefined, codPostal: s.cp ?? undefined }
          : undefined,
      },
      datosRegimenGeneral: { actividad, impuesto: impuestos },
      datosMonotributo: categoria
        ? {
            categoriaMonotributo: { descripcionCategoria: MONOTRIBUTO[categoria] ?? categoria },
            actividad: p?.actividad_monotributo && ACTIVIDAD_MONOTRIBUTO[p.actividad_monotributo]
              ? { descripcionActividad: ACTIVIDAD_MONOTRIBUTO[p.actividad_monotributo] }
              : undefined,
          }
        : undefined,
    },
  };

  const padron13: Padron13Datos | null = s
    ? { ok: true, alcance: "rns", cuit, datos: { persona: { fechaContratoSocial: s.fecha_contrato ? `${s.fecha_contrato}T12:00:00` : undefined, formaJuridica: s.tipo_societario ?? undefined } } }
    : null;

  return { arca, arcaError: null, padron13, padron13Error: null, apoc, apocError: null, actualizado };
}
