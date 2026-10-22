-- Comisión de Mercado Pago en los cobros del Checkout ya registrados (22-10-2026).
-- Dato real consultado en la API de Mercado Pago: transaction_amount − net_received_amount.
-- Quirúrgico: solo agrega la clave "comision" al pago con ese mpPaymentId y
-- solo si todavía no la tiene. No toca montos, estados ni otros pagos.
with c(order_id, mp_id, comision) as (values
  ('ORD-MVFI5B82-SLV0', '185011571984', 2374.6),
  ('ORD-MVGOJ2CG-KOZU', '185142930894', 42441.87),
  ('ORD-MVHC8BKJ-94EV', '185264873194', 7363.55),
  ('ORD-MVIIK7HS-EBP2', '184361679757', 954.89),
  ('ORD-MVJJX91E-L0KU', '185513277066', 6195.24),
  ('ORD-MVJOLW0O-DAAU', '184497731855', 8913.98),
  ('ORD-MVJQFRR2-SVQ7', '185546693432', 14235.2)
)
update ss_orders o
set data = jsonb_set(o.data, '{payments}', (
  select jsonb_agg(case when p->>'mpPaymentId' = c.mp_id and not (p ? 'comision')
                        then p || jsonb_build_object('comision', c.comision) else p end
                   order by i)
  from jsonb_array_elements(o.data->'payments') with ordinality as x(p, i)
))
from c
where o.id = c.order_id
  and exists (select 1 from jsonb_array_elements(o.data->'payments') p
              where p->>'mpPaymentId' = c.mp_id and not (p ? 'comision'))
returning o.id;
