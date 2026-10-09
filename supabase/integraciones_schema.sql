-- =====================================================================
-- SOMOS SETAS — Datos privados de cobros, envíos y mails (2026-10-05)
-- =====================================================================
-- Credenciales de Mercado Pago, Andreani y Brevo, más los datos del remitente
-- de los envíos. Se cargan en el panel (Configuración → Cobros y envíos) y los
-- leen las Edge Functions con la service role.
--
-- No van en ss_store.config porque esa fila la lee la tienda pública: un token
-- ahí lo vería cualquiera. Esta tabla tiene RLS sin políticas, o sea que ni el
-- anónimo ni un usuario logueado la pueden leer directo. El panel pasa por dos
-- funciones que exigen superadmin, y los secretos nunca vuelven completos al
-- navegador: solo se informa si están cargados y sus últimos 4 caracteres.
--
-- Idempotente: se puede correr más de una vez.
-- =====================================================================

create table if not exists public.ss_integraciones (
  clave           text primary key,
  valor           text not null,
  actualizado     timestamptz not null default now(),
  actualizado_por text
);

alter table public.ss_integraciones enable row level security;
revoke all on table public.ss_integraciones from anon, authenticated;
grant select on table public.ss_integraciones to service_role;

-- Las claves que se aceptan, y cuáles son secretas (no se devuelven nunca).
create or replace function public.ss_integraciones_claves()
returns table (clave text, secreto boolean)
language sql
immutable
as $$
  values
    -- Mercado Pago
    ('mp_access_token', true), ('mp_webhook_secret', true), ('mp_descriptor', false),
    ('mp_public_key', false),  -- pública por diseño: la usa el formulario de tarjeta de la tienda
    -- Andreani: cuenta PyME (Credencial ID de pymes.andreani.com → Integraciones → WooCommerce)
    ('andreani_credencial', true),
    ('andreani_auto', false),  -- "si": crear el envío solo cuando se confirma el pago
    -- Andreani: API corporativa (cuentas con contrato; hoy sin uso)
    ('andreani_usuario', false), ('andreani_password', true), ('andreani_cliente', false),
    ('andreani_contrato_sucursal', false), ('andreani_contrato_domicilio', false),
    ('andreani_entorno', false), ('andreani_despacho', false), ('andreani_sucursal_origen', false),
    -- Andreani: remitente (origen de los envíos)
    ('rem_nombre', false), ('rem_cuit', false), ('rem_email', false), ('rem_telefono', false),
    ('rem_calle', false), ('rem_numero', false), ('rem_piso', false),
    ('rem_localidad', false), ('rem_provincia', false), ('rem_cp', false),
    -- Embalaje estándar
    ('caja_peso_g', false), ('caja_alto_cm', false), ('caja_ancho_cm', false), ('caja_largo_cm', false),
    -- Mails (Brevo)
    ('brevo_api_key', true), ('mail_from', false), ('mail_from_name', false), ('mail_reply_to', false)
$$;

-- Estado para el panel: los datos comunes completos, los secretos enmascarados.
create or replace function public.ss_integraciones_estado()
returns jsonb
language plpgsql
security definer
stable
set search_path = public
as $$
declare
  out jsonb := '{}'::jsonb;
  r record;
begin
  if not public.ss_is_superadmin() then
    raise exception 'Solo un superadmin puede ver estos datos.' using errcode = '42501';
  end if;
  for r in
    select i.clave, i.valor, i.actualizado, i.actualizado_por, k.secreto
    from public.ss_integraciones i
    join public.ss_integraciones_claves() k on k.clave = i.clave
  loop
    out := out || jsonb_build_object(r.clave, jsonb_build_object(
      'valor',   case when r.secreto then null else r.valor end,
      'fin',     case when r.secreto and length(r.valor) >= 12 then right(r.valor, 4) end,
      'secreto', r.secreto,
      'actualizado', r.actualizado,
      'actualizado_por', r.actualizado_por
    ));
  end loop;
  return out;
end;
$$;

-- Guardar: { clave: valor }. Valor vacío o null borra la clave.
create or replace function public.ss_integraciones_guardar(cambios jsonb)
returns jsonb
language plpgsql
security definer
volatile
set search_path = public
as $$
declare
  k text;
  v text;
  quien text := lower(auth.jwt() ->> 'email');
begin
  if not public.ss_is_superadmin() then
    raise exception 'Solo un superadmin puede cambiar estos datos.' using errcode = '42501';
  end if;
  if jsonb_typeof(cambios) is distinct from 'object' then
    raise exception 'Formato inválido.' using errcode = '22023';
  end if;
  for k, v in select key, nullif(btrim(value #>> '{}'), '') from jsonb_each(cambios) loop
    if not exists (select 1 from public.ss_integraciones_claves() c where c.clave = k) then
      raise exception 'Dato desconocido: %', k using errcode = '22023';
    end if;
    if v is null then
      delete from public.ss_integraciones where clave = k;
    elsif length(v) > 2000 then
      raise exception 'El valor de % es demasiado largo.', k using errcode = '22023';
    else
      insert into public.ss_integraciones (clave, valor, actualizado, actualizado_por)
      values (k, v, now(), quien)
      on conflict (clave) do update
        set valor = excluded.valor, actualizado = excluded.actualizado, actualizado_por = excluded.actualizado_por;
    end if;
  end loop;
  return public.ss_integraciones_estado();
end;
$$;

revoke all on function public.ss_integraciones_estado() from public;
revoke all on function public.ss_integraciones_guardar(jsonb) from public;
grant execute on function public.ss_integraciones_estado() to authenticated;
grant execute on function public.ss_integraciones_guardar(jsonb) to authenticated;
