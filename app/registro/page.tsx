"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { AuthCard, authBoton, authInput, authLabel } from "@/components/auth-card";

export default function RegistroPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }

    setLoading(true);
    const supabase = createClient();
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${window.location.origin}/login` },
    });
    setLoading(false);

    if (error) {
      setError(error.message);
      return;
    }

    setDone(true);
  }

  if (done) {
    return (
      <AuthCard
        titulo="Revisá tu correo"
        pie={<Link href="/login" className="font-medium text-(--radar) hover:underline">Volver a iniciar sesión</Link>}
      >
        <p className="text-sm text-slate-600 text-center">
          Te enviamos un enlace de confirmación a <strong className="text-slate-900">{email}</strong>.
          Confirmá tu cuenta para poder ingresar. Tus 15 días de prueba empiezan cuando te registrás.
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      titulo="Creá tu cuenta"
      subtitulo="Probá Radar gratis durante 15 días. No necesitás tarjeta."
      pie={<>¿Ya tenés cuenta?{" "}<Link href="/login" className="font-medium text-(--radar) hover:underline">Iniciá sesión</Link></>}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="email" className={authLabel}>Email</label>
          <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={authInput} placeholder="vos@empresa.com" />
        </div>
        <div>
          <label htmlFor="password" className={authLabel}>Contraseña</label>
          <input id="password" type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={authInput} placeholder="Mínimo 8 caracteres" />
        </div>
        {error && <p className="text-sm text-(--danger)" role="alert">{error}</p>}
        <button type="submit" disabled={loading} className={authBoton}>{loading ? "Creando cuenta…" : "Crear cuenta"}</button>
      </form>
      <p className="mt-6 text-center text-xs text-slate-400">
        <Link href="/inicio" className="hover:text-(--radar)">← Volver al inicio</Link>
      </p>
    </AuthCard>
  );
}
