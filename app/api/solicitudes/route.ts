import { NextRequest, NextResponse } from "next/server";
import { randomInt } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { ipDe, permitido } from "@/lib/publico/limite";
import { RESPONSABLE } from "@/lib/legal";

// Solicitudes públicas (sin login): arrepentimiento, baja y derechos sobre datos personales.
// Se guardan en la tabla `solicitudes` de Supabase (supabase/solicitudes.sql) con un código
// que se muestra al usuario. Si está configurado RESEND_API_KEY, también se manda el código
// por mail al solicitante y una copia a RADAR_MAIL_AVISOS.

const PREFIJO = { arrepentimiento: "ARR", baja: "BAJ", datos: "DAT" } as const;
type Tipo = keyof typeof PREFIJO;
const MOTIVOS = ["acceso", "consultas", "rectificacion", "supresion"];
const TITULO: Record<Tipo, string> = {
  arrepentimiento: "Solicitud de arrepentimiento",
  baja: "Solicitud de baja del servicio",
  datos: "Solicitud sobre datos personales",
};

const texto = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function generarCodigo(tipo: Tipo) {
  const letras = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let c = "";
  for (let i = 0; i < 8; i++) c += letras[randomInt(letras.length)];
  return `${PREFIJO[tipo]}-${c}`;
}

async function enviarMail(para: string, asunto: string, cuerpo: string) {
  const key = process.env.RESEND_API_KEY;
  const de = process.env.RADAR_MAIL_REMITENTE;
  if (!key || !de) return;
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: de, to: [para], subject: asunto, text: cuerpo }),
      signal: AbortSignal.timeout(10000),
    });
  } catch (e) {
    console.error("[solicitudes] No se pudo mandar el mail:", e);
  }
}

export async function POST(req: NextRequest) {
  if (!permitido(ipDe(req), "solicitud", 5, 60 * 60 * 1000)) {
    return NextResponse.json({ error: "Mandaste muchas solicitudes seguidas. Probá de nuevo en un rato." }, { status: 429 });
  }

  const body = await req.json().catch(() => null);
  const tipo = body?.tipo as Tipo;
  if (!(tipo in PREFIJO)) return NextResponse.json({ error: "Tipo de solicitud inválido." }, { status: 400 });

  const email = texto(body?.email, 200);
  const nombre = texto(body?.nombre, 200);
  const cuit = texto(body?.cuit, 20).replace(/\D/g, "");
  const detalle = texto(body?.detalle, 2000);
  const motivo = tipo === "datos" ? texto(body?.motivo, 20) : null;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Revisá el mail." }, { status: 400 });
  if (!nombre) return NextResponse.json({ error: "Falta el nombre." }, { status: 400 });
  if (cuit && cuit.length !== 11) return NextResponse.json({ error: "El CUIT tiene que tener 11 números." }, { status: 400 });
  if (tipo === "datos" && (!cuit || !MOTIVOS.includes(motivo ?? ""))) {
    return NextResponse.json({ error: "Completá el CUIT y qué querés pedir." }, { status: 400 });
  }

  const codigo = generarCodigo(tipo);
  const supabase = await createClient();
  const { error } = await supabase.from("solicitudes").insert({
    codigo, tipo, motivo, email, nombre, cuit: cuit || null, detalle: detalle || null,
  });
  if (error) {
    console.error("[solicitudes] Error guardando:", error);
    return NextResponse.json({ error: RESPONSABLE.email ? `No se pudo registrar la solicitud. Escribinos a ${RESPONSABLE.email}.` : "No se pudo registrar la solicitud. Probá de nuevo en un rato." }, { status: 503 });
  }

  const resumen = `${TITULO[tipo]}${motivo ? ` (${motivo})` : ""}\nCódigo: ${codigo}\nNombre: ${nombre}\nMail: ${email}${cuit ? `\nCUIT: ${cuit}` : ""}${detalle ? `\nComentario: ${detalle}` : ""}`;
  await Promise.all([
    enviarMail(email, `Radar: recibimos tu solicitud ${codigo}`,
      `Hola ${nombre}:\n\nRecibimos tu ${TITULO[tipo].toLowerCase()}. Tu código es ${codigo}.\nTe vamos a responder a este mail.\n\nRadar`),
    process.env.RADAR_MAIL_AVISOS ? enviarMail(process.env.RADAR_MAIL_AVISOS, `Nueva ${TITULO[tipo].toLowerCase()} ${codigo}`, resumen) : null,
  ]);

  return NextResponse.json({ codigo });
}
