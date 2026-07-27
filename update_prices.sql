-- Actualizacion de precios Somos Setas 29/05/2026
UPDATE ss_store
SET products = (
  SELECT jsonb_agg(
    CASE (elem->>'id')
      WHEN 'melena-de-leon' THEN elem || '{"presentations": [{"id":"gotas","label":"Extracto en gotas — 60 ml","price":20720},{"id":"polvo","label":"Polvo micronizado — 30 gr","price":25060},{"id":"caps","label":"Cápsulas — 60u × 500 mg","price":26740},{"id":"desh","label":"Setas enteras deshidratadas — Doy pack","price":13440}]}'::jsonb
      WHEN 'cordyceps' THEN elem || '{"presentations": [{"id":"gotas","label":"Extracto en gotas — 60 ml","price":20720},{"id":"polvo","label":"Polvo micronizado — 30 gr","price":25060},{"id":"caps","label":"Cápsulas — 60u × 500 mg","price":26740},{"id":"desh","label":"Setas enteras deshidratadas — Doy pack","price":26460}]}'::jsonb
      WHEN 'maitake' THEN elem || '{"presentations": [{"id":"gotas","label":"Extracto en gotas — 60 ml","price":20720},{"id":"polvo","label":"Polvo micronizado — 30 gr","price":25060},{"id":"caps","label":"Cápsulas — 60u × 500 mg","price":26740},{"id":"desh","label":"Setas enteras deshidratadas — Doy pack","price":18060}]}'::jsonb
      WHEN 'reishi' THEN elem || '{"presentations": [{"id":"gotas","label":"Extracto en gotas — 60 ml","price":20720},{"id":"polvo","label":"Polvo micronizado — 30 gr","price":25060},{"id":"caps","label":"Cápsulas — 60u × 500 mg","price":26740}]}'::jsonb
      WHEN 'ashwagandha' THEN elem || '{"presentations": [{"id":"gotas","label":"Extracto en gotas — 60 ml","price":20720},{"id":"polvo","label":"Polvo micronizado — 30 gr","price":25060},{"id":"caps","label":"Cápsulas — 60u × 500 mg","price":26740}]}'::jsonb
      WHEN 'tremella' THEN elem || '{"presentations": [{"id":"gotas","label":"Extracto en gotas — 60 ml","price":20720},{"id":"polvo","label":"Polvo micronizado — 30 gr","price":25060},{"id":"caps","label":"Cápsulas — 60u × 500 mg","price":26740},{"id":"gel500","label":"Gel base — 500 g","price":22500},{"id":"gel1k","label":"Gel base — 1 kg","price":39000}]}'::jsonb
      WHEN 'shiitake' THEN elem || '{"presentations": [{"id":"gotas","label":"Extracto en gotas — 60 ml","price":20720},{"id":"polvo","label":"Polvo micronizado — 30 gr","price":25060},{"id":"caps","label":"Cápsulas — 60u × 500 mg","price":26740},{"id":"desh","label":"Setas enteras y laminadas deshidratadas — Doy pack","price":9100}]}'::jsonb
      WHEN 'cola-de-pavo' THEN elem || '{"presentations": [{"id":"gotas","label":"Extracto en gotas — 60 ml","price":20720},{"id":"polvo","label":"Polvo micronizado — 30 gr","price":25060},{"id":"caps","label":"Cápsulas — 60u × 500 mg","price":26740}]}'::jsonb
      WHEN 'rhodiola-rosea' THEN elem || '{"presentations": [{"id":"gotas","label":"Extracto en gotas — 60 ml","price":20720},{"id":"polvo","label":"Polvo micronizado — 30 gr","price":25060},{"id":"caps","label":"Cápsulas — 60u × 500 mg","price":26740}]}'::jsonb
      WHEN 'schisandra' THEN elem || '{"presentations": [{"id":"gotas","label":"Extracto en gotas — 60 ml","price":20720},{"id":"polvo","label":"Polvo micronizado — 30 gr","price":25060},{"id":"caps","label":"Cápsulas — 60u × 500 mg","price":26740}]}'::jsonb
      WHEN 'chaga' THEN elem || '{"presentations": [{"id":"gotas","label":"Extracto en gotas — 60 ml","price":20720},{"id":"polvo","label":"Polvo micronizado — 30 gr","price":25060},{"id":"caps","label":"Cápsulas — 60u × 500 mg","price":26740}]}'::jsonb
      WHEN 'melena-reishi' THEN elem || '{"presentations": [{"id":"gotas","label":"Extracto en gotas — 60 ml","price":20720},{"id":"polvo","label":"Polvo micronizado — 30 gr","price":25060},{"id":"caps","label":"Cápsulas — 60u × 500 mg","price":26740}]}'::jsonb
      WHEN 'melena-ashwagandha' THEN elem || '{"presentations": [{"id":"gotas","label":"Extracto en gotas — 60 ml","price":20720},{"id":"polvo","label":"Polvo micronizado — 30 gr","price":25060},{"id":"caps","label":"Cápsulas — 60u × 500 mg","price":26740}]}'::jsonb
      WHEN 'melena-cordyceps' THEN elem || '{"presentations": [{"id":"gotas","label":"Extracto en gotas — 60 ml","price":20720},{"id":"polvo","label":"Polvo micronizado — 30 gr","price":25060},{"id":"caps","label":"Cápsulas — 60u × 500 mg","price":26740}]}'::jsonb
      WHEN 'aceite-menta' THEN elem || '{"presentations": [{"id":"10ml","label":"Frasco gotero — 10 ml","price":12320}]}'::jsonb
      WHEN 'aceite-lavanda' THEN elem || '{"presentations": [{"id":"10ml","label":"Frasco gotero — 10 ml","price":8900}]}'::jsonb
      WHEN 'aceite-oregano' THEN elem || '{"presentations": [{"id":"10ml","label":"Frasco gotero — 10 ml","price":9500}]}'::jsonb
      WHEN 'aceite-curcuma' THEN elem || '{"presentations": [{"id":"10ml","label":"Frasco gotero — 10 ml","price":9800}]}'::jsonb
      WHEN 'aceite-hibiscus' THEN elem || '{"presentations": [{"id":"10ml","label":"Frasco gotero — 10 ml","price":9200}]}'::jsonb
      WHEN 'aceite-clavo' THEN elem || '{"presentations": [{"id":"10ml","label":"Frasco gotero — 10 ml","price":9200}]}'::jsonb
      WHEN 'caps-ajo-vitc' THEN elem || '{"presentations": [{"id":"60","label":"60 cápsulas × 500 mg","price":9240}]}'::jsonb
      WHEN 'caps-curcuma' THEN elem || '{"presentations": [{"id":"60","label":"60 cápsulas × 500 mg","price":10780}]}'::jsonb
      WHEN 'caps-colageno-plus' THEN elem || '{"presentations": [{"id":"60","label":"60 cápsulas × 500 mg","price":26740}]}'::jsonb
      WHEN 'caps-colageno-hidrolizado' THEN elem || '{"presentations": [{"id":"60","label":"60 cápsulas × 500 mg","price":12740}]}'::jsonb
      WHEN 'caps-vitc' THEN elem || '{"presentations": [{"id":"60","label":"60 cápsulas × 500 mg","price":11480}]}'::jsonb
      WHEN 'caps-hibiscus' THEN elem || '{"presentations": [{"id":"60","label":"60 cápsulas × 500 mg","price":12880}]}'::jsonb
      WHEN 'caps-cardo-mariano' THEN elem || '{"presentations": [{"id":"60","label":"60 cápsulas × 500 mg","price":12460}]}'::jsonb
      WHEN 'caps-cartilago-tiburon' THEN elem || '{"presentations": [{"id":"60","label":"60 cápsulas × 500 mg","price":14560}]}'::jsonb
      WHEN 'caps-triple-mag' THEN elem || '{"presentations": [{"id":"60","label":"60 cápsulas × 500 mg","price":15680}]}'::jsonb
      WHEN 'caps-mag-potasio' THEN elem || '{"presentations": [{"id":"60","label":"60 cápsulas × 500 mg","price":13720}]}'::jsonb
      WHEN 'caps-citrato-potasio' THEN elem || '{"presentations": [{"id":"60","label":"60 cápsulas × 500 mg","price":12600}]}'::jsonb
      WHEN 'caps-citrato-mag' THEN elem || '{"presentations": [{"id":"60","label":"60 cápsulas × 500 mg","price":13160}]}'::jsonb
      WHEN 'caps-glicinato-mag' THEN elem || '{"presentations": [{"id":"60","label":"60 cápsulas × 500 mg","price":15680}]}'::jsonb
      WHEN 'caps-malato-mag' THEN elem || '{"presentations": [{"id":"60","label":"60 cápsulas × 500 mg","price":17360}]}'::jsonb
      WHEN 'polvo-vitc' THEN elem || '{"presentations": [{"id":"100g","label":"Envase 100 g","price":9900}]}'::jsonb
      WHEN 'polvo-malato-mag' THEN elem || '{"presentations": [{"id":"100g","label":"Envase 100 g","price":19180}]}'::jsonb
      WHEN 'polvo-citrato-potasio' THEN elem || '{"presentations": [{"id":"100g","label":"Envase 100 g","price":11200}]}'::jsonb
      WHEN 'polvo-citrato-mag' THEN elem || '{"presentations": [{"id":"100g","label":"Envase 100 g","price":11480}]}'::jsonb
      WHEN 'polvo-glicinato-mag' THEN elem || '{"presentations": [{"id":"100g","label":"Envase 100 g","price":21700}]}'::jsonb
      WHEN 'polvo-citrato-mag-potasio' THEN elem || '{"presentations": [{"id":"100g","label":"Envase 100 g","price":12600}]}'::jsonb
      WHEN 'polvo-triple-mag' THEN elem || '{"presentations": [{"id":"100g","label":"Envase 100 g","price":23800}]}'::jsonb
      WHEN 'caps-espirulina' THEN elem || '{"presentations": [{"id":"60","label":"60 cápsulas × 500 mg","price":12740}]}'::jsonb
      WHEN 'caps-maca' THEN elem || '{"presentations": [{"id":"60","label":"60 cápsulas × 500 mg","price":12040}]}'::jsonb
      WHEN 'caps-zeolita' THEN elem || '{"presentations": [{"id":"60","label":"60 cápsulas × 500 mg","price":13020}]}'::jsonb
      ELSE elem
    END
  )
  FROM jsonb_array_elements(products) AS elem
)
WHERE id = 1;