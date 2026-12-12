// Planes de Radar. Precios finales en pesos, IVA incluido.
// Los límites son por mes y se van a usar también para controlar el uso de cada cuenta.
export type Plan = {
  id: "suelto" | "basico" | "pro" | "empresa";
  nombre: string;
  precio: number;
  mensual: boolean;
  consultas: number;
  informesIA: number;
  comex: "ficha" | "completo";
  usuarios: number;
  nota: string;
  destacado?: boolean;
};

export const PLANES: Plan[] = [
  { id: "suelto", nombre: "Informe suelto", precio: 6900, mensual: false, consultas: 1, informesIA: 0, comex: "ficha", usuarios: 1,
    nota: "Un informe completo de un CUIT, sin suscripción." },
  { id: "basico", nombre: "Plan Básico", precio: 29900, mensual: true, consultas: 50, informesIA: 10, comex: "ficha", usuarios: 1,
    nota: "Para controlar clientes y proveedores." },
  { id: "pro", nombre: "Plan Pro", precio: 59900, mensual: true, consultas: 300, informesIA: 50, comex: "completo", usuarios: 2,
    nota: "Todo Radar, con búsqueda de comercio exterior.", destacado: true },
  { id: "empresa", nombre: "Plan Empresa", precio: 149900, mensual: true, consultas: 2000, informesIA: 300, comex: "completo", usuarios: 5,
    nota: "Para equipos de crédito y compras." },
];

// Pack de consultas extra, sin cambiar de plan.
export const PACK_EXTRA = { consultas: 100, precio: 14900 };
export const DIAS_PRUEBA = 15;

// Informe con IA: poner en false para sacarlo de los planes y de la página de inicio.
export const MOSTRAR_IA = true;

export const pesos = (n: number) => `$${n.toLocaleString("es-AR")}`;
