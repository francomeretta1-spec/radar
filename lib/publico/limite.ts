// Límite simple por IP para las consultas públicas (sin login): evita que la
// página de inicio se use para barrer CUITs. Vive en memoria de cada instancia,
// así que es un freno, no una garantía; alcanza para uso normal.
const ventanas = new Map<string, number[]>();

export function permitido(ip: string, clave: string, max: number, ventanaMs: number) {
  const ahora = Date.now();
  const k = `${clave}:${ip}`;
  const lista = (ventanas.get(k) ?? []).filter((t) => ahora - t < ventanaMs);
  if (lista.length >= max) {
    ventanas.set(k, lista);
    return false;
  }
  lista.push(ahora);
  ventanas.set(k, lista);
  if (ventanas.size > 20000) ventanas.clear();
  return true;
}

export function ipDe(request: Request) {
  const h = request.headers;
  return (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "sin-ip";
}
