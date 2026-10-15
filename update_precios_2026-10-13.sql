-- =====================================================================
-- Somos Setas — Listas "MINORISTA 13-10" y "MAYORISTA 13.10" (15-10-2026)
-- =====================================================================
-- Se cruzaron las dos listas contra el catálogo vivo (ss_store, rev 57).
--
-- 1) Precios: cambian 124 presentaciones (price = minorista,
--    priceMayorista = mayorista). Casi todo sube ~4-5%. BAJAN:
--      Tremella / Entera deshidratada — 1 kg: 100000 / 70000 -> 93900 / 65600
--      Bicarbonato de Sodio / Envase 500 g: 6000 / 4200 -> 3200 / 2200
--      Bicarbonato de Sodio / Envase 1 kg: 12000 / 8400 -> 6300 / 4400
--
-- 2) Altas (estaban en la lista y no en la tienda), sin foto:
--      Aceite de Romero x 30 ml          12600 / 8800
--      Pre-Entreno Remolacha x 200 g     25000 / 17500
--      DuplaCore (Creatina 150 g + Pre-Entreno 200 g)  38000 / 26600
--
-- No están en la lista y quedan como están: deshidratados de 500 g,
-- Reishi deshidratado, Aceite de Hibiscus.
--
-- Quirúrgico: toca solo price/priceMayorista de esas presentaciones y
-- agrega 3 productos al final. Avanza `rev`.
-- Guards: si alguna presentación no tiene ni el precio viejo ni el nuevo,
-- o si ya existe un producto con un nombre parecido a una alta, se corta
-- sin cambiar nada y dice cuál. Idempotente.
-- =====================================================================

begin;

create temp table _cambios (
  prod text, pres text,
  precio_viejo int, may_viejo int,
  precio int, may int
) on commit drop;

