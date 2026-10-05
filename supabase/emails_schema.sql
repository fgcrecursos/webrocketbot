-- =====================================================================
-- SOMOS SETAS — Registro de mails de estado de pedido
-- =====================================================================
-- Correr una sola vez en el SQL Editor del proyecto Supabase.
--
-- Esta tabla es la que evita que a un cliente le lleguen dos veces el mismo
-- aviso. El estado de un pedido puede retroceder (el permiso `pedidos.retroceder`
-- existe justamente para reabrir un remito ya cerrado) y volver a avanzar: sin
-- este registro, cada ida y vuelta le dispararía al cliente el mismo mail otra vez.
--
-- Se guarda una fila por pedido + estado. La Edge Function consulta acá antes de
-- mandar y solo repite el envío si se lo pide explícitamente (botón "Reenviar").
-- =====================================================================

create table if not exists public.ss_order_emails (
  id          bigserial primary key,
  order_id    text        not null,
  status      text        not null,          -- estado que disparó el aviso
  to_email    text        not null,          -- a quién se le mandó (copia histórica)
  subject     text        default '',
  -- 'enviado' = Brevo lo aceptó · 'error' = falló · 'omitido' = no había email válido
  result      text        not null default 'enviado',
  message_id  text        default '',        -- id que devuelve Brevo, sirve para rastrear
  error       text        default '',
  -- Quién lo disparó: el email del usuario del panel, o 'sistema' si fue automático.
  sent_by     text        default '',
  sent_at     timestamptz not null default now()
);

-- Un índice, no una constraint única: un reenvío legítimo tiene que poder sumar
-- otra fila. La deduplicación la decide la función, no la base.
create index if not exists ss_order_emails_order_status_idx
  on public.ss_order_emails (order_id, status, result);

create index if not exists ss_order_emails_sent_at_idx
  on public.ss_order_emails (sent_at desc);

alter table public.ss_order_emails enable row level security;

-- Lectura: cualquier usuario logueado del panel puede ver qué se mandó. Es
-- información operativa, no sensible, y sirve para responder "¿le avisamos?".
drop policy if exists ss_order_emails_read on public.ss_order_emails;
create policy ss_order_emails_read on public.ss_order_emails
  for select using (auth.role() = 'authenticated');

-- Escritura: NADIE desde el navegador. Las filas las inserta únicamente la Edge
-- Function con la service role key, que saltea RLS. Si el front pudiera escribir
-- acá, cualquiera podría marcar como enviado un mail que nunca salió.
drop policy if exists ss_order_emails_write on public.ss_order_emails;

-- Vista de control: el último aviso mandado por pedido y estado.
-- security_invoker: la vista respeta el RLS de la tabla. Sin eso corre con los
-- permisos de su dueño y el anónimo podría leer los mails de las clientas.
create or replace view public.ss_order_emails_ultimo
  with (security_invoker = true) as
select distinct on (order_id, status)
       order_id, status, to_email, result, error, sent_by, sent_at
  from public.ss_order_emails
 order by order_id, status, sent_at desc;

revoke all on public.ss_order_emails_ultimo from anon;
