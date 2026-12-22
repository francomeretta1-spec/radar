import { NextResponse } from "next/server";
import { resumenPublico } from "@/lib/publico/resumen";

// Números y novedades para la página de inicio (sin login).
export async function GET() {
  const v = await resumenPublico();
  return v ? NextResponse.json(v) : NextResponse.json({ error: "Sin datos." }, { status: 503 });
}
