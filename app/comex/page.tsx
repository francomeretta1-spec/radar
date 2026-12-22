import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppHeader } from "@/components/app-header";
import { ComexExplorer } from "@/components/comex/explorer";

export default async function ComexPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <main className="flex-1 flex flex-col">
      <AppHeader email={user.email ?? ""} />
      <ComexExplorer />
      <p className="px-6 py-4 text-center text-xs text-(--fg-faint)">
        Fuente: ARCA, información agregada de comercio exterior. ARCA publica el importador por nombre; el CUIT que se
        muestra junto al nombre es una estimación de Radar y puede no ser exacto.
      </p>
    </main>
  );
}
