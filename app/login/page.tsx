"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { AuthCard, authBoton, authInput, authLabel } from "@/components/auth-card";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });

    setLoading(false);

    if (error) {
      setError(
        error.message === "Invalid login credentials"
          ? "Email o contraseña incorrectos."
          : error.message
      );
      return;
    }

    // Si venía de la página de inicio con un CUIT, abre directamente su informe.
    const cuit = new URLSearchParams(window.location.search).get("cuit")?.replace(/\D/g, "");
    router.push(cuit && cuit.length === 11 ? `/?cuit=${cuit}` : "/");
    router.refresh();
  }

  return (
    <AuthCard
      titulo="Accedé a tu cuenta"
      subtitulo="Ingresá con tu email para consultar la situación crediticia, fiscal y de comercio exterior de un CUIT."
      pie={<>¿No tenés cuenta?{" "}<Link href="/registro" className="font-medium text-(--radar) hover:underline">Registrate</Link></>}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="email" className={authLabel}>Email</label>
          <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={authInput} placeholder="vos@empresa.com" />
        </div>
        <div>
          <label htmlFor="password" className={authLabel}>Contraseña</label>
          <input id="password" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={authInput} placeholder="••••••••" />
        </div>
        {error && <p className="text-sm text-(--danger)" role="alert">{error}</p>}
        <button type="submit" disabled={loading} className={authBoton}>{loading ? "Ingresando…" : "Iniciar sesión"}</button>
      </form>
      <p className="mt-6 text-center text-xs text-slate-400">
        <Link href="/inicio" className="hover:text-(--radar)">← Volver al inicio</Link>
      </p>
    </AuthCard>
  );
}
