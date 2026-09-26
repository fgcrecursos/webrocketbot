-- =====================================================================
-- Somos Setas — Lista de precios "LISTA MAYORISTA 10.09.26rev1" (26-09-2026)
-- =====================================================================
-- Se cruzó la lista nueva contra el catálogo vivo (ss_store, rev 52) y
-- solo cambian 8 presentaciones; el resto de la lista ya estaba cargado
-- con estos mismos precios.
--
--   Melena de León   entera deshidratada 1 kg   90.000 / 63.000 -> 100.000 / 70.000
--   Tremella         entera deshidratada 1 kg   90.000 / 63.000 -> 100.000 / 70.000
--   Cordyceps        entero deshidratado 1 kg  105.000 / 84.000 -> 105.000 / 73.500
--   Shiitake         laminado 1 kg              84.900 / 59.430 ->  88.600 / 62.020
--   Shiitake         entero 1 kg                82.500 / 57.750 ->  88.600 / 62.020
--   Tremella         gel base 250 g             22.999 / 23.000 ->  23.000 / 23.000
--   Bicarbonato      500 g                       9.500 /  6.650 ->   6.000 /  4.200
--   Bicarbonato      1 kg                       18.000 / 12.600 ->  12.000 /  8.400
--
-- (precio = SUGERIDO/MENOR · priceMayorista = MAYORISTA)
--
-- Es quirúrgico: toca solo `price` y `priceMayorista` de esas 8
-- presentaciones; no reescribe el resto de la ficha. Avanza `rev`, así
-- una pestaña abierta con una copia vieja del catálogo se entera en vez
-- de pisarlo (ver fix_concurrencia_ss_store_2026-09-02.sql).
--
-- Guard: si alguna de esas presentaciones no tiene ni el precio viejo ni
-- el nuevo (alguien la editó desde el panel entremedio, o la borró), el
-- script se corta sin cambiar nada y dice cuál. Idempotente.
-- =====================================================================

begin;

create temp table _cambios (
  prod text, pres text,
  precio_viejo int, may_viejo int,
  precio int, may int
) on commit drop;

insert into _cambios values
  ('melena-de-leon',    'desh-1kg',      90000, 63000, 100000, 70000),
  ('tremella',          'desh-1kg',      90000, 63000, 100000, 70000),
  ('cordyceps',         'desh-1kg',     105000, 84000, 105000, 73500),
  ('shiitake',          'laminado-1kg',  84900, 59430,  88600, 62020),
  ('shiitake',          'entero-1kg',    82500, 57750,  88600, 62020),
  ('tremella',          'gel250',        22999, 23000,  23000, 23000),
  ('polvo-bicarbonato', '500g',           9500,  6650,   6000,  4200),
  ('polvo-bicarbonato', '1kg',           18000, 12600,  12000,  8400);

do $$
declare faltan text;
begin
  select string_agg(c.prod || ' / ' || c.pres, ', ') into faltan
  from _cambios c
  where not exists (
    select 1
    from ss_store s,
         jsonb_array_elements(s.products) p,
         jsonb_array_elements(p->'presentations') r
    where s.id = 1
      and p->>'id' = c.prod
      and r->>'id' = c.pres
      and (   ((r->>'price')::numeric = c.precio_viejo and (r->>'priceMayorista')::numeric = c.may_viejo)
           or ((r->>'price')::numeric = c.precio       and (r->>'priceMayorista')::numeric = c.may))
  );
  if faltan is not null then
    raise exception 'Estas presentaciones cambiaron desde el 26/09 o no existen, revisarlas antes de correr: %', faltan;
  end if;
end $$;

update ss_store
set products = (
      select jsonb_agg(
               case
                 when exists (select 1 from _cambios c where c.prod = p->>'id') then
                   p || jsonb_build_object('presentations', (
                     select jsonb_agg(
                              case when c.prod is null then r
                                   else r || jsonb_build_object('price', c.precio, 'priceMayorista', c.may)
                              end
                              order by ro)
                     from jsonb_array_elements(p->'presentations') with ordinality x(r, ro)
                     left join _cambios c on c.prod = p->>'id' and c.pres = r->>'id'
                   ))
                 else p
               end
               order by po)
      from jsonb_array_elements(ss_store.products) with ordinality y(p, po)
    ),
    rev = rev + 1,
    updated_at = now()
where id = 1;

commit;

-- Verificación: tienen que salir las 8 filas con el precio nuevo.
--   select p->>'name' as producto, r->>'label' as presentacion,
--          r->>'price' as precio, r->>'priceMayorista' as mayorista
--   from ss_store, jsonb_array_elements(products) p, jsonb_array_elements(p->'presentations') r
--   where id = 1 and (p->>'id', r->>'id') in (
--     ('melena-de-leon','desh-1kg'), ('tremella','desh-1kg'), ('cordyceps','desh-1kg'),
--     ('shiitake','laminado-1kg'), ('shiitake','entero-1kg'), ('tremella','gel250'),
--     ('polvo-bicarbonato','500g'), ('polvo-bicarbonato','1kg'));
