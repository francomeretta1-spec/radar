import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { comexDb } from "@/lib/comex/db";
import { evaluarAcceso, leerSuscripcion, MENSAJE_SIN_ACCESO } from "@/lib/suscripcion";

// Exige sesión iniciada, prueba gratis o plan vigente, y base configurada.
// Devuelve la base o una respuesta de error.
export async function comexContexto() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: "Tenés que iniciar sesión." }, { status: 401 }) };
  const { data: suscripcion, error } = await leerSuscripcion(supabase, user.id);
  if (error) {
    console.error("[comex] Error leyendo la suscripción:", error);
    return { error: NextResponse.json({ error: "No se pudo verificar tu plan. Probá de nuevo en un rato." }, { status: 503 }) };
  }
  const acceso = evaluarAcceso(suscripcion);
  if (!acceso.ok) return { error: NextResponse.json({ error: MENSAJE_SIN_ACCESO[acceso.motivo] }, { status: 402 }) };
  const db = comexDb();
  if (!db) return { error: NextResponse.json({ error: "La base de comercio exterior no está configurada." }, { status: 503 }) };
  return { db };
}
