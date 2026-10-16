-- Pedidos en vivo en el panel (varias computadoras a la vez).
-- Suma ss_orders a la publicación de Realtime: el panel recibe altas, cambios y
-- borrados al instante. Respeta la RLS: solo los usuarios autenticados del panel
-- (política ss_orders_auth_all) reciben los eventos. Idempotente, no toca datos.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'ss_orders'
  ) then
    alter publication supabase_realtime add table public.ss_orders;
  end if;
end $$;
select pubname, tablename from pg_publication_tables where tablename = 'ss_orders';
