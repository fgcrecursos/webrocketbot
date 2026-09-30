-- Pesos ESTIMADOS de cada presentación, para despachar con Andreani (30/09/2026).
-- No son pesos de balanza: contenido neto + envase estimado por tipo, siempre
-- redondeado hacia arriba para no declarar de menos:
--   gotero 60 ml → 150 g · gotero 30 ml → 100 g · gotero 10 ml → 50 g
--   60 cápsulas × 500 mg → 70 g · 90 × 150 mg → 60 g · polvo 30 g → 60 g
--   hasta 150 g: contenido + 30 g · desde 300 g: contenido + 8 %, de a 50 g
--   doy pack: contenido + 25 g (los "Doy pack" sin gramos se asumieron de 75 g)
-- Solo completa las presentaciones que NO tienen peso: nunca pisa uno cargado
-- a mano desde el panel. Se puede correr más de una vez.
-- Corregir después con la balanza en Descuentos → Envíos → Peso y medidas.
-- Proyecto Supabase de Somos Setas (muuqqbocpumdvhvxsigz). 133 presentaciones.

begin;

create temp table pesos_estimados (pid text, pres text, peso int) on commit drop;
insert into pesos_estimados (pid, pres, peso) values
  ('bisglicinato', 'Cáps', 70),
  ('creatina-monohidrato', 'polvo', 180),
  ('creatina-monohidrato', 'polvo-2', 400),
  ('creatina-monohidrato', 'polvo-3', 600),
  ('creatina-monohidrato', 'polvo-4', 1150),
  ('tremella-plus', 'caps', 70),
  ('flor-de-hibiscus', 'gotas', 150),
  ('flor-de-hibiscus', 'caps', 70),
  ('flor-de-hibiscus', 'pol', 80),
  ('hongo-de-pino-entero', 'enteros', 130),
  ('hongo-de-pino-entero', 'xkg', 1150),
  ('girgola-disecadas', 'enteros', 80),
  ('girgola-disecadas', 'xkg', 1150),
  ('extracto-cardo-mariano', 'gotas', 150),
  ('extracto-concentrado-amargon', 'gotas', 150),
  ('extracto-concentrado-amargon-copia-mq63qyw5', 'gotas', 150),
  ('aceite-de-cannabis', 'gotas', 100),
  ('cacao-amargo-reishi', 'polvo', 160),
  ('cacao-amargo-melena-de-leon', 'Polvo ', 160),
  ('melena-de-leon', 'gotas', 150),
  ('melena-de-leon', 'polvo', 60),
  ('melena-de-leon', 'caps', 70),
  ('melena-de-leon', 'desh', 100),
  ('melena-de-leon', 'desh-1kg', 1150),
  ('melena-de-leon', 'desh-500', 600),
  ('cordyceps', 'gotas', 150),
  ('cordyceps', 'polvo', 60),
  ('cordyceps', 'caps', 70),
  ('cordyceps', 'desh', 100),
  ('cordyceps', 'desh-1kg', 1150),
  ('cordyceps', 'desh-500G', 600),
  ('maitake', 'gotas', 150),
  ('maitake', 'polvo', 60),
  ('maitake', 'caps', 70),
  ('maitake', 'desh', 100),
  ('reishi', 'gotas', 150),
  ('reishi', 'polvo', 60),
  ('reishi', 'caps', 70),
  ('reishi', 'Desh-500', 600),
  ('reishi', 'Desh-1KG', 1150),
  ('ashwagandha', 'gotas', 150),
  ('ashwagandha', 'polvo', 60),
  ('ashwagandha', 'caps', 70),
  ('tremella', 'gotas', 150),
  ('tremella', 'polvo', 60),
  ('tremella', 'caps', 70),
  ('tremella', 'gel500', 600),
  ('tremella', 'gel1k', 1150),
  ('tremella', 'desh-1kg', 1150),
  ('tremella', 'gel250', 310),
  ('tremella', 'desh-500g', 600),
  ('shiitake', 'gotas', 150),
  ('shiitake', 'polvo', 60),
  ('shiitake', 'caps', 70),
  ('shiitake', 'desh', 100),
  ('shiitake', 'laminado-50g', 80),
  ('shiitake', 'laminado-1kg', 1150),
  ('shiitake', 'entero-1kg', 1150),
  ('shiitake', 'entero-500g', 600),
  ('shiitake', 'p9', 600),
  ('cola-de-pavo', 'gotas', 150),
  ('cola-de-pavo', 'polvo', 60),
  ('cola-de-pavo', 'caps', 70),
  ('rhodiola-rosea', 'gotas', 150),
  ('rhodiola-rosea', 'polvo', 60),
  ('rhodiola-rosea', 'caps', 70),
  ('schisandra', 'gotas', 150),
  ('schisandra', 'polvo', 60),
  ('schisandra', 'caps', 70),
  ('chaga', 'gotas', 150),
  ('chaga', 'polvo', 60),
  ('chaga', 'caps', 70),
  ('melena-reishi', 'gotas', 150),
  ('melena-reishi', 'polvo', 60),
  ('melena-reishi', 'caps', 70),
  ('melena-ashwagandha', 'gotas', 150),
  ('melena-ashwagandha', 'polvo', 60),
  ('melena-ashwagandha', 'caps', 70),
  ('melena-cordyceps', 'gotas', 150),
  ('melena-cordyceps', 'polvo', 60),
  ('melena-cordyceps', 'caps', 70),
  ('aceite-menta', '10ml', 100),
  ('aceite-lavanda', '10ml', 100),
  ('aceite-oregano', '10ml', 100),
  ('aceite-curcuma', '10ml', 100),
  ('aceite-hibiscus', '10ml', 50),
  ('aceite-clavo', '10ml', 100),
  ('caps-ajo-vitc', '60', 70),
  ('caps-curcuma', '60', 70),
  ('caps-curcuma-copia-mrjd6c1y', '60', 70),
  ('caps-colageno-plus', '60', 70),
  ('caps-colageno-hidrolizado', '60', 70),
  ('caps-vitc', '60', 70),
  ('caps-hibiscus', '60', 70),
  ('caps-cardo-mariano', '60', 70),
  ('caps-cartilago-tiburon', '60', 70),
  ('caps-triple-mag', '60', 70),
  ('caps-mag-potasio', '60', 70),
  ('caps-citrato-potasio', '60', 70),
  ('caps-citrato-mag', '60', 70),
  ('caps-glicinato-mag', '60', 70),
  ('caps-malato-mag', '60', 70),
  ('polvo-vitc', '50g', 80),
  ('polvo-vitc', '500g', 600),
  ('polvo-vitc', '1kg', 1150),
  ('polvo-malato-mag', '50g', 80),
  ('polvo-malato-mag', '100g', 130),
  ('polvo-malato-mag', '500g', 600),
  ('polvo-malato-mag', '1kg', 1150),
  ('polvo-citrato-potasio', '50g', 80),
  ('polvo-citrato-potasio', '100g', 130),
  ('polvo-citrato-potasio', '500g', 600),
  ('polvo-citrato-potasio', '1kg', 1150),
  ('polvo-citrato-mag', '50g', 80),
  ('polvo-citrato-mag', '100g', 130),
  ('polvo-citrato-mag', '500g', 600),
  ('polvo-citrato-mag', '1kg', 1150),
  ('polvo-glicinato-mag', '50g', 80),
  ('polvo-glicinato-mag', '100g', 130),
  ('polvo-glicinato-mag', '500g', 600),
  ('polvo-glicinato-mag', '1kg', 1150),
  ('polvo-citrato-mag-potasio', '50g', 80),
  ('polvo-citrato-mag-potasio', '100g', 130),
  ('polvo-triple-mag', '50g', 80),
  ('polvo-triple-mag', '100g', 130),
  ('caps-espirulina', '60', 70),
  ('caps-maca', '60', 70),
  ('caps-zeolita', '60', 70),
  ('caps-palo-negro', '90', 60),
  ('polvo-remolacha', '500g', 600),
  ('polvo-remolacha', '1kg', 1150),
  ('polvo-bicarbonato', '500g', 600),
  ('polvo-bicarbonato', '1kg', 1150);

