// =====================================================================
// SOMOS SETAS — Edge Function: aviso de estado de pedido por mail
// =====================================================================
// La tienda corre con Babel en el navegador: TODO su JavaScript es público. Una
// API key de Brevo puesta ahí la puede leer cualquiera y mandar mails desde el
// dominio de Somos Setas. Por eso el envío vive acá, que es el único lugar del
// stack donde hay secretos de verdad.
//
// El panel manda apenas { orderId, status }. El destinatario, el detalle del
// pedido y el cuerpo del mail los resuelve esta función leyendo la base con la
// service role: nada de lo que llegue del navegador termina dentro del mail sin
// pasar antes por la fila real del pedido.
//
// Deploy:
//   supabase functions deploy send-order-email
// Secretos:
//   supabase secrets set BREVO_API_KEY=xkeysib-…
//   supabase secrets set MAIL_FROM=pedidos@somossetas.com.ar
//   supabase secrets set MAIL_FROM_NAME="Somos Setas"
//   supabase secrets set MAIL_REPLY_TO=hola@somossetas.com.ar
// =====================================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { plantilla, type Estado, type Pedido } from "./templates.ts";
import { dato, leerIntegraciones } from "../_shared/integraciones.ts";
import { buscarSeguimiento, login } from "../_shared/andreani.ts";

const ESTADOS_CON_AVISO: Estado[] = ["confirmado", "preparacion", "enviado", "entregado"];

// El permiso que ya usa el panel para mover un pedido de estado. Quien puede
// cambiar el estado es quien puede avisarle al cliente: no hay un permiso nuevo
// que administrar.
const PERMISO = "pedidos.estado";
const ROLES_TOTALES = ["superadmin", "admin"];

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });

