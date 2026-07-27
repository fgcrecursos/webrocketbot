-- =====================================================================
-- SOMOS SETAS — Tabla de usuarios del panel (roles y permisos)
-- ---------------------------------------------------------------------
-- Ejecutar UNA vez en el SQL Editor de Supabase.
--
-- La autenticación sigue siendo de Supabase Auth (auth.users). Esta tabla
-- solo guarda QUÉ puede hacer cada email dentro del panel.
--
-- Se puede ejecutar tal cual: los dos accesos totales ya están cargados al final.
-- =====================================================================

create table if not exists public.ss_users (
  email      text primary key,
  nombre     text,
  rol        text not null default 'lectura',
  permisos   jsonb not null default '[]'::jsonb,
  activo     boolean not null default true,
  notas      text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- El email siempre en minúsculas: es la clave con la que se busca al entrar.
create or replace function public.ss_users_normalize()
returns trigger language plpgsql as $$
begin
  new.email := lower(trim(new.email));
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists ss_users_normalize_trg on public.ss_users;
create trigger ss_users_normalize_trg
  before insert or update on public.ss_users
  for each row execute function public.ss_users_normalize();

-- ---------------------------------------------------------------------
-- ¿El que consulta es superadmin?
-- SECURITY DEFINER para que la política de ss_users pueda leer ss_users sin
-- caer en la recursión infinita de RLS.
-- ---------------------------------------------------------------------
create or replace function public.ss_is_superadmin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.ss_users u
    where u.email = lower(auth.jwt() ->> 'email')
      and u.rol = 'superadmin'
      and u.activo
  );
$$;

revoke all on function public.ss_is_superadmin() from public;
grant execute on function public.ss_is_superadmin() to authenticated;

-- ---------------------------------------------------------------------
-- RLS: cualquier usuario logueado LEE la tabla (necesita conocer sus propios
-- permisos y, si gestiona usuarios, ver la lista). Solo los superadmin
-- escriben. El anónimo no ve nada.
-- ---------------------------------------------------------------------
alter table public.ss_users enable row level security;

drop policy if exists "ss_users lectura autenticada" on public.ss_users;
create policy "ss_users lectura autenticada"
  on public.ss_users for select
  to authenticated
  using (true);

drop policy if exists "ss_users alta superadmin"  on public.ss_users;
create policy "ss_users alta superadmin"
  on public.ss_users for insert
  to authenticated
  with check (public.ss_is_superadmin());

drop policy if exists "ss_users edicion superadmin" on public.ss_users;
create policy "ss_users edicion superadmin"
  on public.ss_users for update
  to authenticated
  using (public.ss_is_superadmin())
  with check (public.ss_is_superadmin());

-- Un superadmin no puede borrar a otro superadmin (regla del negocio,
-- aplicada también en el panel).
drop policy if exists "ss_users baja superadmin" on public.ss_users;
create policy "ss_users baja superadmin"
  on public.ss_users for delete
  to authenticated
  using (public.ss_is_superadmin() and rol <> 'superadmin');

-- ---------------------------------------------------------------------
-- Semilla: los dos accesos totales.
-- ---------------------------------------------------------------------
insert into public.ss_users (email, nombre, rol, permisos, activo) values
  ('fngc279@gmail.com',             'Franco',     'superadmin', '[]'::jsonb, true),
  ('juan.santi@somossetas.com.ar',  'Juan Santi', 'superadmin', '[]'::jsonb, true)
on conflict (email) do update
  set nombre = excluded.nombre,
      rol    = 'superadmin',
      activo = true;
