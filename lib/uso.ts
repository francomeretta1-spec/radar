import type { SupabaseClient } from "@supabase/supabase-js";
import { CONTROL_DE_PLANES, evaluarAcceso, leerSuscripcion, MENSAJE_SIN_ACCESO } from "@/lib/suscripcion";

// Límite de uso mensual por cliente.
//
// Cada consulta (o informe con IA) se anota en la tabla `uso` de Supabase.
// Antes de hacer una consulta nueva contamos cuántas hizo el usuario en el
// mes en curso (hora de Argentina) y, si llegó al límite, la rechazamos.
//
// El límite sale, en este orden, de:
//   1. la tabla `limites_clientes` (un límite propio para ese usuario), o
//   2. si está en la prueba gratis: RADAR_LIMITE_PRUEBA_CONSULTAS / RADAR_LIMITE_PRUEBA_INFORMES_IA, o
//   3. si pagó: RADAR_LIMITE_CONSULTAS / RADAR_LIMITE_INFORMES_IA.
//
// Antes que nada se verifica que tenga la prueba vigente o el plan pago al día.
//
// La tabla y sus permisos se crean con supabase/uso.sql.

export type TipoUso = "consulta" | "informe_ia";

const LIMITE_POR_DEFECTO: Record<TipoUso, number> = {
  consulta: Number(process.env.RADAR_LIMITE_CONSULTAS) || 300,
  informe_ia: Number(process.env.RADAR_LIMITE_INFORMES_IA) || 50,
};

// Durante la prueba gratis el cupo es menor, para que nadie use la prueba
// como servicio gratuito ilimitado.
const LIMITE_PRUEBA: Record<TipoUso, number> = {
  consulta: Number(process.env.RADAR_LIMITE_PRUEBA_CONSULTAS) || 50,
  informe_ia: Number(process.env.RADAR_LIMITE_PRUEBA_INFORMES_IA) || 10,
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
  if (!CONTROL_DE_PLANES) return { ok: true, usadas: 0, limite: Infinity };

  const [suscripcion, { data: limiteFila, error: errorLimite }] = await Promise.all([
    leerSuscripcion(supabase, userId),
    supabase
      .from("limites_clientes")
      .select("limite_consultas, limite_informes_ia")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  if (suscripcion.error || errorLimite) {
    console.error("[uso] Error leyendo la suscripción:", suscripcion.error ?? errorLimite);
    return { ok: false, status: 503, error: "No se pudo verificar tu cupo de consultas. Probá de nuevo en un rato." };
  }

  const acceso = evaluarAcceso(suscripcion.data);
  if (!acceso.ok) {
    return { ok: false, status: 402, error: MENSAJE_SIN_ACCESO[acceso.motivo] };
  }

  // En la prueba se cuenta todo lo usado desde que se registró (así no se
  // duplica el cupo si la prueba cruza de un mes a otro); con plan pago, el mes en curso.
  const desde = acceso.enPrueba ? "1970-01-01T00:00:00Z" : inicioDelMesArgentina();

  const { count, error: errorConteo } = await supabase
    .from("uso")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("tipo", tipo)
    .gte("created_at", desde);

  if (errorConteo) {
    console.error("[uso] Error leyendo el uso:", errorConteo);
    return { ok: false, status: 503, error: "No se pudo verificar tu cupo de consultas. Probá de nuevo en un rato." };
  }

  const limitePropio =
    tipo === "consulta" ? limiteFila?.limite_consultas : limiteFila?.limite_informes_ia;
  const limite =
    typeof limitePropio === "number"
      ? limitePropio
      : acceso.enPrueba
      ? LIMITE_PRUEBA[tipo]
      : LIMITE_POR_DEFECTO[tipo];
  const usadas = count ?? 0;

  if (usadas >= limite) {
    const que = tipo === "consulta" ? "consultas" : "informes con IA";
    const extra = acceso.enPrueba ? " de tu prueba gratis" : " de este mes";
    return {
      ok: false,
      status: 429,
      error: acceso.enPrueba
        ? `Usaste las ${limite} ${que}${extra}. Contratá un plan para seguir.`
        : `Llegaste al límite de ${limite} ${que}${extra}. Contactá al administrador de Radar para ampliarlo.`,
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
