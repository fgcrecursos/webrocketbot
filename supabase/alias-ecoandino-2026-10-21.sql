-- Alias de transferencia: SOMOS.SETAS -> ECOANDINO (21/10/2026).
-- Es el alias que la tienda le muestra a la clienta al pagar por transferencia.
-- Toca solo ese campo y suma rev para que las pestañas abiertas relean.
-- Alternativa sin SQL: panel -> Configuración -> Datos para transferencias -> Alias.
update ss_store
set config = jsonb_set(config, '{transferAlias}', '"ECOANDINO"'),
    rev = rev + 1,
    updated_at = now()
where id = 1
returning rev, config->>'transferAlias' as alias;
