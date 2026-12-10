import Link from "next/link";
import { RadarSweep } from "@/components/radar-sweep";

// El alta de cuentas es solo por invitación: el administrador invita a cada
// cliente desde Supabase (Authentication > Users > Invite user). Además, en
// Supabase hay que desactivar "Allow new users to sign up" para que nadie
// pueda crear una cuenta llamando directo a la API.
export default function RegistroPage() {
  return (
    <main className="flex-1 grid lg:grid-cols-2">
      <section className="hidden lg:flex items-center justify-center relative overflow-hidden border-r border-(--border)">
        <RadarSweep size={460} />
        <div className="absolute bottom-10 left-10 right-10">
          <p className="font-display text-2xl text-(--fg) leading-snug max-w-sm">
            Situación crediticia, deuda y datos fiscales, sin perseguir diez pestañas.
          </p>
        </div>
      </section>

      <section className="flex items-center justify-center px-6 py-16">
        <div className="w-full max-w-sm">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-(--fg)">
            Acceso por invitación
          </h1>
          <p className="mt-3 text-sm text-(--fg-muted)">
            Radar es un servicio privado. Las cuentas las crea el administrador para cada cliente.
            Si querés acceso, pedíselo a quien te ofreció el servicio y te va a llegar una
            invitación por correo.
          </p>
          <Link href="/login" className="mt-6 inline-block text-sm text-(--radar) hover:underline">
            Volver a iniciar sesión
          </Link>
        </div>
      </section>
    </main>
  );
}
