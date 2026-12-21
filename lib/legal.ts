// Datos del responsable de Radar que se muestran en el pie, los términos y la privacidad.
// Los campos vacíos no se muestran en el sitio; completarlos antes de cobrar.
export const RESPONSABLE = {
  titular: "Radar",
  cuit: "",
  domicilio: "",
  email: "",
  // Ciudad de los tribunales para clientes empresa.
  ciudad: "",
  // Número que da la AAIP al inscribir la base. Vacío = todavía en trámite.
  inscripcionAAIP: "",
  // Horario del canal de atención (lo pide la Disposición 954/2025).
  horario: "lunes a viernes de 9 a 18",
};

// Cambiar la versión cada vez que se modifiquen los términos o la privacidad:
// queda guardada en la cuenta de cada usuario que los acepta al registrarse.
export const VERSION_TERMINOS = "2026-12-21";
export const FECHA_TERMINOS = "21 de diciembre de 2026";

export const AVISO_LEY_25326 =
  "El titular de los datos personales tiene la facultad de ejercer el derecho de acceso a los mismos en forma gratuita a intervalos no inferiores a seis meses, salvo que se acredite un interés legítimo al efecto conforme lo establecido en el artículo 14, inciso 3 de la Ley N° 25.326. La AGENCIA DE ACCESO A LA INFORMACIÓN PÚBLICA, en su carácter de Órgano de Control de la Ley N° 25.326, tiene la atribución de atender las denuncias y reclamos que interpongan quienes resulten afectados en sus derechos por incumplimiento de las normas vigentes en materia de protección de datos personales.";

// CUIT de persona humana (20, 23, 24, 27) o de persona jurídica (30, 33, 34).
export const esPersonaHumana = (cuit: string) => /^(20|23|24|27)/.test(cuit);

// "Radar, CUIT ..., con domicilio en ..., correo ...", solo con los datos cargados.
export function identificacionResponsable() {
  const r = RESPONSABLE;
  return [r.titular, r.cuit && `CUIT ${r.cuit}`, r.domicilio && `con domicilio en ${r.domicilio}`, r.email && `correo ${r.email}`]
    .filter(Boolean)
    .join(", ");
}

// Páginas legales que se listan en el pie, bajo el título "Legales".
export const LEGALES = [
  { href: "/terminos", label: "Términos y condiciones" },
  { href: "/privacidad", label: "Política de privacidad" },
  { href: "/proteccion-de-datos", label: "Protección de datos personales" },
  { href: "/derecho-de-acceso", label: "Derecho de acceso" },
  { href: "/actualizacion-de-datos", label: "Actualización de datos" },
  { href: "/seguridad", label: "Seguridad de la información" },
  { href: "/legislacion", label: "Legislación" },
];

// Ventanilla Única Federal de reclamos de defensa del consumidor.
export const RECLAMOS_CONSUMIDOR = "https://autogestion.produccion.gob.ar/consumidores";
