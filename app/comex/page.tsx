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
    </main>
  );
}
