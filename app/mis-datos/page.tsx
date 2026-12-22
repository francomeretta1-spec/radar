import { redirect } from "next/navigation";

// Dirección vieja: ahora el derecho de acceso tiene su propia página.
export default function MisDatosPage() {
  redirect("/derecho-de-acceso");
}
