// =====================================================================
// SOMOS SETAS — Edge Function: iniciar el cobro de un pedido con Mercado Pago
// =====================================================================
// La tienda guarda el pedido (pagoMetodo: "mercadopago") y llama a esta función
// con { orderId }. Acá se RECALCULA el total con el catálogo, los cupones y los
// envíos reales de la base: el pedido lo arma el navegador y cualquiera podría
// mandarlo con otro total. Si no coincide, no se cobra.
//
// Con el total verificado se crea una preferencia de Checkout Pro y se devuelve
// la URL de pago. La acreditación la registra mp-webhook.
//
// Deploy (sin verificación de JWT: la tienda llama con la publishable key, que
// no es un JWT; la función solo actúa sobre pedidos nuevos sin pagar):
//   supabase functions deploy mp-crear-pago --no-verify-jwt
// Token: se carga en el panel (Configuración → Cobros y envíos). Si no está
// ahí, se usa el secreto MP_ACCESS_TOKEN de la función, como antes.
//
// Tarjeta en la misma tienda (Card Payment Brick de Mercado Pago): los datos de
// la tarjeta los carga la clienta en un formulario de Mercado Pago embebido, que
// devuelve un token de un solo uso. Nunca pasan por nuestro servidor.
//   { accion: "tarjeta-preparar", orderId } → verifica el total y devuelve la
//     Public Key y el monto para dibujar el formulario. Sin Public Key cargada,
//     devuelve publicKey: null y la tienda sigue con el checkout de siempre.
//   { accion: "tarjeta-pagar", orderId, tarjeta } → cobra con ese token por el
//     total RECALCULADO acá (no el que manda el navegador) y registra el pago
//     en el pedido en el momento. mp-webhook igual recibe el aviso: no duplica.
//
// { accion: "estado" } no cobra nada: le dice al panel si la función está
// deployada, si hay token y si Mercado Pago lo acepta.
// =====================================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import "../_shared/precios.js";
import { dato, leerIntegraciones } from "../_shared/integraciones.ts";
import { registrarPago } from "../_shared/registrar-pago.ts";

// deno-lint-ignore no-explicit-any
const P = globalThis as any;

