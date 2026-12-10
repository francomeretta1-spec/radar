import type { SupabaseClient } from "@supabase/supabase-js";

// Límite de uso mensual por cliente.
//
// Cada consulta (o informe con IA) se anota en la tabla `uso` de Supabase.
// Antes de hacer una consulta nueva contamos cuántas hizo el usuario en el
// mes en curso (hora de Argentina) y, si llegó al límite, la rechazamos.
//
// El límite sale, en este orden, de:
//   1. la tabla `limites_clientes` (un límite propio para ese usuario), o
//   2. las variables de entorno RADAR_LIMITE_CONSULTAS / RADAR_LIMITE_INFORMES_IA.
//
// La tabla y sus permisos se crean con supabase/uso.sql.

export type TipoUso = "consulta" | "informe_ia";

const LIMITE_POR_DEFECTO: Record<TipoUso, number> = {
  consulta: Number(process.env.RADAR_LIMITE_CONSULTAS) || 300,
  informe_ia: Number(process.env.RADAR_LIMITE_INFORMES_IA) || 50,
};

function inicioDelMesArgentina(): string {
  // Argentina es UTC-3 todo el año (sin horario de verano).
  const ahoraAr = new Date(Date.now() - 3 * 60 * 60 * 1000);
  const inicio = new Date(Date.UTC(ahoraAr.getUTCFullYear(), ahoraAr.getUTCMonth(), 1, 3));
  return inicio.toISOString();
}

export type ResultadoUso =
  | { ok: true; usadas: number; limite: number }
  | { ok: false; status: number; error: string };

/**
 * Verifica que el usuario no haya superado su límite mensual y, si no lo
 * superó, registra este uso. Si la tabla no existe o falla la base, rechaza
 * la consulta: es preferible cortar el servicio a dar consultas sin control.
 */
export async function registrarUso(
  supabase: SupabaseClient,
  userId: string,
  tipo: TipoUso,
  cuit?: string
): Promise<ResultadoUso> {
  const desde = inicioDelMesArgentina();

  const [{ count, error: errorConteo }, { data: limiteFila, error: errorLimite }] = await Promise.all([
    supabase
      .from("uso")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("tipo", tipo)
      .gte("created_at", desde),
    supabase
      .from("limites_clientes")
      .select("limite_consultas, limite_informes_ia, activo")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  if (errorConteo || errorLimite) {
    console.error("[uso] Error leyendo el uso:", errorConteo ?? errorLimite);
    return { ok: false, status: 503, error: "No se pudo verificar tu cupo de consultas. Probá de nuevo en un rato." };
  }

  if (limiteFila && limiteFila.activo === false) {
    return { ok: false, status: 403, error: "Tu cuenta está suspendida. Contactá al administrador de Radar." };
  }

  const limitePropio =
    tipo === "consulta" ? limiteFila?.limite_consultas : limiteFila?.limite_informes_ia;
  const limite = typeof limitePropio === "number" ? limitePropio : LIMITE_POR_DEFECTO[tipo];
  const usadas = count ?? 0;

  if (usadas >= limite) {
    const que = tipo === "consulta" ? "consultas" : "informes con IA";
    return {
      ok: false,
      status: 429,
      error: `Llegaste al límite de ${limite} ${que} de este mes. Contactá al administrador de Radar para ampliarlo.`,
    };
  }

  const { error: errorInsert } = await supabase
    .from("uso")
    .insert({ user_id: userId, tipo, cuit: cuit ?? null });

  if (errorInsert) {
    console.error("[uso] Error registrando el uso:", errorInsert);
    return { ok: false, status: 503, error: "No se pudo registrar la consulta. Probá de nuevo en un rato." };
  }

  return { ok: true, usadas: usadas + 1, limite };
}
