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
  return deBase ?? `País ${c}`;
}
