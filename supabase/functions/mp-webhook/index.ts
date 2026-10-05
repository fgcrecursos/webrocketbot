// =====================================================================
// SOMOS SETAS — Edge Function: aviso de Mercado Pago (webhook)
// =====================================================================
// Mercado Pago avisa acá cada vez que cambia un pago. El aviso no se cree tal
// cual: con el id se consulta el pago en la API de Mercado Pago (con nuestro
// token), que es la única fuente confiable del estado y del monto.
//
// Pago aprobado → se agrega como cobro al pedido (metodo "Mercado Pago", así lo
// ven Control de pagos y Facturación), el pedido pasa de "nuevo" a "confirmado"
// y queda listo para despachar. Si el monto no alcanza el total, se registra
// igual pero el pedido NO se confirma y el panel lo marca para revisar.
//
// Una misma cuenta de Mercado Pago cobra Somos Setas y Vcore: cada tienda crea
// sus preferencias con su propio webhook y external_reference ("ss:" acá).
//
// Deploy (Mercado Pago no manda JWT de Supabase):
//   supabase functions deploy mp-webhook --no-verify-jwt
// Token y clave secreta de webhooks (opcional: si está, se valida la firma):
// se cargan en el panel (Configuración → Cobros y envíos). Si no están ahí, se
// usan los secretos MP_ACCESS_TOKEN / MP_WEBHOOK_SECRET de la función.
// =====================================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { dato, leerIntegraciones } from "../_shared/integraciones.ts";
import { registrarPago } from "../_shared/registrar-pago.ts";

const ok = (texto = "ok") => new Response(texto, { status: 200 });

// Firma de Mercado Pago: header x-signature "ts=…,v1=…", HMAC-SHA256 de
// "id:<data.id>;request-id:<x-request-id>;ts:<ts>;" con la clave secreta.
async function firmaValida(req: Request, dataId: string, secreto: string) {
  const firma = req.headers.get("x-signature") || "";
  const partes = Object.fromEntries(firma.split(",").map((p) => p.trim().split("=")));
  if (!partes.ts || !partes.v1) return false;
  const requestId = req.headers.get("x-request-id") || "";
  const id = /^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId;
  const manifiesto = `id:${id};request-id:${requestId};ts:${partes.ts};`;
  const clave = await crypto.subtle.importKey("raw", new TextEncoder().encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", clave, new TextEncoder().encode(manifiesto)));
  const hex = Array.from(mac, (b) => b.toString(16).padStart(2, "0")).join("");
  return hex === partes.v1;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return ok();
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const conf = await leerIntegraciones(db);
  const TOKEN = dato(conf, "mp_access_token", "MP_ACCESS_TOKEN");
  if (!TOKEN) return new Response("Falta el token de Mercado Pago", { status: 500 });

  const url = new URL(req.url);
  // deno-lint-ignore no-explicit-any
  let cuerpo: any = {};
  try { cuerpo = await req.json(); } catch { /* algunos avisos vienen solo por query */ }
  const tipo = cuerpo.type || cuerpo.topic || url.searchParams.get("type") || url.searchParams.get("topic");
  const pagoId = String(url.searchParams.get("data.id") || cuerpo?.data?.id || url.searchParams.get("id") || "");
  if (tipo !== "payment" || !/^\d+$/.test(pagoId)) return ok("ignorado");

  const SECRETO = dato(conf, "mp_webhook_secret", "MP_WEBHOOK_SECRET");
  if (SECRETO && !(await firmaValida(req, pagoId, SECRETO))) return new Response("firma inválida", { status: 401 });

  // --- 1. El pago, consultado en Mercado Pago -----------------------------
  const r = await fetch(`https://api.mercadopago.com/v1/payments/${pagoId}`, { headers: { Authorization: `Bearer ${TOKEN}` } });
  if (!r.ok) {
    console.error("No se pudo consultar el pago", pagoId, r.status);
    return new Response("reintentar", { status: 502 }); // Mercado Pago reintenta
  }
  const pago = await r.json();
  const ref = String(pago.external_reference || "");
  if (!ref.startsWith("ss:")) return ok("de otra tienda");
  const orderId = ref.slice(3);

  // --- 2. El pedido ------------------------------------------------------
  const err = await registrarPago(db, orderId, pago);
  if (err) return new Response("reintentar", { status: 500 });
  return ok();
});