insert into _cambios values
  ('bisglicinato', 'Cáps', 14800, 10360, 15500, 10800),
  ('creatina-monohidrato', 'polvo', 15000, 10500, 15800, 11000),
  ('creatina-monohidrato', 'polvo-2', 23000, 16100, 24100, 16800),
  ('creatina-monohidrato', 'polvo-3', 32000, 22400, 33400, 23300),
  ('creatina-monohidrato', 'polvo-4', 43000, 30100, 45000, 31400),
  ('tremella-plus', 'caps', 27000, 18900, 28200, 19700),
  ('flor-de-hibiscus', 'gotas', 12000, 8400, 12600, 8800),
  ('flor-de-hibiscus', 'caps', 13500, 9450, 14200, 9900),
  ('flor-de-hibiscus', 'pol', 8700, 6090, 9200, 6400),
  ('hongo-de-pino-entero', 'enteros', 8300, 5810, 8800, 6100),
  ('hongo-de-pino-entero', 'xkg', 74900, 52430, 78100, 54600),
  ('girgola-disecadas', 'enteros', 6000, 4200, 6300, 4400),
  ('girgola-disecadas', 'xkg', 90000, 63000, 93900, 65600),
  ('extracto-cardo-mariano', 'gotas', 12000, 8400, 12600, 8800),
  ('extracto-concentrado-amargon', 'gotas', 12000, 8400, 12600, 8800),
  ('extracto-concentrado-amargon-copia-mq63qyw5', 'gotas', 12000, 8400, 12600, 8800),
  ('aceite-de-cannabis', 'gotas', 18000, 12600, 18900, 13200),
  ('cacao-amargo-reishi', 'polvo', 25000, 17500, 26100, 18200),
  ('melena-de-leon', 'gotas', 22000, 15400, 23100, 16100),
  ('melena-de-leon', 'polvo', 25000, 17500, 26100, 18200),
  ('melena-de-leon', 'caps', 27000, 18900, 28200, 19700),
  ('melena-de-leon', 'desh', 12900, 9030, 13500, 9400),
  ('melena-de-leon', 'desh-1kg', 90000, 63000, 93900, 65600),
  ('cordyceps', 'gotas', 22000, 15400, 23100, 16100),
  ('cordyceps', 'polvo', 25000, 17500, 26100, 18200),
  ('cordyceps', 'caps', 27000, 18900, 28200, 19700),
  ('cordyceps', 'desh', 18350, 12845, 19200, 13400),
  ('cordyceps', 'desh-1kg', 105000, 73500, 109400, 76500),
  ('maitake', 'gotas', 22000, 15400, 23100, 16100),
  ('maitake', 'polvo', 25000, 17500, 26100, 18200),
  ('maitake', 'caps', 27000, 18900, 28200, 19700),
  ('maitake', 'desh', 18000, 12600, 18900, 13200),
  ('reishi', 'gotas', 22000, 15400, 23100, 16100),
  ('reishi', 'polvo', 25000, 17500, 26100, 18200),
  ('reishi', 'caps', 27000, 18900, 28200, 19700),
  ('ashwagandha', 'gotas', 22000, 15400, 23100, 16100),
  ('ashwagandha', 'polvo', 25000, 17500, 26100, 18200),
  ('ashwagandha', 'caps', 27000, 18900, 28200, 19700),
  ('tremella', 'gotas', 22000, 15400, 23100, 16100),
  ('tremella', 'polvo', 25000, 17500, 26100, 18200),
  ('tremella', 'caps', 27000, 18900, 28200, 19700),
  ('tremella', 'gel500', 40000, 40000, 41600, 41600),
  ('tremella', 'gel1k', 70000, 70000, 72800, 72800),
  ('tremella', 'desh-1kg', 100000, 70000, 93900, 65600),
  ('tremella', 'gel250', 23000, 23000, 24000, 24000),
  ('shiitake', 'gotas', 22000, 15400, 23100, 16100),
  ('shiitake', 'polvo', 25000, 17500, 26100, 18200),
  ('shiitake', 'caps', 27000, 18900, 28200, 19700),
  ('shiitake', 'desh', 9000, 6300, 9500, 6600),
  ('shiitake', 'laminado-50g', 6800, 4760, 7200, 5000),
  ('shiitake', 'laminado-1kg', 88600, 62020, 92400, 64600),
  ('shiitake', 'entero-1kg', 88600, 62020, 92400, 64600),
  ('cola-de-pavo', 'gotas', 22000, 15400, 23100, 16100),
  ('cola-de-pavo', 'polvo', 25000, 17500, 26100, 18200),
  ('cola-de-pavo', 'caps', 27000, 18900, 28200, 19700),
  ('rhodiola-rosea', 'gotas', 22000, 15400, 23100, 16100),
  ('rhodiola-rosea', 'polvo', 25000, 17500, 26100, 18200),
  ('rhodiola-rosea', 'caps', 27000, 18900, 28200, 19700),
  ('schisandra', 'gotas', 22000, 15400, 23100, 16100),
  ('schisandra', 'polvo', 25000, 17500, 26100, 18200),
  ('schisandra', 'caps', 27000, 18900, 28200, 19700),
  ('chaga', 'gotas', 22000, 15400, 23100, 16100),
  ('chaga', 'polvo', 25000, 17500, 26100, 18200),
  ('chaga', 'caps', 27000, 18900, 28200, 19700),
  ('melena-reishi', 'gotas', 22000, 15400, 23100, 16100),
  ('melena-reishi', 'polvo', 25000, 17500, 26100, 18200),
  ('melena-reishi', 'caps', 27000, 18900, 28200, 19700),
  ('melena-ashwagandha', 'gotas', 22000, 15400, 23100, 16100),
  ('melena-ashwagandha', 'polvo', 25000, 17500, 26100, 18200),
  ('melena-ashwagandha', 'caps', 27000, 18900, 28200, 19700),
  ('melena-cordyceps', 'gotas', 22000, 15400, 23100, 16100),
  ('melena-cordyceps', 'polvo', 25000, 17500, 26100, 18200),
  ('melena-cordyceps', 'caps', 27000, 18900, 28200, 19700),
  ('aceite-menta', '10ml', 12000, 8400, 12600, 8800),
  ('aceite-lavanda', '10ml', 12000, 8400, 12600, 8800),
  ('aceite-oregano', '10ml', 12000, 8400, 12600, 8800),
  ('aceite-curcuma', '10ml', 12000, 8400, 12600, 8800),
  ('aceite-clavo', '10ml', 12000, 8400, 12600, 8800),
  ('caps-ajo-vitc', '60', 9300, 6510, 9800, 6800),
  ('caps-curcuma', '60', 10500, 7350, 11100, 7700),
  ('caps-curcuma-copia-mrjd6c1y', '60', 12700, 8890, 13300, 9300),
  ('caps-colageno-plus', '60', 27000, 18900, 28200, 19700),
  ('caps-colageno-hidrolizado', '60', 12700, 8890, 13300, 9300),
  ('caps-vitc', '60', 11400, 7980, 11900, 8300),
  ('caps-hibiscus', '60', 13500, 9450, 14200, 9900),
  ('caps-cardo-mariano', '60', 13000, 9100, 13600, 9500),
  ('caps-cartilago-tiburon', '60', 15500, 10850, 16200, 11300),
  ('caps-triple-mag', '60', 16500, 11550, 17400, 12100),
  ('caps-mag-potasio', '60', 13000, 9100, 13600, 9500),
  ('caps-citrato-potasio', '60', 13500, 9450, 14200, 9900),
  ('caps-citrato-mag', '60', 14000, 9800, 14600, 10200),
  ('caps-glicinato-mag', '60', 16800, 11760, 17600, 12300),
  ('caps-malato-mag', '60', 15860, 11102, 16600, 11600),
  ('polvo-vitc', '50g', 7300, 5110, 7800, 5400),
  ('polvo-vitc', '500g', 11000, 7700, 11600, 8100),
  ('polvo-vitc', '1kg', 19000, 13300, 19900, 13900),
  ('polvo-malato-mag', '50g', 12000, 8400, 12600, 8800),
  ('polvo-malato-mag', '100g', 19300, 13700, 20500, 14300),
  ('polvo-malato-mag', '500g', 58000, 40600, 60500, 42300),
  ('polvo-malato-mag', '1kg', 103000, 72100, 107300, 75000),
  ('polvo-citrato-potasio', '50g', 6200, 4340, 6600, 4600),
  ('polvo-citrato-potasio', '100g', 11400, 7980, 11900, 8300),
  ('polvo-citrato-potasio', '500g', 20300, 14210, 21200, 14800),
  ('polvo-citrato-potasio', '1kg', 33000, 23100, 34500, 24100),
  ('polvo-citrato-mag', '50g', 7000, 4900, 7300, 5100),
  ('polvo-citrato-mag', '100g', 11600, 8120, 12200, 8500),
  ('polvo-citrato-mag', '500g', 22500, 15500, 23200, 16200),
  ('polvo-citrato-mag', '1kg', 35000, 24500, 36500, 25500),
  ('polvo-glicinato-mag', '50g', 12700, 8890, 13300, 9300),
  ('polvo-glicinato-mag', '100g', 21700, 15500, 23200, 16200),
  ('polvo-glicinato-mag', '500g', 62000, 43400, 64700, 45200),
  ('polvo-glicinato-mag', '1kg', 121000, 84700, 126000, 88100),
  ('polvo-citrato-mag-potasio', '50g', 7200, 5040, 7600, 5300),
  ('polvo-citrato-mag-potasio', '100g', 12500, 9000, 13500, 9400),
  ('polvo-triple-mag', '50g', 15000, 10500, 15800, 11000),
  ('polvo-triple-mag', '100g', 24000, 17000, 25400, 17700),
  ('caps-espirulina', '60', 12700, 8890, 13300, 9300),
  ('caps-maca', '60', 12900, 9030, 13500, 9400),
  ('caps-zeolita', '60', 13950, 9765, 14600, 10200),
  ('polvo-remolacha', '500g', 17000, 11900, 17800, 12400),
  ('polvo-remolacha', '1kg', 29000, 20300, 30400, 21200),
  ('polvo-bicarbonato', '500g', 6000, 4200, 3200, 2200),
  ('polvo-bicarbonato', '1kg', 12000, 8400, 6300, 4400),
  ('cacao-amargo-melena-de-leon', 'Polvo ', 25000, 17500, 26100, 18200);

