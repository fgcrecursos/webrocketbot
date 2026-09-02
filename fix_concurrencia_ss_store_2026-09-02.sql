-- =====================================================================
-- Concurrencia optimista para ss_store (fila id = 1)
-- =====================================================================
-- Problema: todo el catalogo (products / banners / config / discount_codes)
-- vive en un unico registro JSON. El panel y la tienda lo leen una sola vez al
-- abrir y, al guardar, reescriben el registro entero con la copia que ese
-- navegador tiene en memoria. Una sesion abierta desde antes de un cambio
-- (otra pestania, otro dispositivo, otro usuario, el boton "Restablecer datos")
-- que guarde cualquier cosa despues, revierte silenciosamente los cambios
-- recientes -> "precios que vuelven a estar inflados".
--
-- Solucion: una columna `rev` que se incrementa en cada escritura. El cliente
-- guarda con `WHERE id = 1 AND rev = <rev que cargo>`; si otro guardado avanzo
-- `rev` mientras tanto, la actualizacion afecta 0 filas, el cliente relee,
-- re-aplica su cambio sobre lo fresco y reintenta. Ningun guardado con datos
-- viejos puede pisar uno nuevo.
--
-- Idempotente: se puede correr varias veces sin problema. No toca datos.
-- =====================================================================

alter table public.ss_store add column if not exists rev bigint not null default 0;
alter table public.ss_store add column if not exists updated_at timestamptz not null default now();

-- Realtime (best-effort): que los paneles y la tienda abiertos se refresquen
-- solos cuando alguien guarda. Si esto no se aplica, el cliente igual se
-- pone al dia al volver el foco a la pestania.
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'ss_store'
  ) then
    alter publication supabase_realtime add table public.ss_store;
  end if;
end $$;

-- Verificacion rapida:
--   select id, rev, updated_at from public.ss_store where id = 1;
