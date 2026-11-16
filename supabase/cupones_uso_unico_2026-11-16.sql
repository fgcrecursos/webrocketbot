-- =====================================================================
-- Cupones: el uso se descuenta al guardarse el pedido (16-11-2026)
-- ---------------------------------------------------------------------
-- Antes el uso lo sumaba el navegador de la clienta con increment_coupon_use()
-- DESPUÉS de guardar el pedido, y esa función no miraba el límite: un pedido
-- por transferencia o WhatsApp no se verificaba en el servidor y dos pedidos
-- simultáneos con el mismo código pasaban los dos.
--
-- Ahora un trigger en ss_orders, al insertarse un pedido con cupón:
--   1. bloquea el catálogo (ss_store id=1) para que no haya dos a la vez,
--   2. verifica el código (activo, fechas, usos, y si es "solo minorista",
--      que el pedido no tenga lista mayorista, descuento por monto ni
--      descuento por WhatsApp),
--   3. si sirve: suma el uso, avanza `rev` (para que el panel no lo pise) y
--      marca el pedido con cuponReservado = true (Mercado Pago lo usa para no
--      contar ese mismo uso como agotado),
--   4. si no sirve: rechaza el pedido con "Cupón X: motivo", que el checkout
--      muestra. Excepción: el pedido enviado por WhatsApp (canal = whatsapp)
--      ya salió a WhatsApp cuando se guarda, así que no se pierde: se guarda
--      sin contar el uso y con un aviso en las notas internas.
-- Los pedidos de prueba (data.prueba = true) no cuentan.
--
-- increment_coupon_use() queda vacía (las pestañas abiertas la siguen
-- llamando: si sumara, cada pedido contaría dos veces).
--
-- También marca los 5 códigos QUIZ como "solo minorista, no acumulable".
-- Idempotente: se puede correr más de una vez.
-- =====================================================================

create or replace function public.ss_reservar_cupon()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code   text := upper(nullif(trim(coalesce(new.data->>'couponCode', '')), ''));
  v_codes  jsonb;
  v_c      jsonb;
  v_idx    int;
  v_motivo text;
begin
  if v_code is null
     or coalesce(new.data->>'prueba', '') = 'true'
     or exists (select 1 from public.ss_orders where id = new.id) then
    return new;
  end if;

  select discount_codes into v_codes from public.ss_store where id = 1 for update;

  select e, (i - 1)::int into v_c, v_idx
    from jsonb_array_elements(coalesce(v_codes, '[]'::jsonb)) with ordinality as t(e, i)
   where upper(e->>'code') = v_code
   limit 1;

  if v_c is null then
    v_motivo := 'el código no existe';
  elsif coalesce(v_c->>'active', 'false') <> 'true' then
    v_motivo := 'el código no está activo';
  elsif nullif(v_c->>'startsAt', '') is not null and (v_c->>'startsAt')::timestamptz > now() then
    v_motivo := 'el código todavía no está vigente';
  elsif nullif(v_c->>'expiresAt', '') is not null and (v_c->>'expiresAt')::timestamptz < now() then
    v_motivo := 'el código expiró';
  elsif nullif(v_c->>'maxUses', '') is not null and (v_c->>'maxUses')::int > 0
        and coalesce(nullif(v_c->>'usedCount', '')::int, 0) >= (v_c->>'maxUses')::int then
    v_motivo := case when (v_c->>'maxUses')::int = 1 then 'ya fue utilizado' else 'alcanzó su límite de usos' end;
  elsif coalesce(v_c->>'soloMinorista', 'false') = 'true' and (
          coalesce(new.data->>'clientType', '') in ('mayorista', 'distribuidor')
          or coalesce(nullif(new.data->>'tierDiscAmt', '')::numeric, 0) > 0
          or coalesce(nullif(new.data->>'whatsappDescAmt', '')::numeric, 0) > 0) then
    v_motivo := 'solo vale a precio minorista y no se acumula con otras promociones';
  end if;

  if v_motivo is not null then
    if coalesce(new.data->>'canal', '') = 'whatsapp' then
      new.data := new.data || jsonb_build_object(
        'cuponRechazado', v_motivo,
        'adminNotes', trim(both e'\n' from coalesce(new.data->>'adminNotes', '') || e'\n' ||
          'Cupón ' || v_code || ' rechazado (' || v_motivo || '): el descuento del pedido no corresponde.'));
      return new;
    end if;
    raise exception 'Cupón %: %.', v_code, v_motivo using errcode = 'P0001', hint = 'ss_cupon';
  end if;

  update public.ss_store
     set discount_codes = jsonb_set(v_codes, array[v_idx::text, 'usedCount'],
                                    to_jsonb(coalesce(nullif(v_c->>'usedCount', '')::int, 0) + 1)),
         rev = rev + 1,
         updated_at = now()
   where id = 1;

  new.data := new.data || jsonb_build_object('cuponReservado', true);
  return new;
end;
$$;

drop trigger if exists ss_orders_reservar_cupon on public.ss_orders;
create trigger ss_orders_reservar_cupon
  before insert on public.ss_orders
  for each row execute function public.ss_reservar_cupon();

-- La vieja RPC no hace nada: el uso ya lo contó el trigger.
create or replace function public.increment_coupon_use(p_code text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  return;
end;
$$;

-- Los 5 códigos del quiz: solo precio minorista, no acumulables.
update public.ss_store
   set discount_codes = (
         select jsonb_agg(case when upper(e->>'code') in ('QUIZVICO10','QUIZSUSANA10','QUIZAGOS10','QUIZNICOLAS10','QUIZRODRIGO10')
                               then e || '{"soloMinorista": true}'::jsonb else e end order by i)
           from jsonb_array_elements(discount_codes) with ordinality as t(e, i)),
       rev = rev + 1,
       updated_at = now()
 where id = 1
   and exists (select 1 from jsonb_array_elements(discount_codes) e
                where upper(e->>'code') like 'QUIZ%' and coalesce(e->>'soloMinorista', 'false') <> 'true');

-- Verificación:
--   select e->>'code', e->>'usedCount', e->>'maxUses', e->>'soloMinorista'
--     from ss_store, jsonb_array_elements(discount_codes) e where id = 1;
--   select tgname from pg_trigger where tgname = 'ss_orders_reservar_cupon';
