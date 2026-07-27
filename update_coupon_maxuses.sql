-- Cambia el límite de usos (maxUses) del cupón SOMOS100 a 100
UPDATE ss_store
SET discount_codes = (
  SELECT jsonb_agg(
    CASE
      WHEN elem->>'code' = 'SOMOS100' THEN jsonb_set(elem, '{maxUses}', '100'::jsonb)
      ELSE elem
    END
  )
  FROM jsonb_array_elements(discount_codes) AS elem
)
WHERE id = 1;

-- Verificación
SELECT jsonb_path_query(discount_codes, '$[*] ? (@.code == "SOMOS100")') AS somos100
FROM ss_store WHERE id = 1;