create temp table _nuevos (id text, patron text, ficha jsonb) on commit drop;

insert into _nuevos values
  ('aceite-romero', '%romero%', '{"id": "aceite-romero", "name": "Aceite de Romero", "image": "", "video": "", "gallery": [], "tagline": "Estimula, activa, revitaliza.", "benefits": ["Estimula la circulación y aporta energía", "Favorece la concentración y la memoria", "Fortalece el cuero cabelludo y el cabello", "Alivia tensiones musculares en masajes"], "category": "aceites", "featured": false, "visible": true, "scientific": "Salvia rosmarinus", "description": "Aceite esencial de romero, estimulante y revitalizante, ideal para el cuidado del cabello, masajes y momentos que piden foco.", "presentations": [{"id": "10ml", "label": "Frasco gotero — 30 ml", "pesoG": 100, "price": 12600, "priceMayorista": 8800}]}'::jsonb),
  ('pre-entreno-remolacha', '%pre%entreno%', '{"id": "pre-entreno-remolacha", "name": "Pre-Entreno Remolacha", "image": "", "video": "", "gallery": [], "tagline": "Energía natural antes de entrenar.", "benefits": ["Favorece la producción de óxido nítrico y la circulación", "Ayuda a rendir más y a postergar la fatiga", "Base natural de remolacha", "Se disuelve fácil en agua"], "category": "suplementos", "featured": false, "visible": true, "scientific": "", "description": "Pre-entreno Vcore a base de remolacha, pensado para tomar antes de entrenar y llegar con más energía a cada sesión.", "presentations": [{"id": "200g", "label": "Envase 200 g", "pesoG": 250, "price": 25000, "priceMayorista": 17500}]}'::jsonb),
  ('duplacore', '%dupla%', '{"id": "duplacore", "name": "DuplaCore: Creatina + Pre-Entreno", "image": "", "video": "", "gallery": [], "tagline": "La dupla para entrenar y recuperar.", "benefits": ["Creatina monohidrato 150 g", "Pre-Entreno Remolacha 200 g", "Fuerza y potencia con la creatina", "Energía antes de entrenar con el pre-entreno"], "category": "suplementos", "featured": false, "visible": true, "scientific": "", "description": "Combo Vcore: Creatina Monohidrato x 150 g + Pre-Entreno Remolacha x 200 g.", "presentations": [{"id": "combo", "label": "Creatina 150 g + Pre-Entreno 200 g", "pesoG": 430, "price": 38000, "priceMayorista": 26600}]}'::jsonb);

