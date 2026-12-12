// Códigos de ARCA (tabla oficial de unidades de medida y datos confirmados). Lo que no figura se muestra como "Código N".
export const VIAS: Record<string, string> = {
  "8": "Marítima",
  "4": "Carretera",
  "2": "Aérea",
};

export const UNIDADES: Record<string, string> = {
  "01": "kg",
  "02": "m",
  "03": "m²",
  "04": "m³",
  "05": "litros",
  "07": "unidades",
  "08": "pares",
  "09": "docenas",
  "06": "MWh",
  "10": "quilates",
  "11": "millares",
  "14": "gramos",
  "17": "km",
  "18": "hectolitros",
  "20": "cm",
  "27": "cm³",
  "29": "toneladas",
  "41": "mg",
  "47": "ml",
  "54": "gruesas",
  "61": "kg brutos",
  "62": "packs",
};

export const ADUANAS: Record<string, string> = {
  "001": "Buenos Aires",
  "073": "Ezeiza",
  "026": "Gualeguaychú",
  "029": "Iguazú",
  "042": "Paso de los Libres",
  "082": "Bernardo de Irigoyen",
};

export function nombreVia(c: string) {
  return VIAS[c] ?? (c ? `Vía ${c}` : "Sin dato");
}
export function nombreUnidad(c: string) {
  return UNIDADES[c] ?? `unidad ${c}`;
}
export function nombreAduana(c: string, deBase?: string | null) {
  return deBase ?? ADUANAS[c] ?? `Aduana ${c}`;
}
export function nombrePais(c: string, deBase?: string | null) {
  return deBase ?? (c ? `País ${c}` : "Sin país informado");
}

// Conceptos de la liquidación del despacho ("Códigos María" de ARCA, tabla de tipos de tributo).
// Cada ítem trae varios: derechos, tasa de estadística, IVA, ganancias, ingresos brutos por provincia, etc.
const PROVINCIAS_IIBB = [
  "Catamarca", "Córdoba", "Corrientes", "Chaco", "Chubut", "Entre Ríos", "Formosa", "Jujuy", "La Pampa", "La Rioja", "Mendoza",
  "Misiones", "Neuquén", "Río Negro", "Salta", "San Juan", "San Luis", "Santa Cruz", "Santa Fe", "Santiago del Estero", "Tierra del Fuego", "Tucumán",
];

export const CONCEPTOS: Record<string, string> = {
  "010": "Derechos de importación", "011": "Tasa de estadística", "012": "Antidumping 1", "013": "Derecho compensatorio",
  "014": "Derecho de igualación de precios", "015": "Derecho específico", "016": "Derecho de importación adicional", "017": "Antidumping 2",
  "018": "Ajuste de precios 1", "019": "Derecho compensatorio 2", "031": "Tasa de comprobación de destino", "032": "Tasa Ley 24.196",
  "033": "Multa por arribo fuera de terminal", "034": "Rescate DIEM", "040": "Fondo Ley 23.993", "041": "Multa por destino no autorizado",
  "043": "Varios", "046": "Multa por falta de toma de custodia", "047": "Multa por falta de documentación complementaria", "048": "Multa tránsito art. 320",
  "050": "Antidumping 1 Mercosur", "051": "Antidumping 2 Mercosur", "052": "Igualación de precios Mercosur", "053": "Ajuste de precios 1 Mercosur",
  "054": "Ajuste de precios 2", "055": "Ajuste de precios 2 Mercosur", "056": "Derechos por bienes usados (R. 909/94)", "057": "Derechos por bienes usados (R. 12/98)",
  "058": "Antidumping ad valorem", "059": "Derecho específico OMC", "060": "Derecho específico calzado", "061": "Tasa de estadística (tope)",
  "062": "Tasa de estadística (tope 2)", "063": "Multa por falta de documentación",
  "415": "IVA", "416": "Intereses IVA", "417": "Impuestos internos", "418": "Impuesto a la transferencia de gasoil", "419": "Impuesto interno cigarrillos",
  "420": "Devolución de IVA", "421": "Impuesto a los combustibles líquidos", "422": "Percepción IVA adicional (inscriptos)", "423": "Percepción IVA adicional (no inscriptos)",
  "424": "Percepción de Ganancias", "426": "Infraestructura hídrica", "427": "Impuesto interno Ley 24.699", "428": "Combustibles Ley 24.699",
  "429": "Percepción Ingresos Brutos Buenos Aires", "433": "Percepción IVA adicional (no inscriptos)", "434": "Impuesto interno Decreto 290/00",
  "435": "Combustibles ad valorem", "436": "Combustibles Ley 24.699 ad valorem", "437": "Impuesto interno cigarrillos (máximo)", "438": "Impuesto interno cigarrillos (mínimo)",
  "450": "Percepción Ingresos Brutos CABA",
  ...Object.fromEntries(PROVINCIAS_IIBB.map((p, i) => [String(451 + i), `Percepción Ingresos Brutos ${p}`])),
  "850": "Multa por falta de documento de transporte", "882": "Multa R. 763/305", "883": "Multa por certificado", "885": "Valor en aduana",
  "900": "Percepción Ingresos Brutos",
};