// Un mail mal escrito no debe frenar nada: se registra como omitido y listo.
const emailValido = (mail: unknown) =>
  typeof mail === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail.trim());

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Usá POST." }, 405);

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const SERVICE_KEY  = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const ANON_KEY     = Deno.env.get("SUPABASE_ANON_KEY")!;
  const db = createClient(SUPABASE_URL, SERVICE_KEY);

  // Cargados en el panel (Configuración → Cobros y envíos) o, si no, secretos de la función.
  const conf         = await leerIntegraciones(db);
  const BREVO_KEY    = dato(conf, "brevo_api_key", "BREVO_API_KEY");
  const FROM         = dato(conf, "mail_from", "MAIL_FROM");
  const FROM_NAME    = dato(conf, "mail_from_name", "MAIL_FROM_NAME") || "Somos Setas";
  const REPLY_TO     = dato(conf, "mail_reply_to", "MAIL_REPLY_TO") || FROM;

  if (!BREVO_KEY || !FROM) {
    return json({ error: "Falta la clave de Brevo o el mail remitente: cargalos en el panel." }, 500);
  }

  // --- 1. Quién llama -------------------------------------------------
  // Sin esto la función sería un formulario abierto para mandar mails desde el
  // dominio de la marca. Se exige el JWT del usuario logueado en el panel.
  const authHeader = req.headers.get("Authorization") || "";
  if (!authHeader.startsWith("Bearer ")) return json({ error: "Falta la sesión." }, 401);

  const asUser = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await asUser.auth.getUser();
  const email = userData?.user?.email?.toLowerCase();
  if (userErr || !email) return json({ error: "Sesión inválida." }, 401);

  const { data: perfil } = await db
    .from("ss_users").select("rol, permisos, activo").eq("email", email).maybeSingle();

  const rol = perfil?.rol || "";
  const permisos: string[] = Array.isArray(perfil?.permisos) ? perfil!.permisos : [];
  const habilitado = !!perfil?.activo && (ROLES_TOTALES.includes(rol) || permisos.includes(PERMISO));
  if (!habilitado) return json({ error: "No tenés permiso para avisarle al cliente." }, 403);

  // --- 2. Qué se pide -------------------------------------------------
  let body: { orderId?: string; status?: string; tracking?: string; force?: boolean };
  try { body = await req.json(); } catch { return json({ error: "Cuerpo inválido." }, 400); }

  const orderId = String(body.orderId || "").trim();
  const status  = String(body.status || "").trim() as Estado;
  const force   = body.force === true;
  // El seguimiento lo escribe una persona en el panel. Se recorta y se escapa en
  // la plantilla: es el único dato del request que llega a ver el cliente.
  let tracking = String(body.tracking || "").trim().slice(0, 120);

  if (!orderId) return json({ error: "Falta el pedido." }, 400);
  if (!ESTADOS_CON_AVISO.includes(status)) {
    // "nuevo" cae acá a propósito: el pedido entra por WhatsApp, o sea que en ese
    // momento la clienta ya está hablando con nosotros. Un mail ahí es ruido.
    return json({ ok: true, skipped: "estado-sin-aviso", status }, 200);
  }

  // --- 3. El pedido, leído de la base ---------------------------------
  const { data: fila, error: ordErr } = await db
    .from("ss_orders").select("id, status, data").eq("id", orderId).maybeSingle();

  if (ordErr) return json({ error: "No se pudo leer el pedido: " + ordErr.message }, 500);
  if (!fila)  return json({ error: "El pedido no existe." }, 404);

  const pedido: Pedido = { ...(fila.data || {}), id: fila.id };
  const destino = String(pedido.email || "").trim().toLowerCase();

  const registrar = (campos: Record<string, unknown>) =>
    db.from("ss_order_emails").insert({
      order_id: orderId, status, to_email: destino || "", sent_by: email, ...campos,
    });

  if (!emailValido(destino)) {
    // Los pedidos viejos pueden no tener mail, o tenerlo mal escrito. Eso no puede
    // romper el cambio de estado en el panel: se deja constancia y se sigue.
    await registrar({ result: "omitido", error: destino ? "Email inválido" : "El pedido no tiene email" });
    return json({ ok: true, skipped: "sin-email", orderId }, 200);
  }

  // --- 4. ¿Ya se lo mandamos? -----------------------------------------
  // Un pedido puede retroceder de estado y volver a avanzar. Sin este chequeo,
  // cada ida y vuelta le repetiría al cliente el mismo aviso.
  if (!force) {
    const { data: previo } = await db
      .from("ss_order_emails")
      .select("id, sent_at")
      .eq("order_id", orderId).eq("status", status).eq("result", "enviado")
      .limit(1);
    if (previo && previo.length) {
      return json({ ok: true, skipped: "ya-enviado", sentAt: previo[0].sent_at }, 200);
    }
  }

  // Sin seguimiento escrito a mano: si el pedido salió por Andreani, se usa el
  // suyo (existe una vez pagado el envío en el portal). Si falla, se manda igual.
  const envioAndreani = (pedido as { andreani?: { pedidoId?: string; tracking?: string } }).andreani;
  if (status === "enviado" && !tracking && envioAndreani?.pedidoId) {
    tracking = String(envioAndreani.tracking || "");
    if (!tracking) {
      try {
        const sesion = await login(conf);
        if (sesion.ok) tracking = (await buscarSeguimiento(sesion, orderId)).tracking;
      } catch (e) { console.error("[mails] seguimiento de Andreani", orderId, e); }
    }
  }

  // --- 5. Mandar ------------------------------------------------------
  const { asunto, html, texto } = plantilla(status, pedido, tracking || undefined);

  let brevo: Response;
  try {
    brevo = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": BREVO_KEY, "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({
        sender: { email: FROM, name: FROM_NAME },
        replyTo: { email: REPLY_TO, name: FROM_NAME },
        to: [{ email: destino, name: pedido.name || undefined }],
        subject: asunto,
        htmlContent: html,
        textContent: texto,
        // Etiquetas de Brevo: sirven para filtrar estos envíos en su panel y ver
        // aperturas y rebotes por estado sin mezclarlos con el newsletter.
        tags: ["pedido", status],
      }),
    });
  } catch (err) {
    const motivo = err instanceof Error ? err.message : String(err);
    await registrar({ result: "error", subject: asunto, error: "Red: " + motivo });
    return json({ error: "No se pudo contactar a Brevo: " + motivo }, 502);
  }

  const respuesta = await brevo.json().catch(() => ({}));

  if (!brevo.ok) {
    const motivo = respuesta?.message || `HTTP ${brevo.status}`;
    await registrar({ result: "error", subject: asunto, error: String(motivo).slice(0, 500) });
    return json({ error: "Brevo rechazó el envío: " + motivo }, 502);
  }

  await registrar({ result: "enviado", subject: asunto, message_id: respuesta?.messageId || "" });

  return json({ ok: true, orderId, status, to: destino, messageId: respuesta?.messageId || "" });
});
