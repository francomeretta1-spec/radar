-- Radar: control de uso por cliente.
-- Pegar entero en Supabase > SQL Editor > New query > Run. Se puede correr más de una vez.

-- 1) Registro de cada consulta / informe con IA.
create table if not exists public.uso (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  tipo text not null check (tipo in ('consulta', 'informe_ia')),
  cuit text,
  created_at timestamptz not null default now()
);
create index if not exists uso_user_tipo_fecha on public.uso (user_id, tipo, created_at);

alter table public.uso enable row level security;

-- Cada usuario puede ver y agregar SOLO sus propias filas.
-- No hay permiso de borrar ni modificar: nadie puede "resetear" su contador.
drop policy if exists "uso: ver propio" on public.uso;
create policy "uso: ver propio" on public.uso
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "uso: agregar propio" on public.uso;
create policy "uso: agregar propio" on public.uso
  for insert to authenticated with check (user_id = auth.uid());

-- 2) Límite propio por cliente (opcional). Si un usuario no tiene fila acá,
--    se usan los límites de las variables de entorno de Vercel
--    (RADAR_LIMITE_CONSULTAS, por defecto 300; RADAR_LIMITE_INFORMES_IA, por defecto 50).
create table if not exists public.limites_clientes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  cliente text,                    -- nombre del cliente, para que lo reconozcas vos
  limite_consultas int,            -- vacío = usar el valor por defecto
  limite_informes_ia int,          -- vacío = usar el valor por defecto
  activo boolean not null default true,  -- false = cuenta suspendida
  updated_at timestamptz not null default now()
);

alter table public.limites_clientes enable row level security;

-- El usuario solo puede LEER su propio límite; los cambios los hacés vos
-- desde el Table Editor de Supabase (que no pasa por estos permisos).
drop policy if exists "limites: ver propio" on public.limites_clientes;
create policy "limites: ver propio" on public.limites_clientes
  for select to authenticated using (user_id = auth.uid());

-- 3) Vista para que veas el uso del mes de cada cliente (solo desde el panel de Supabase).
create or replace view public.uso_del_mes
with (security_invoker = true) as
select
  u.email,
  l.cliente,
  count(*) filter (where x.tipo = 'consulta')   as consultas,
  count(*) filter (where x.tipo = 'informe_ia') as informes_ia
from public.uso x
join auth.users u on u.id = x.user_id
left join public.limites_clientes l on l.user_id = x.user_id
where x.created_at >= date_trunc('month', now() at time zone 'America/Argentina/Buenos_Aires') at time zone 'America/Argentina/Buenos_Aires'
group by u.email, l.cliente
order by consultas desc;

revoke all on public.uso_del_mes from anon, authenticated;
