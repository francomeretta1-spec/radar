import type { SupabaseClient } from "@supabase/supabase-js";

// Estado de la suscripción de cada cliente.
//
// Al registrarse, Supabase le crea automáticamente una fila en la tabla
// `suscripciones` con 15 días de prueba (ver supabase/uso.sql). Cuando se
// vence la prueba, el cliente tiene que pagar para seguir consultando.
// El cliente solo puede LEER su fila; los cambios los hace el administrador
// (o, más adelante, la integración de cobro).

export type Suscripcion = {
  estado: "prueba" | "activa" | "cancelada";
  prueba_hasta: string | null;
  pagado_hasta: string | null;
};

export type Acceso =
  | { ok: true; enPrueba: boolean; diasRestantes: number | null }
  | { ok: false; motivo: "sin_suscripcion" | "prueba_vencida" | "pago_vencido" | "cancelada" };

const DIA_MS = 24 * 60 * 60 * 1000;

// PENDIENTE PARA EL LANZAMIENTO: poner en true después de correr supabase/uso.sql.
// Mientras está en false, toda cuenta con sesión tiene acceso sin límite (no se
// controlan plan, prueba gratis ni cupo de consultas).
export const CONTROL_DE_PLANES = false;

export async function leerSuscripcion(
  supabase: SupabaseClient,
  userId: string
): Promise<{ data: Suscripcion | null; error: unknown }> {
  if (!CONTROL_DE_PLANES) {
    return { data: { estado: "activa", prueba_hasta: null, pagado_hasta: null }, error: null };
  }
  const { data, error } = await supabase
    .from("suscripciones")
    .select("estado, prueba_hasta, pagado_hasta")
    .eq("user_id", userId)
    .maybeSingle();
  return { data: (data as Suscripcion | null) ?? null, error };
}

export function evaluarAcceso(sub: Suscripcion | null, ahora = Date.now()): Acceso {
  if (!sub) return { ok: false, motivo: "sin_suscripcion" };

  if (sub.estado === "cancelada") return { ok: false, motivo: "cancelada" };

  if (sub.estado === "activa") {
    if (!sub.pagado_hasta) return { ok: true, enPrueba: false, diasRestantes: null };
    const resta = new Date(sub.pagado_hasta).getTime() - ahora;
    return resta > 0
      ? { ok: true, enPrueba: false, diasRestantes: Math.ceil(resta / DIA_MS) }
      : { ok: false, motivo: "pago_vencido" };
  }

  // estado === "prueba"
  const resta = sub.prueba_hasta ? new Date(sub.prueba_hasta).getTime() - ahora : 0;
  return resta > 0
    ? { ok: true, enPrueba: true, diasRestantes: Math.ceil(resta / DIA_MS) }
    : { ok: false, motivo: "prueba_vencida" };
}

export const MENSAJE_SIN_ACCESO: Record<Exclude<Acceso, { ok: true }>["motivo"], string> = {
  sin_suscripcion: "Tu cuenta todavía no tiene un plan asignado. Contactá al administrador de Radar.",
  prueba_vencida: "Terminó tu prueba gratis de 15 días. Para seguir usando Radar, contratá un plan.",
  pago_vencido: "Tu plan está vencido. Renovalo para seguir usando Radar.",
  cancelada: "Tu cuenta está suspendida. Contactá al administrador de Radar.",
};
