-- Somos Setas — corrige la presentación del Aceite de Cannabis
--
-- La etiqueta decía "30ml en gotas — 60 ml": dos volúmenes distintos en el mismo
-- texto. Quedó así al correr update_catalogo_2026-08-10.sql.
--
-- El volumen correcto es 30 ml: en el inventario ACE-01 "Cannabis Medicinal" está
-- cargado como "Frasco 30cc", igual que los otros cinco aceites (ACE-02/03/05/06/07),
-- que en la tienda se muestran como "Frasco gotero — 30 ml". Se unifica con ellos.
--
-- Correr en el SQL Editor de Supabase. Es idempotente.

update ss_store
set products = (
  select jsonb_agg(
    case elem->>'id'
      when 'aceite-de-cannabis'
        then elem || '{"presentations":[{"id":"gotas","label":"Frasco gotero — 30 ml","price":18000,"priceMayorista":12600}]}'::jsonb
      else elem
    end
  )
  from jsonb_array_elements(products) as elem
)
where id = 1;

-- Control: debe devolver "Frasco gotero — 30 ml"
select elem->'presentations'->0->>'label' as etiqueta
  from ss_store, jsonb_array_elements(products) as elem
 where id = 1 and elem->>'id' = 'aceite-de-cannabis';
