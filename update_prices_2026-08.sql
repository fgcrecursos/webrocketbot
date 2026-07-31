-- Actualizacion de precios Somos Setas — LISTA 01-08-2026
-- Minorista = columna SUGERIDO/MENOR · priceMayorista = columna MAYORISTA (se usa en los remitos)
UPDATE ss_store
SET products = (
  SELECT jsonb_agg(
    CASE (elem->>'id')
      WHEN 'melena-de-leon' THEN elem || '{"presentations":[{"id":"gotas","label":"Extracto en gotas — 60 ml","price":22000,"priceMayorista":15400},{"id":"polvo","label":"Polvo micronizado — 30 gr","price":25000,"priceMayorista":17500},{"id":"caps","label":"Cápsulas — 60u × 500 mg","price":27000,"priceMayorista":18900},{"id":"desh","label":"Setas enteras deshidratadas — Doy pack","price":13900,"priceMayorista":9730}]}'::jsonb
      WHEN 'cordyceps' THEN elem || '{"presentations":[{"id":"gotas","label":"Extracto en gotas — 60 ml","price":22000,"priceMayorista":15400},{"id":"polvo","label":"Polvo micronizado — 30 gr","price":25000,"priceMayorista":17500},{"id":"caps","label":"Cápsulas — 60u × 500 mg","price":27000,"priceMayorista":18900},{"id":"desh","label":"Setas enteras deshidratadas — Doy pack","price":26400,"priceMayorista":18480}]}'::jsonb
      WHEN 'maitake' THEN elem || '{"presentations":[{"id":"gotas","label":"Extracto en gotas — 60 ml","price":22000,"priceMayorista":15400},{"id":"polvo","label":"Polvo micronizado — 30 gr","price":25000,"priceMayorista":17500},{"id":"caps","label":"Cápsulas — 60u × 500 mg","price":27000,"priceMayorista":18900},{"id":"desh","label":"Setas enteras deshidratadas — Doy pack","price":18000,"priceMayorista":12600}]}'::jsonb
      WHEN 'reishi' THEN elem || '{"presentations":[{"id":"gotas","label":"Extracto en gotas — 60 ml","price":22000,"priceMayorista":15400},{"id":"polvo","label":"Polvo micronizado — 30 gr","price":25000,"priceMayorista":17500},{"id":"caps","label":"Cápsulas — 60u × 500 mg","price":27000,"priceMayorista":18900}]}'::jsonb
      WHEN 'ashwagandha' THEN elem || '{"presentations":[{"id":"gotas","label":"Extracto en gotas — 60 ml","price":22000,"priceMayorista":15400},{"id":"polvo","label":"Polvo micronizado — 30 gr","price":25000,"priceMayorista":17500},{"id":"caps","label":"Cápsulas — 60u × 500 mg","price":27000,"priceMayorista":18900}]}'::jsonb
      WHEN 'tremella' THEN elem || '{"presentations":[{"id":"gotas","label":"Extracto en gotas — 60 ml","price":22000,"priceMayorista":15400},{"id":"polvo","label":"Polvo micronizado — 30 gr","price":25000,"priceMayorista":17500},{"id":"caps","label":"Cápsulas — 60u × 500 mg","price":27000,"priceMayorista":18900},{"id":"gel500","label":"Gel base — 500 g","price":22500},{"id":"gel1k","label":"Gel base — 1 kg","price":39000}]}'::jsonb
      WHEN 'shiitake' THEN elem || '{"presentations":[{"id":"gotas","label":"Extracto en gotas — 60 ml","price":22000,"priceMayorista":15400},{"id":"polvo","label":"Polvo micronizado — 30 gr","price":25000,"priceMayorista":17500},{"id":"caps","label":"Cápsulas — 60u × 500 mg","price":27000,"priceMayorista":18900},{"id":"desh","label":"Setas enteras y laminadas deshidratadas — Doy pack","price":9000,"priceMayorista":6300}]}'::jsonb
      WHEN 'cola-de-pavo' THEN elem || '{"presentations":[{"id":"gotas","label":"Extracto en gotas — 60 ml","price":22000,"priceMayorista":15400},{"id":"polvo","label":"Polvo micronizado — 30 gr","price":25000,"priceMayorista":17500},{"id":"caps","label":"Cápsulas — 60u × 500 mg","price":27000,"priceMayorista":18900}]}'::jsonb
      WHEN 'rhodiola-rosea' THEN elem || '{"presentations":[{"id":"gotas","label":"Extracto en gotas — 60 ml","price":22000,"priceMayorista":15400},{"id":"polvo","label":"Polvo micronizado — 30 gr","price":25000,"priceMayorista":17500},{"id":"caps","label":"Cápsulas — 60u × 500 mg","price":27000,"priceMayorista":18900}]}'::jsonb
      WHEN 'schisandra' THEN elem || '{"presentations":[{"id":"gotas","label":"Extracto en gotas — 60 ml","price":22000,"priceMayorista":15400},{"id":"polvo","label":"Polvo micronizado — 30 gr","price":25000,"priceMayorista":17500},{"id":"caps","label":"Cápsulas — 60u × 500 mg","price":27000,"priceMayorista":18900}]}'::jsonb
      WHEN 'chaga' THEN elem || '{"presentations":[{"id":"gotas","label":"Extracto en gotas — 60 ml","price":22000,"priceMayorista":15400},{"id":"polvo","label":"Polvo micronizado — 30 gr","price":25000,"priceMayorista":17500},{"id":"caps","label":"Cápsulas — 60u × 500 mg","price":27000,"priceMayorista":18900}]}'::jsonb
      WHEN 'melena-reishi' THEN elem || '{"presentations":[{"id":"gotas","label":"Extracto en gotas — 60 ml","price":22000,"priceMayorista":15400},{"id":"polvo","label":"Polvo micronizado — 30 gr","price":25000,"priceMayorista":17500},{"id":"caps","label":"Cápsulas — 60u × 500 mg","price":27000,"priceMayorista":18900}]}'::jsonb
      WHEN 'melena-ashwagandha' THEN elem || '{"presentations":[{"id":"gotas","label":"Extracto en gotas — 60 ml","price":22000,"priceMayorista":15400},{"id":"polvo","label":"Polvo micronizado — 30 gr","price":25000,"priceMayorista":17500},{"id":"caps","label":"Cápsulas — 60u × 500 mg","price":27000,"priceMayorista":18900}]}'::jsonb
      WHEN 'melena-cordyceps' THEN elem || '{"presentations":[{"id":"gotas","label":"Extracto en gotas — 60 ml","price":22000,"priceMayorista":15400},{"id":"polvo","label":"Polvo micronizado — 30 gr","price":25000,"priceMayorista":17500},{"id":"caps","label":"Cápsulas — 60u × 500 mg","price":27000,"priceMayorista":18900}]}'::jsonb
      WHEN 'aceite-menta' THEN elem || '{"presentations":[{"id":"10ml","label":"Frasco gotero — 10 ml","price":12000,"priceMayorista":8400}]}'::jsonb
      WHEN 'aceite-lavanda' THEN elem || '{"presentations":[{"id":"10ml","label":"Frasco gotero — 10 ml","price":12000,"priceMayorista":8400}]}'::jsonb
      WHEN 'aceite-oregano' THEN elem || '{"presentations":[{"id":"10ml","label":"Frasco gotero — 10 ml","price":12000,"priceMayorista":8400}]}'::jsonb
      WHEN 'aceite-curcuma' THEN elem || '{"presentations":[{"id":"10ml","label":"Frasco gotero — 10 ml","price":12000,"priceMayorista":8400}]}'::jsonb
      WHEN 'aceite-hibiscus' THEN elem || '{"presentations":[{"id":"10ml","label":"Frasco gotero — 10 ml","price":12000,"priceMayorista":8400}]}'::jsonb
      WHEN 'aceite-clavo' THEN elem || '{"presentations":[{"id":"10ml","label":"Frasco gotero — 10 ml","price":12000,"priceMayorista":8400}]}'::jsonb
      WHEN 'caps-ajo-vitc' THEN elem || '{"presentations":[{"id":"60","label":"60 cápsulas × 500 mg","price":9300,"priceMayorista":6510}]}'::jsonb
      WHEN 'caps-curcuma' THEN elem || '{"presentations":[{"id":"60","label":"60 cápsulas × 500 mg","price":10500,"priceMayorista":7350}]}'::jsonb
      WHEN 'caps-colageno-plus' THEN elem || '{"presentations":[{"id":"60","label":"60 cápsulas × 500 mg","price":27000,"priceMayorista":18900}]}'::jsonb
      WHEN 'caps-colageno-hidrolizado' THEN elem || '{"presentations":[{"id":"60","label":"60 cápsulas × 500 mg","price":12700,"priceMayorista":8890}]}'::jsonb
      WHEN 'caps-vitc' THEN elem || '{"presentations":[{"id":"60","label":"60 cápsulas × 500 mg","price":11400,"priceMayorista":7980}]}'::jsonb
      WHEN 'caps-hibiscus' THEN elem || '{"presentations":[{"id":"60","label":"60 cápsulas × 500 mg","price":13500,"priceMayorista":9450}]}'::jsonb
      WHEN 'caps-cardo-mariano' THEN elem || '{"presentations":[{"id":"60","label":"60 cápsulas × 500 mg","price":13000,"priceMayorista":9100}]}'::jsonb
      WHEN 'caps-cartilago-tiburon' THEN elem || '{"presentations":[{"id":"60","label":"60 cápsulas × 500 mg","price":15500,"priceMayorista":10850}]}'::jsonb
      WHEN 'caps-triple-mag' THEN elem || '{"presentations":[{"id":"60","label":"60 cápsulas × 500 mg","price":16500,"priceMayorista":11550}]}'::jsonb
      WHEN 'caps-mag-potasio' THEN elem || '{"presentations":[{"id":"60","label":"60 cápsulas × 500 mg","price":13000,"priceMayorista":9100}]}'::jsonb
      WHEN 'caps-citrato-potasio' THEN elem || '{"presentations":[{"id":"60","label":"60 cápsulas × 500 mg","price":13500,"priceMayorista":9450}]}'::jsonb
      WHEN 'caps-citrato-mag' THEN elem || '{"presentations":[{"id":"60","label":"60 cápsulas × 500 mg","price":14000,"priceMayorista":9800}]}'::jsonb
      WHEN 'caps-glicinato-mag' THEN elem || '{"presentations":[{"id":"60","label":"60 cápsulas × 500 mg","price":16800,"priceMayorista":11760}]}'::jsonb
      WHEN 'caps-malato-mag' THEN elem || '{"presentations":[{"id":"60","label":"60 cápsulas × 500 mg","price":15860,"priceMayorista":11102}]}'::jsonb
      WHEN 'polvo-vitc' THEN elem || '{"presentations":[{"id":"100g","label":"Envase 100 g","price":9900}]}'::jsonb
      WHEN 'polvo-malato-mag' THEN elem || '{"presentations":[{"id":"100g","label":"Envase 100 g","price":19300,"priceMayorista":13700}]}'::jsonb
      WHEN 'polvo-citrato-potasio' THEN elem || '{"presentations":[{"id":"100g","label":"Envase 100 g","price":11400,"priceMayorista":7980}]}'::jsonb
      WHEN 'polvo-citrato-mag' THEN elem || '{"presentations":[{"id":"100g","label":"Envase 100 g","price":11600,"priceMayorista":8120}]}'::jsonb
      WHEN 'polvo-glicinato-mag' THEN elem || '{"presentations":[{"id":"100g","label":"Envase 100 g","price":21700,"priceMayorista":15500}]}'::jsonb
      WHEN 'polvo-citrato-mag-potasio' THEN elem || '{"presentations":[{"id":"100g","label":"Envase 100 g","price":12500,"priceMayorista":9000}]}'::jsonb
      WHEN 'polvo-triple-mag' THEN elem || '{"presentations":[{"id":"100g","label":"Envase 100 g","price":24000,"priceMayorista":17000}]}'::jsonb
      WHEN 'caps-espirulina' THEN elem || '{"presentations":[{"id":"60","label":"60 cápsulas × 500 mg","price":12700,"priceMayorista":8890}]}'::jsonb
      WHEN 'caps-maca' THEN elem || '{"presentations":[{"id":"60","label":"60 cápsulas × 500 mg","price":12900,"priceMayorista":9030}]}'::jsonb
      WHEN 'caps-zeolita' THEN elem || '{"presentations":[{"id":"60","label":"60 cápsulas × 500 mg","price":13950,"priceMayorista":9765}]}'::jsonb
      ELSE elem
    END
  )
  FROM jsonb_array_elements(products) AS elem
)
WHERE id = 1;