do $$
declare faltan text; repetidos text;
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
    raise exception 'Estas presentaciones cambiaron desde el 15/10 o no existen, revisarlas antes de correr: %', faltan;
  end if;

  -- Un producto parecido cargado a mano con otro id: frenar en vez de duplicarlo.
  select string_agg(p->>'id' || ' (' || (p->>'name') || ')', ', ') into repetidos
  from ss_store s, jsonb_array_elements(s.products) p, _nuevos n
  where s.id = 1 and p->>'id' not in (select id from _nuevos) and lower(p->>'name') like n.patron;
  if repetidos is not null then
    raise exception 'Ya hay un producto parecido a una de las altas, revisarlo antes de correr: %', repetidos;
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
    ) || coalesce((
      select jsonb_agg(n.ficha order by n.id)
      from _nuevos n
      where not exists (select 1 from jsonb_array_elements(ss_store.products) e where e->>'id' = n.id)
    ), '[]'::jsonb),
    rev = rev + 1,
    updated_at = now()
where id = 1;

commit;

-- Verificación:
--   select p->>'name', r->>'label', r->>'price', r->>'priceMayorista'
--   from ss_store, jsonb_array_elements(products) p, jsonb_array_elements(p->'presentations') r
--   where id = 1 order by 1, 2;