-- El catálogo vive entero en ss_store (id = 1). Se reescribe sobre la fila
-- actual de la base (no sobre una copia), agregando solo la clave pesoG, y se
-- avanza rev para que las pestañas abiertas del panel lo relean.
update public.ss_store s
   set products = (
         select coalesce(jsonb_agg(
                  case when jsonb_typeof(p->'presentations') = 'array' then
                    jsonb_set(p, '{presentations}', coalesce((
                      select jsonb_agg(
                               case when coalesce(pr->>'pesoG', '') = '' and w.peso is not null
                                    then pr || jsonb_build_object('pesoG', w.peso)
                                    else pr end
                               order by o2)
                        from jsonb_array_elements(p->'presentations') with ordinality as x(pr, o2)
                        left join pesos_estimados w on w.pid = p->>'id' and w.pres = pr->>'id'
                    ), '[]'::jsonb))
                  else p end
                  order by o1), '[]'::jsonb)
           from jsonb_array_elements(s.products) with ordinality as y(p, o1)
       ),
       rev = rev + 1,
       updated_at = now()
 where s.id = 1;

-- Control: cuántas presentaciones quedaron con y sin peso.
select count(*) filter (where coalesce(pr->>'pesoG', '') <> '') as con_peso,
       count(*) filter (where coalesce(pr->>'pesoG', '') = '')  as sin_peso
  from public.ss_store s,
       jsonb_array_elements(s.products) p,
       jsonb_array_elements(p->'presentations') pr
 where s.id = 1;

commit;
