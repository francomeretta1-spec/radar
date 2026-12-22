import type { ConsultaCompleta, SituacionBCRA } from "@/lib/api/types";
import type { ComexCuit } from "@/components/comex/comex-cuit";

// Informe de ejemplo de la página de inicio. Empresa y datos INVENTADOS:
// no corresponden a ninguna empresa real.
export const CUIT_EJEMPLO = "30999999995";
const NOMBRE = "EMPRESA DE EJEMPLO S.A.";

// Últimos 24 meses hasta octubre 2026.
function periodos(n: number, hasta = 202610) {
  const out: string[] = [];
  let p = hasta;
  for (let i = 0; i < n; i++) {
    out.unshift(String(p));
    p = p % 100 === 1 ? p - 89 : p - 1;
  }
  return out;
}

const BANCOS = [
  { entidad: "BANCO DE LA NACION ARGENTINA", base: 48500 },
  { entidad: "BANCO SANTANDER ARGENTINA S.A.", base: 21300 },
  { entidad: "BANCO DE GALICIA Y BUENOS AIRES S.A.", base: 12800 },
];

const historicos: SituacionBCRA[] = periodos(24).map((periodo, i) => ({
  periodo,
  entidades: BANCOS.map((b, j) => ({
    entidad: b.entidad,
    // Un banco tuvo situación 2 durante cuatro meses del año pasado.
    situacion: j === 2 && i >= 8 && i <= 11 ? 2 : 1,
    monto: Math.round(b.base * (0.75 + i * 0.012 + j * 0.01)),
  })),
}));

const actual = historicos[historicos.length - 1];

export const DATOS_EJEMPLO: ConsultaCompleta = {
  cuit: CUIT_EJEMPLO,
  bcra: {
    deudasActuales: { identificacion: CUIT_EJEMPLO, denominacion: NOMBRE, periodos: [{ ...actual, entidades: actual.entidades.map((e) => ({ ...e, diasAtrasoPago: 0 })) }] },
    deudasHistoricas: { identificacion: CUIT_EJEMPLO, denominacion: NOMBRE, periodos: historicos.slice(0, -1) },
    chequesRechazados: {
      identificacion: CUIT_EJEMPLO,
      denominacion: NOMBRE,
      causales: [
        {
          causal: "SIN FONDOS",
          entidades: [
            {
              entidad: 7,
              detalle: [
                { nroCheque: 10000123, fechaRechazo: "2025-08-12", monto: 1850000, fechaPago: "2025-08-20", fechaPagoMulta: "2025-08-28", estadoMulta: "PAGADA", enRevision: false, procesoJud: false },
                { nroCheque: 10000187, fechaRechazo: "2025-09-03", monto: 920000, fechaPago: "2025-09-10", fechaPagoMulta: "2025-09-18", estadoMulta: "PAGADA", enRevision: false, procesoJud: false },
              ],
            },
          ],
        },
      ],
    },
    errores: [],
  },
  arca: {
    ok: true,
    cuit: CUIT_EJEMPLO,
    datos: {
      datosGenerales: {
        razonSocial: NOMBRE,
        tipoPersona: "JURIDICA",
        estadoClave: "ACTIVO",
        domicilioFiscal: { direccion: "AV EJEMPLO 1234", localidad: "CIUDAD AUTONOMA BUENOS AIRES", descripcionProvincia: "CIUDAD AUTONOMA BUENOS AIRES", codPostal: "1000" },
      },
      datosRegimenGeneral: {
        actividad: [{ descripcionActividad: "VENTA AL POR MAYOR DE EQUIPOS, PERIFÉRICOS, ACCESORIOS Y PROGRAMAS INFORMÁTICOS", idActividad: "465100", orden: 1 }],
        impuesto: [
          { descripcionImpuesto: "GANANCIAS SOCIEDADES", estadoImpuesto: "AC" },
          { descripcionImpuesto: "IVA", estadoImpuesto: "AC" },
          { descripcionImpuesto: "EMPLEADOR-APORTES SEG. SOCIAL", estadoImpuesto: "AC" },
        ],
      },
    },
  },
  arcaError: null,
  padron13: {
    ok: true,
    alcance: "13",
    cuit: CUIT_EJEMPLO,
    datos: { persona: { estadoClave: "ACTIVO", fechaContratoSocial: "2009-05-14", formaJuridica: "SOCIEDAD ANONIMA", mesCierre: "12" } },
  },
  padron13Error: null,
  apoc: { ok: true, cuit: CUIT_EJEMPLO, esApocrifo: false },
  apocError: null,
};

const mesesComex = periodos(12, 202610);
const fobMes = [182000, 0, 240500, 198300, 0, 312800, 265400, 0, 401200, 288900, 0, 356700];

export const COMEX_EJEMPLO: ComexCuit = {
  importador: true,
  coincidencia: "confirmado",
  nombres: [{ id: 0, nombre: NOMBRE }],
  historia: { desde: 201901, hasta: 202610, fob: 14850000, despachos: 212 },
  ultimo: { fob: fobMes.reduce((a, b) => a + b, 0), registros: 64, meses: fobMes.filter(Boolean).length },
  rango: { desde: Number(mesesComex[0]), hasta: Number(mesesComex[11]) },
  porMes: mesesComex.map((periodo, i) => ({ periodo, fob: fobMes[i] })).filter((m) => m.fob > 0),
  productos: [
    { ncm: "84713012", descripcion: "8471 Máquinas automáticas para tratamiento o procesamiento de datos › 8471.30 Portátiles, de peso inferior o igual a 10 kg › 8471.30.12 Con pantalla de superficie inferior a 140 cm²", fob: 1185400 },
    { ncm: "84716052", descripcion: "8471 Máquinas automáticas para tratamiento o procesamiento de datos › 8471.60 Unidades de entrada o salida › 8471.60.52 Teclados", fob: 342600 },
    { ncm: "85176299", descripcion: "8517 Aparatos eléctricos de telefonía o telegrafía › 8517.62 Aparatos para la recepción, conversión y transmisión de datos › 8517.62.99 Los demás", fob: 288300 },
    { ncm: "85285200", descripcion: "8528 Monitores y proyectores › 8528.52 Que puedan conectarse directamente a una máquina de la partida 84.71", fob: 156900 },
    { ncm: "84733099", descripcion: "8473 Partes y accesorios de máquinas de la partida 84.71 › 8473.30 Partes y accesorios › 8473.30.99 Los demás", fob: 72600 },
  ],
  paises: [
    { nombre: "China", fob: 1398200 },
    { nombre: "Taiwán", fob: 412300 },
    { nombre: "Estados Unidos", fob: 156400 },
    { nombre: "Brasil", fob: 78900 },
  ],
};

export const IA_EJEMPLO = `## Resumen
La empresa opera con normalidad: todas sus deudas bancarias están en situación 1 y su CUIT está activo en ARCA, sin figurar como apócrifa.

## Puntos a favor
- Deuda repartida en tres bancos, al día en todos.
- Más de 15 años de antigüedad y empleador inscripto.
- Importa todos los meses de forma regular, principalmente desde China.

## Puntos a mirar
- Tuvo situación 2 en un banco durante cuatro meses del año pasado, ya regularizada.
- Registra dos cheques rechazados sin fondos en 2025, ambos pagados con su multa.

## Recomendación
Riesgo bajo. Se puede operar con condiciones habituales y revisar el informe cada tres meses.`;
