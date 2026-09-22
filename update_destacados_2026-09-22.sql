-- =====================================================================
-- Destacados de la home — Somos Setas (22-09-2026)
-- =====================================================================
-- Correccion pedida por el cliente: habia 45 de 60 productos marcados como
-- "Destacado", asi que el cartelito aparecia en casi todas las fichas del
-- catalogo y la home simplemente mostraba los primeros 4 de esa lista.
--
-- Quedan destacados solo los 5 hongos insignia:
--   melena-de-leon · reishi · cordyceps · chaga · tremella-plus
-- Al resto se le apaga el flag (featured = false).
--
-- Es quirurgico: toca UNICAMENTE la clave "featured" de cada producto, no
-- reescribe el resto de la ficha ni los precios. Y avanza `rev`, asi cualquier
-- pestania abierta con una copia vieja del catalogo se entera del cambio en
-- lugar de pisarlo (ver fix_concurrencia_ss_store_2026-09-02.sql).
--
-- Idempotente: se puede correr mas de una vez.
-- =====================================================================

UPDATE ss_store
SET products = (
      SELECT jsonb_agg(
               elem || jsonb_build_object(
                 'featured',
                 (elem->>'id') IN (
                   'melena-de-leon',
                   'reishi',
                   'cordyceps',
                   'chaga',
                   'tremella-plus'
                 )
               )
               ORDER BY ord
             )
      FROM jsonb_array_elements(ss_store.products) WITH ORDINALITY AS t(elem, ord)
    ),
    rev = rev + 1,
    updated_at = now()
WHERE id = 1;

-- Verificacion: tienen que salir exactamente estos 5.
--   SELECT elem->>'id', elem->>'name'
--   FROM ss_store, jsonb_array_elements(products) elem
--   WHERE id = 1 AND (elem->>'featured')::boolean;
