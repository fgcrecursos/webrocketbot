-- =====================================================================
-- SOMOS SETAS — Cambios entre medios de cobro (2026-10-29)
-- =====================================================================
-- Facturación → "Cambios entre medios". Cuando se cambia efectivo de cobros
-- por plata digital (o al revés), el total que entró no cambia, pero sí cuánto
-- queda en cada medio. Cada cambio se guarda acá y el resumen del período lo
-- descuenta del medio de origen y lo suma al de destino, por la fecha del cambio.
--
-- No se borran: un cambio mal cargado se ANULA (queda quién, cuándo y por qué)
-- y deja de contar. Lo leen y escriben solo los usuarios activos del panel
-- (ss_users); un cliente de la tienda logueado no ve nada.
--
-- Idempotente: se puede correr más de una vez. No toca ninguna otra tabla.
-- =====================================================================

create table if not exists public.ss_cambios_medio (
  id               uuid primary key default gen_random_uuid(),
  fecha            date not null,
  desde            text not null,
  hacia            text not null,
  monto            numeric(14,2) not null,
  notas            text not null default '',
  registrado_por   text not null default '',
  created_at       timestamptz not null default now(),
  anulado_ts       timestamptz,
  anulado_por      text,
  anulado_motivo   text,
  constraint ss_cambios_medio_monto_ok  check (monto > 0),
  constraint ss_cambios_medio_medios_ok check (desde <> hacia
    and desde in ('Efectivo', 'Transferencia', 'Mercado Pago')
    and hacia in ('Efectivo', 'Transferencia', 'Mercado Pago'))
);

create index if not exists ss_cambios_medio_fecha_idx on public.ss_cambios_medio (fecha);

-- ¿El que consulta es un usuario activo del panel? SECURITY DEFINER para leer
-- ss_users sin depender de su propia RLS.
create or replace function public.ss_es_usuario_panel()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.ss_users u
    where u.email = lower(auth.jwt() ->> 'email')
      and u.activo
  );
$$;

revoke all on function public.ss_es_usuario_panel() from public;
grant execute on function public.ss_es_usuario_panel() to authenticated;

alter table public.ss_cambios_medio enable row level security;
revoke all on table public.ss_cambios_medio from anon;
grant select, insert, update on table public.ss_cambios_medio to authenticated;

drop policy if exists "ss_cambios_medio lectura panel" on public.ss_cambios_medio;
create policy "ss_cambios_medio lectura panel"
  on public.ss_cambios_medio for select
  to authenticated
  using (public.ss_es_usuario_panel());

drop policy if exists "ss_cambios_medio alta panel" on public.ss_cambios_medio;
create policy "ss_cambios_medio alta panel"
  on public.ss_cambios_medio for insert
  to authenticated
  with check (public.ss_es_usuario_panel() and anulado_ts is null);

-- Solo para anular: no hay política de borrado.
drop policy if exists "ss_cambios_medio anular panel" on public.ss_cambios_medio;
create policy "ss_cambios_medio anular panel"
  on public.ss_cambios_medio for update
  to authenticated
  using (public.ss_es_usuario_panel())
  with check (public.ss_es_usuario_panel());

-- Un cambio no se edita: lo único que se puede hacer es anularlo, una vez.
create or replace function public.ss_cambios_medio_solo_anular()
returns trigger language plpgsql as $$
begin
  if old.anulado_ts is not null then
    raise exception 'Este cambio ya está anulado.' using errcode = '23514';
  end if;
  if new.fecha is distinct from old.fecha or new.desde is distinct from old.desde
     or new.hacia is distinct from old.hacia or new.monto is distinct from old.monto
     or new.notas is distinct from old.notas or new.registrado_por is distinct from old.registrado_por
     or new.created_at is distinct from old.created_at then
    raise exception 'Un cambio entre medios no se edita: anulalo y cargalo de nuevo.' using errcode = '23514';
  end if;
  if new.anulado_ts is null then
    raise exception 'Solo se puede anular el cambio.' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists ss_cambios_medio_solo_anular_trg on public.ss_cambios_medio;
create trigger ss_cambios_medio_solo_anular_trg
  before update on public.ss_cambios_medio
  for each row execute function public.ss_cambios_medio_solo_anular();

-- En vivo, igual que los pedidos: si alguien carga un cambio en otra
-- computadora, el resumen se actualiza solo.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'ss_cambios_medio'
  ) then
    alter publication supabase_realtime add table public.ss_cambios_medio;
  end if;
end $$;

-- Control: tiene que devolver la tabla vacía (0) y la publicación.
select count(*) as cambios_cargados from public.ss_cambios_medio;
select pubname, tablename from pg_publication_tables where tablename = 'ss_cambios_medio';
