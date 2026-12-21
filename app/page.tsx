import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppHeader } from "@/components/app-header";
import { Dashboard } from "@/components/dashboard";
import { evaluarAcceso, leerSuscripcion, MENSAJE_SIN_ACCESO } from "@/lib/suscripcion";

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: suscripcion } = await leerSuscripcion(supabase, user.id);
  const acceso = evaluarAcceso(suscripcion);

  return (
    <main className="flex-1 flex flex-col">
      <AppHeader email={user.email ?? ""} />
      {acceso.ok && acceso.enPrueba && (
        <div className="px-6 py-2 text-center text-xs text-(--fg-muted) border-b border-(--border) bg-(--surface)">
          Prueba gratis: {acceso.diasRestantes === 1 ? "te queda 1 día" : `te quedan ${acceso.diasRestantes} días`}.
        </div>
      )}
      {!acceso.ok && (
        <div className="px-6 py-3 text-center text-sm text-(--danger) border-b border-(--border) bg-(--surface)" role="alert">
          {MENSAJE_SIN_ACCESO[acceso.motivo]}
        </div>
      )}
      <Dashboard />
      <footer className="px-6 py-4 text-center text-xs text-(--fg-faint) border-t border-(--border)">
        Radar · Datos de fuentes oficiales: BCRA y ARCA.
      </footer>
    </main>
  );
}
