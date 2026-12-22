-- Radar: solicitudes públicas de arrepentimiento, baja y datos personales.
-- Pegar entero en Supabase > SQL Editor > New query > Run. Se puede correr más de una vez.

create table if not exists public.solicitudes (
  id bigint generated always as identity primary key,
  codigo text not null unique,
  tipo text not null check (tipo in ('arrepentimiento', 'baja', 'datos')),
  motivo text check (motivo in ('acceso', 'consultas', 'rectificacion', 'supresion')),
  email text not null,
  nombre text not null,
  cuit text,
  detalle text,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'resuelta', 'rechazada')),
  created_at timestamptz not null default now()
);

alter table public.solicitudes enable row level security;

-- Cualquiera (con o sin sesión) puede CREAR una solicitud, pero nadie puede leerlas ni
-- cambiarlas desde el sitio. Las ves y las marcás como resueltas desde el Table Editor.
drop policy if exists "solicitudes: crear" on public.solicitudes;
create policy "solicitudes: crear" on public.solicitudes
  for insert to anon, authenticated with check (estado = 'pendiente');

-- Para responder "quién consultó mi CUIT": en el SQL Editor, cambiando el CUIT,
--   select u.email, x.created_at from public.uso x join auth.users u on u.id = x.user_id
--   where x.cuit = '20123456789' and x.created_at > now() - interval '6 months' order by x.created_at desc;