const SITIOS = ["https://somossetas.com.ar", "https://www.somossetas.com.ar"];
const SITIO_DEFAULT = SITIOS[0];

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// A dónde vuelve la clienta después de pagar: el sitio desde el que compró, si
// es uno de los nuestros (o localhost, para probar); si no, el sitio oficial.
// Los sitios de prueba de Vercel de este proyecto también vuelven a sí mismos,
// para que una compra de prueba no termine en la tienda real.
const PREVIEW_VERCEL = /^https:\/\/somossetas-[a-z0-9-]+-franco-guinazus-projects\.vercel\.app$/;
function sitioDe(req: Request) {
  const origen = req.headers.get("Origin") || "";
  if (SITIOS.includes(origen) || PREVIEW_VERCEL.test(origen) || /^http:\/\/localhost(:\d+)?$/.test(origen)) return origen;
  return SITIO_DEFAULT;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Usá POST." }, 405);

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const db = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const conf = await leerIntegraciones(db);
  const TOKEN = dato(conf, "mp_access_token", "MP_ACCESS_TOKEN");

  // deno-lint-ignore no-explicit-any
  let cuerpo: any = {};
  try { cuerpo = await req.json(); } catch { /* cuerpo inválido */ }

  if (cuerpo.accion === "estado") {
    // mp-webhook no tiene CORS (lo llama Mercado Pago), así que el panel no lo
    // puede probar directo: se prueba desde acá. Sin deployar responde 404.
    const w = await fetch(`${SUPABASE_URL}/functions/v1/mp-webhook`).catch(() => null);
    const webhook = !!w && w.status !== 404;
    await w?.body?.cancel();
    if (!TOKEN) return json({ deployada: true, webhook, token: false });
    const r = await fetch("https://api.mercadopago.com/users/me", { headers: { Authorization: `Bearer ${TOKEN}` } });
    const yo = await r.json().catch(() => ({}));
    // Las cuentas de prueba también tienen tokens APP_USR-: se reconocen por la
    // etiqueta test_user (o el apodo TESTUSER…) que devuelve Mercado Pago.
    const esPrueba = TOKEN.startsWith("TEST-") || (Array.isArray(yo.tags) && yo.tags.includes("test_user"))
      || /^TESTUSER/i.test(String(yo.nickname || ""));
    const modo = esPrueba ? "prueba" : "produccion";
    return json({ deployada: true, webhook, token: true, modo, valido: r.ok, cuenta: r.ok ? (yo.nickname || null) : null });
  }

  // El checkout pide la Public Key para dibujar el formulario de tarjeta antes de
  // guardar el pedido. Es pública por diseño (va en el navegador de todos modos).
  if (cuerpo.accion === "config") {
    return json({ publicKey: TOKEN ? (dato(conf, "mp_public_key", "MP_PUBLIC_KEY") || null) : null });
  }

  if (!TOKEN) return json({ error: "Falta configurar Mercado Pago: cargá el token en el panel." }, 500);
  const orderId = String(cuerpo.orderId || "");
  if (!/^ORD-[A-Z0-9-]{4,40}$/.test(orderId)) return json({ error: "Pedido inválido." }, 400);

  // --- 1. El pedido, tal como quedó guardado -----------------------------
  const { data: fila, error: errPedido } = await db.from("ss_orders").select("id, status, data").eq("id", orderId).maybeSingle();
  if (errPedido) return json({ error: "No se pudo leer el pedido." }, 500);
  if (!fila) return json({ error: "No encontramos el pedido." }, 404);
  const o = fila.data || {};
  if (!P.cobraPorMP(o.pagoMetodo)) return json({ error: "Este pedido no es para pagar con Mercado Pago." }, 400);
  if (fila.status !== "nuevo" || (o.payments || []).length || o.mp?.estado === "approved") {
    return json({ error: "Este pedido ya tiene un pago registrado." }, 409);
  }

  // --- 2. El total, recalculado con los datos reales ---------------------
  const { data: tienda, error: errTienda } = await db.from("ss_store").select("products, config, discount_codes").eq("id", 1).single();
  if (errTienda || !tienda) return json({ error: "No se pudo leer el catálogo." }, 500);

  let subtotal = 0;
  const detalle: string[] = [];
  for (const item of o.items || []) {
    const prod = (tienda.products || []).find((p: { id: string }) => p.id === item.productId);
    const pres = prod && (prod.presentations || []).find((x: { id: string }) => x.id === item.presId);
    if (!pres || prod.visible === false || pres.visible === false) {
      return json({ error: `"${item.productName || item.productId}" ya no está disponible. Actualizá el carrito.` }, 409);
    }
    const qty = Math.floor(Number(item.qty));
    if (!(qty >= 1 && qty <= 999)) return json({ error: "Cantidad inválida en el pedido." }, 400);
    subtotal += P.priceForClient(pres, o.clientType) * qty;
    detalle.push(`${qty}× ${prod.name} ${pres.label}`);
  }
  if (!detalle.length) return json({ error: "El pedido no tiene productos." }, 400);

  let cupon = null;
  if (o.couponCode) {
    cupon = (tienda.discount_codes || []).find((c: { code: string }) => String(c.code).toUpperCase() === String(o.couponCode).toUpperCase()) || null;
    // `cuponReservado`: la base ya le descontó el uso a ESTE pedido al guardarlo.
    const motivo = P.motivoCuponInvalido(cupon, subtotal, null, {
      clientType: o.clientType, config: tienda.config, reservado: o.cuponReservado === true,
    });
    if (motivo) return json({ error: `Cupón ${o.couponCode}: ${motivo}.` }, 409);
  }

  const calc = P.calcularPedido({
    subtotal, clientType: o.clientType, cupon,
    entregaTipo: o.entregaTipo, zonaId: o.zonaId, config: tienda.config,
  });
  if (calc.belowMin) return json({ error: "El pedido no llega al mínimo de compra de tu perfil." }, 409);
  if (!(calc.total > 0)) return json({ error: "El total del pedido es inválido." }, 400);
  if (Math.abs(calc.total - Number(o.total)) > 1) {
    return json({ error: "Los precios cambiaron desde que armaste el carrito. Recargá la página y volvé a intentar.", total: calc.total }, 409);
  }

  // --- Tarjeta en la misma tienda ----------------------------------------
  if (cuerpo.accion === "tarjeta-preparar") {
    if (o.pagoMetodo !== "tarjeta") return json({ error: "Este pedido no es para pagar con tarjeta." }, 400);
    const publicKey = dato(conf, "mp_public_key", "MP_PUBLIC_KEY") || null;
    return json({ publicKey, total: calc.total, email: o.email || "" });
  }

  if (cuerpo.accion === "tarjeta-pagar") {
    if (o.pagoMetodo !== "tarjeta") return json({ error: "Este pedido no es para pagar con tarjeta." }, 400);
    // Un pago con tarjeta en curso no se repite: podría cobrarse dos veces.
    if (o.mp?.paymentId && ["in_process", "pending", "authorized"].includes(o.mp?.estado)) {
      return json({ error: "Ya hay un pago en proceso para este pedido. Esperá la confirmación por mail o escribinos." }, 409);
    }
    const t = cuerpo.tarjeta || {};
    const token = String(t.token || "");
    const cuotas = Math.floor(Number(t.installments) || 1);
    if (!/^[\w-]{10,200}$/.test(token)) return json({ error: "Faltan los datos de la tarjeta." }, 400);
    if (!(cuotas >= 1 && cuotas <= 24)) return json({ error: "Cantidad de cuotas inválida." }, 400);
    const ident = t.payer?.identification;
    const pago = {
      transaction_amount: calc.total,
      token,
      installments: cuotas,
      payment_method_id: String(t.payment_method_id || ""),
      issuer_id: t.issuer_id ? Number(t.issuer_id) || undefined : undefined,
      description: `Somos Setas — pedido ${orderId}`,
      external_reference: `ss:${orderId}`,
      notification_url: `${SUPABASE_URL}/functions/v1/mp-webhook`,
      statement_descriptor: (dato(conf, "mp_descriptor") || "SOMOS SETAS").slice(0, 22),
      payer: {
        email: String(t.payer?.email || o.email || ""),
        identification: ident?.type && ident?.number ? { type: String(ident.type), number: String(ident.number) } : undefined,
      },
      metadata: { tienda: "somos-setas", order_id: orderId, medio: "tarjeta" },
    };
    const r = await fetch("https://api.mercadopago.com/v1/payments", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        "Content-Type": "application/json",
        // El mismo token no se cobra dos veces aunque la clienta toque dos veces.
        "X-Idempotency-Key": `ss-${orderId}-${token.slice(-24)}`,
      },
      body: JSON.stringify(pago),
    });
    const res = await r.json().catch(() => ({}));
    if (!r.ok || !res.id) {
      console.error("Mercado Pago rechazó el pago con tarjeta", r.status, JSON.stringify(res));
      return json({ error: "No pudimos procesar la tarjeta. Revisá los datos o probá con otra." }, 502);
    }
    const err = await registrarPago(db, orderId, res);
    if (err) console.error("Pago hecho pero no registrado (lo registra el webhook)", orderId, res.id, err);
    return json({ estado: res.status, detalle: res.status_detail || "", paymentId: String(res.id) });
  }

  // --- 3. Preferencia de Checkout Pro ------------------------------------
  // Un solo renglón por el total: los descuentos y el envío ya están adentro y
  // así el monto cobrado es exactamente el del pedido.
  // Cada opción del checkout abre Mercado Pago limitado a ese medio.
  // account_money (saldo de Mercado Pago) no se puede excluir: Mercado Pago lo
  // rechaza ("account_money cannot be excluded") y no crea el link de pago.
  const TIPOS = ["credit_card", "debit_card", "prepaid_card", "ticket", "atm", "bank_transfer", "digital_currency"];
  const soloTipos = (permitidos: string[]) => ({ excluded_payment_types: TIPOS.filter((t) => !permitidos.includes(t)).map((id) => ({ id })) });
  const medios: Record<string, Record<string, unknown>> = {
    tarjeta:     { payment_methods: soloTipos(["credit_card", "debit_card", "prepaid_card"]) },
    efectivo:    { payment_methods: soloTipos(["ticket"]) },          // Rapipago / Pago Fácil
    mercadopago: {},                                                 // saldo y todo lo que ofrezca MP
    cuotas:      { purpose: "onboarding_credits" },                  // Cuotas sin Tarjeta (Mercado Crédito)
  };

  const sitio = sitioDe(req);
  const vuelta = `${sitio}/?pago=${encodeURIComponent(orderId)}`;
  const preferencia = {
    items: [{
      id: orderId,
      title: `Somos Setas — pedido ${orderId}`,
      description: detalle.join(", ").slice(0, 250),
      quantity: 1,
      currency_id: "ARS",
      unit_price: calc.total,
    }],
    payer: { name: o.name || undefined, email: o.email || undefined },
    external_reference: `ss:${orderId}`,
    notification_url: `${SUPABASE_URL}/functions/v1/mp-webhook`,
    back_urls: { success: vuelta, pending: vuelta, failure: vuelta },
    // Mercado Pago solo acepta la vuelta automática a direcciones https (en local, no).
    ...(sitio.startsWith("https://") ? { auto_return: "approved" } : {}),
    statement_descriptor: (dato(conf, "mp_descriptor") || "SOMOS SETAS").slice(0, 22),
    metadata: { tienda: "somos-setas", order_id: orderId, medio: o.pagoMetodo },
    ...medios[o.pagoMetodo],
  };
  const r = await fetch("https://api.mercadopago.com/checkout/preferences", {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(preferencia),
  });
  const pref = await r.json().catch(() => ({}));
  if (!r.ok || !pref.init_point) {
    console.error("Mercado Pago rechazó la preferencia", r.status, JSON.stringify(pref));
    return json({ error: "Mercado Pago no respondió. Probá de nuevo en un rato o finalizá por WhatsApp." }, 502);
  }

  const mp = { preferenceId: pref.id, estado: "pendiente", total: calc.total, creado: new Date().toISOString() };
  const { error: errGuardar } = await db.from("ss_orders").update({ data: { ...o, mp } }).eq("id", orderId);
  if (errGuardar) console.error("No se pudo guardar la preferencia en el pedido", errGuardar.message);

  return json({ url: pref.init_point });
});
