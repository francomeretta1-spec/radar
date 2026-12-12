import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { comexDb } from "@/lib/comex/db";

// Exige sesión iniciada y base configurada. Devuelve la base o una respuesta de error.
export async function comexContexto() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: "Tenés que iniciar sesión." }, { status: 401 }) };
  const db = comexDb();
  if (!db) return { error: NextResponse.json({ error: "La base de comercio exterior no está configurada." }, { status: 503 }) };
  return { db };
}