export const GRUPOS_IMPUESTO = [
  "Derechos de importación", "Tasa de estadística", "Antidumping y compensatorios", "IVA", "IVA adicional", "Ganancias",
  "Ingresos brutos", "Impuestos internos", "Combustibles", "Tasas y multas", "Otros", "En garantía",
] as const;
export type GrupoImpuesto = (typeof GRUPOS_IMPUESTO)[number];

// Grupo de cada concepto. "En garantía" son montos garantizados, no pagados; el 885 (valor en aduana) no es un tributo.
export function grupoConcepto(c: string): GrupoImpuesto | null {
  const n = Number(c);
  if (c === "885") return null;
  if (["010", "015", "016", "054", "056", "057", "059", "060"].includes(c)) return "Derechos de importación";
  if (["011", "061", "062"].includes(c)) return "Tasa de estadística";
  if (["012", "013", "014", "017", "018", "019", "050", "051", "052", "053", "055", "058"].includes(c)) return "Antidumping y compensatorios";
  if (c === "415" || c === "416") return "IVA";
  if (["422", "423", "433"].includes(c)) return "IVA adicional";
  if (c === "424") return "Ganancias";
  if (c === "429" || c === "900" || (n >= 450 && n <= 472)) return "Ingresos brutos";
  if (["417", "419", "427", "434", "437", "438"].includes(c)) return "Impuestos internos";
  if (["418", "421", "428", "435", "436"].includes(c)) return "Combustibles";
  if ((n >= 31 && n <= 48) || c === "063" || c === "426" || c === "850" || c === "882" || c === "883") return "Tasas y multas";
  if ((n >= 851 && n <= 874) || c === "884" || (n >= 886 && n <= 897)) return "En garantía";
  return "Otros";
}

export function nombreConcepto(c: string) {
  if (CONCEPTOS[c]) return CONCEPTOS[c];
  const n = Number(c);
  if (n >= 851 && n <= 897) return `Garantía (concepto ${c})`;
  return `Concepto ${c}`;
}

// Monedas (tabla de monedas de ARCA, la misma de factura electrónica).
export const MONEDAS: Record<string, string> = {
  DOL: "Dólar", PES: "Peso argentino", "060": "Euro", "012": "Real", "019": "Yen", "021": "Libra esterlina", "061": "Zloty polaco",
  "009": "Franco suizo", "016": "Corona sueca", "018": "Dólar canadiense", "034": "Rand sudafricano", "026": "Dólar australiano",
  "033": "Peso chileno", "063": "Lempira", "014": "Corona danesa", "011": "Peso uruguayo", "032": "Peso colombiano", "015": "Corona noruega",
  "010": "Peso mexicano", "064": "Yuan", "029": "Guaraní", "031": "Peso boliviano", "035": "Sol peruano", "024": "Corona checa",
  "051": "Dólar de Hong Kong", "052": "Dólar de Singapur", "054": "Dólar de Taiwán", "056": "Forint", "057": "Baht", "062": "Rupia india",
};
export function nombreMoneda(c: string | null) {
  if (!c) return null;
  return MONEDAS[c] ?? `Moneda ${c}`;
}

export type Impuesto = { codigo: string; nombre: string; grupo: GrupoImpuesto; monto: number };

// Separa los conceptos de un ítem en tributos pagados y montos en garantía.
export function desglosarImpuestos(json: Record<string, unknown> | null) {
  const detalle: Impuesto[] = [];
  const porGrupo: Partial<Record<GrupoImpuesto, number>> = {};
  let total = 0, garantia = 0;
  for (const [codigo, v] of Object.entries(json ?? {})) {
    const monto = Number(v);
    if (!Number.isFinite(monto)) continue;
    const grupo = grupoConcepto(codigo);
    if (!grupo) continue;
    detalle.push({ codigo, nombre: nombreConcepto(codigo), grupo, monto });
    porGrupo[grupo] = (porGrupo[grupo] ?? 0) + monto;
    if (grupo === "En garantía") garantia += monto; else total += monto;
  }
  detalle.sort((a, b) => GRUPOS_IMPUESTO.indexOf(a.grupo) - GRUPOS_IMPUESTO.indexOf(b.grupo) || a.codigo.localeCompare(b.codigo));
  return { detalle, porGrupo, total, garantia };
}
