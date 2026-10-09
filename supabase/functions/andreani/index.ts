// =====================================================================
// SOMOS SETAS — Edge Function: conexión con Andreani (cuenta PyME)
// =====================================================================
// Usa el "Credencial ID" que genera la cuenta PyME en pymes.andreani.com →
// Integraciones → WooCommerce. Es la credencial del plugin oficial de Andreani
// para WooCommerce, que habla con woocommerce-api-acom.andreani.com: con ella
// se cotiza, se crea el envío y se baja la etiqueta, sin el mínimo de envíos
// mensuales que pide la API corporativa. No queda atada a WordPress (el login
// solo manda la credencial). Se carga en el panel (Configuración → Cobros y
// envíos → Envíos con Andreani) y vive en ss_integraciones; nunca vuelve al
// navegador.
//
//   { accion: "estado" } → solo superadmin. Inicia sesión, lista los contratos
//     de la cuenta y cotiza 1 kg a Mendoza y a CABA. Sin secretos.
//
//   { accion: "cotizar", cp, pesoG?, valorDeclarado?, items? } → tarifas reales
//     de Andreani para ese CP (una por modo de entrega: sucursal, estándar…).
//     El paquete es la caja estándar con el peso de los productos (de pesoG o
//     de los ítems { productId, presId, qty } con el catálogo) más la caja.
//     Todavía no la usa la tienda: la clienta sigue pagando los montos de
//     Descuentos → Envíos.
//
// Crear el envío y bajar la etiqueta (endpoints Pyme/ShippingRegistration y
// Pyme/ticket) se suma cuando se vea la respuesta real de la cuenta: cada alta
// es un envío de verdad.
//
// Deploy (la tienda llama con la publishable key, que no es un JWT; "estado"
// verifica el superadmin por su cuenta):
//   supabase functions deploy andreani --no-verify-jwt
// =====================================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { dato, leerIntegraciones } from "../_shared/integraciones.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const API = "https://woocommerce-api-acom.andreani.com/api/v1";
const num = (v: unknown) => (Number(v) > 0 ? Number(v) : 0);
type Conf = Record<string, string>;

// deno-lint-ignore no-explicit-any
async function leerJson(r: Response): Promise<any> {
  try { return await r.json(); } catch { return null; }
}

// Inicia sesión con la credencial. Devuelve el token y los contratos de la cuenta.
// deno-lint-ignore no-explicit-any
async function login(conf: Conf): Promise<{ ok: boolean; token?: string; info?: any; error?: string }> {
  const cred = dato(conf, "andreani_credencial", "ANDREANI_CREDENCIAL");
  if (!cred) return { ok: false, error: "Falta cargar el Credencial ID." };
  try {
    const r = await fetch(`${API}/Login`, { method: "POST", headers: { Authorization: cred, "Content-Type": "application/json" } });
    const d = await leerJson(r);
    const info = d?.response;
    if (r.ok && info?.accessToken) return { ok: true, token: info.accessToken, info };
    if (r.status === 401 || r.status === 403) return { ok: false, error: "Andreani no reconoce el Credencial ID." };
    return { ok: false, error: d?.message || `Andreani respondió ${r.status}.` };
  } catch {
    return { ok: false, error: "No se pudo llegar a Andreani." };
  }
}

// Paquete a cotizar: la caja estándar con todo adentro.
export type Paquete = { gramos: number; valor: number; alto: number; ancho: number; largo: number };

function cajaDe(conf: Conf) {
  return {
    alto: num(dato(conf, "caja_alto_cm")) || 10,
    ancho: num(dato(conf, "caja_ancho_cm")) || 15,
    largo: num(dato(conf, "caja_largo_cm")) || 20,
    peso: num(dato(conf, "caja_peso_g")),
  };
}

// deno-lint-ignore no-explicit-any
function paqueteDeItems(conf: Conf, products: any[], items: any[]): Paquete {
  const caja = cajaDe(conf);
  let gramos = caja.peso, valor = 0;
  for (const it of items || []) {
    const p = (products || []).find((x) => x.id === it.productId);
    const pr = p && (p.presentations || []).find((x: { id: string }) => x.id === it.presId);
    const qty = Math.max(1, Math.floor(num(it.qty)) || 1);
    gramos += num(pr?.pesoG) * qty;
    valor += num(pr?.price) * qty;
  }
  return { gramos: Math.max(gramos, 100), valor, alto: caja.alto, ancho: caja.ancho, largo: caja.largo };
}

async function cotizar(conf: Conf, token: string, cp: string, paq: Paquete) {
  const body: Record<string, unknown> = {
    postal_code_origin: dato(conf, "rem_cp") || "5501",
    postal_code_destination: cp,
    products: [{
      quantity: 1,
      price: Math.round(paq.valor),
      dimensions: { width: paq.ancho, height: paq.alto, depth: paq.largo, grams: Math.round(paq.gramos) },
    }],
  };
  const origen = dato(conf, "andreani_sucursal_origen");
  if (origen) body.branch_code_origin = origen;
  try {
    const r = await fetch(`${API}/Pyme/rates`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Auth-Token": token },
      body: JSON.stringify(body),
    });
    const d = await leerJson(r);
    const rates = d?.response?.rates;
    if (r.ok && Array.isArray(rates) && rates.length) {
      // Andreani repite el modo "sucursal" (una por sucursal de destino): queda uno por modo, el más barato.
      const porModo = new Map<string, number>();
      for (const t of rates as { code: string; total: unknown }[]) {
        const total = Number(t.total);
        if (!Number.isFinite(total)) continue;
        if (!porModo.has(t.code) || total < porModo.get(t.code)!) porModo.set(t.code, total);
      }
      return { ok: true, tarifas: [...porModo].map(([modo, total]) => ({ modo, total })) };
    }
    return { ok: false, error: d?.message || (r.ok ? "Andreani no tiene tarifas para ese destino." : `Andreani respondió ${r.status}.`) };
  } catch {
    return { ok: false, error: "No se pudo llegar a Andreani." };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Usá POST." }, 405);

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const db = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  // deno-lint-ignore no-explicit-any
  let cuerpo: any = {};
  try { cuerpo = await req.json(); } catch { /* cuerpo inválido */ }

  if (cuerpo.accion === "estado") {
    // Con la sesión de quien llama: solo un superadmin prueba la cuenta.
    const comoUsuario = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
    });
    const { data: esSuper } = await comoUsuario.rpc("ss_is_superadmin");
    if (esSuper !== true) return json({ error: "Solo un superadmin." }, 403);

    const conf = await leerIntegraciones(db);
    const sesion = await login(conf);
    if (!sesion.ok) return json({ login: { ok: false, error: sesion.error } });
    const caja = cajaDe(conf);
    const paq: Paquete = { gramos: 1000, valor: 30000, alto: caja.alto, ancho: caja.ancho, largo: caja.largo };
    const [mendoza, caba] = await Promise.all([
      cotizar(conf, sesion.token!, "5500", paq),
      cotizar(conf, sesion.token!, "1425", paq),
    ]);
    const info = sesion.info || {};
    return json({
      login: { ok: true, error: null },
      cuenta: info.razonSocial || info.nombre || info.clientName || null,
      contratos: (info.contratos || []).map((c: { id?: unknown; modoDeEntregaNombre?: string; numero?: unknown }) =>
        ({ modo: c.modoDeEntregaNombre || "", id: c.id ?? null })),
      mendoza, caba,
    });
  }

  if (cuerpo.accion === "cotizar") {
    const cp = String(cuerpo.cp || "").trim().match(/^[a-z]?(\d{4})/i)?.[1];
    if (!cp) return json({ ok: false, error: "Código postal inválido." }, 400);
    const conf = await leerIntegraciones(db);
    const sesion = await login(conf);
    if (!sesion.ok) return json({ ok: false, error: sesion.error });
    let paq: Paquete;
    if (Array.isArray(cuerpo.items) && cuerpo.items.length) {
      const { data } = await db.from("ss_store").select("products").eq("id", 1).single();
      paq = paqueteDeItems(conf, data?.products || [], cuerpo.items.slice(0, 100));
    } else {
      const caja = cajaDe(conf);
      paq = { gramos: (num(cuerpo.pesoG) || 1000) + caja.peso, valor: num(cuerpo.valorDeclarado), alto: caja.alto, ancho: caja.ancho, largo: caja.largo };
    }
    return json({ ...(await cotizar(conf, sesion.token!, cp, paq)), paquete: paq });
  }

  if (cuerpo.accion === "sucursales") {
    // Sucursales de destino que da la API PyME para un CP (solo lectura).
    const cp = String(cuerpo.cp || "").trim().match(/^[a-z]?(\d{4})/i)?.[1];
    if (!cp) return json({ ok: false, error: "Código postal inválido." }, 400);
    const conf = await leerIntegraciones(db);
    const sesion = await login(conf);
    if (!sesion.ok) return json({ ok: false, error: sesion.error });
    const r = await fetch(`${API}/Branch?postalCode=${cp}`, { headers: { "X-Auth-Token": sesion.token!, "Content-Type": "application/json" } });
    return json({ ok: r.ok, status: r.status, respuesta: await leerJson(r) });
  }

  if (cuerpo.accion === "ultimos-envios") {
    // Últimos envíos de la cuenta en Andreani, para revisar desde la computadora.
    // Solo con el secreto ANDREANI_REVISION de la función (trae datos de clientes).
    const clave = Deno.env.get("ANDREANI_REVISION") || "";
    if (clave.length < 24 || req.headers.get("x-revision") !== clave) return json({ error: "No autorizado." }, 403);
    const conf = await leerIntegraciones(db);
    const sesion = await login(conf);
    if (!sesion.ok) return json({ ok: false, error: sesion.error });
    const headers = { "X-Auth-Token": sesion.token!, "Content-Type": "application/json" };
    if (cuerpo.etiqueta) {
      // ¿Andreani devuelve la etiqueta de ese envío? Solo informa tamaño y tipo.
      const t = await fetch(`${API}/Pyme/ticket`, { method: "POST", headers, body: JSON.stringify({ trackingNumbers: [String(cuerpo.etiqueta)] }) });
      const bytes = new Uint8Array(await t.arrayBuffer());
      return json({ status: t.status, bytes: bytes.length, inicio: new TextDecoder().decode(bytes.slice(0, 8)) });
    }
    const r = cuerpo.pedido
      ? await fetch(`${API}/Shipments/${encodeURIComponent(String(cuerpo.pedido))}`, { headers })
      : await fetch(`${API}/Shipments?page=1&pageSize=${Math.min(Number(cuerpo.cantidad) || 5, 20)}`, { headers });
    return json({ ok: r.ok, status: r.status, respuesta: await leerJson(r) });
  }

  if (cuerpo.accion === "crear-envio" || cuerpo.accion === "etiqueta") {
    // Crear un envío en Andreani (o bajar su etiqueta) desde un pedido: solo superadmin.
    const comoUsuario = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
    });
    const { data: esSuper } = await comoUsuario.rpc("ss_is_superadmin");
    if (esSuper !== true) return json({ error: "Solo un superadmin." }, 403);

    const orderId = String(cuerpo.orderId || "");
    const { data: enBase } = await db.from("ss_orders").select("id, data").eq("id", orderId).maybeSingle();
    // Un pedido del servidor de pruebas no se guarda en la base: llega con el
    // pedido que ve el panel y el envío se crea igual, sin guardar nada acá.
    const soloPantalla = !enBase && cuerpo.pedido && typeof cuerpo.pedido === "object";
    if (!enBase && !soloPantalla) return json({ ok: false, error: "No encontré el pedido en la base." });
    const fila = enBase || { id: orderId, data: cuerpo.pedido };
    // Datos de envío completados en el panel al crear el envío (solo estas claves):
    // se usan para el alta y quedan guardados en el pedido.
    const CLAVES_ENVIO = ["name", "telefono", "dni", "email", "calle", "numero", "pisoDepto", "city", "provincia", "postalCode", "sucursalAndreani"];
    const datos: Record<string, unknown> = {};
    for (const k of CLAVES_ENVIO) if (cuerpo.datos && k in cuerpo.datos) datos[k] = cuerpo.datos[k];
    // deno-lint-ignore no-explicit-any
    const pedido: any = { ...(fila.data || {}), ...datos };
    const conf = await leerIntegraciones(db);
    const sesion = await login(conf);
    if (!sesion.ok) return json({ ok: false, error: sesion.error });
    const headers = { "Content-Type": "application/json", "X-Auth-Token": sesion.token! };

    if (cuerpo.accion === "etiqueta") {
      if (!pedido.andreani?.pedidoId) return json({ ok: false, error: "El pedido todavía no tiene envío en Andreani." });
      // La etiqueta se pide con el número de seguimiento, que Andreani asigna un rato
      // después del alta: se busca el envío por el N° de pedido, como el plugin.
      let tracking = pedido.andreani.tracking || "";
      if (!tracking) {
        const s = await fetch(`${API}/Shipments/${encodeURIComponent(String(fila.id))}`, { headers });
        const env = (await leerJson(s))?.response;
        tracking = env?.trackingNumber || "";
        if (!tracking) {
          return json({ ok: false, error: `Andreani todavía no asignó el número de seguimiento (estado: ${env?.status || "sin dato"}). Probá de nuevo en unos minutos.` });
        }
        if (enBase) {
          const { data: actual } = await db.from("ss_orders").select("data").eq("id", fila.id).single();
          if (actual?.data?.andreani) await db.from("ss_orders").update({ data: { ...actual.data, andreani: { ...actual.data.andreani, tracking } } }).eq("id", fila.id);
        }
      }
      const r = await fetch(`${API}/Pyme/ticket`, { method: "POST", headers, body: JSON.stringify({ trackingNumbers: [String(tracking)] }) });
      const bytes = new Uint8Array(await r.arrayBuffer());
      const esPdf = bytes.length > 4 && String.fromCharCode(...bytes.slice(0, 4)) === "%PDF";
      if (!r.ok || !esPdf) {
        const texto = new TextDecoder().decode(bytes.slice(0, 500));
        return json({ ok: false, error: `Andreani no devolvió la etiqueta (${r.status}).`, detalle: texto });
      }
      let bin = "";
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.slice(i, i + 0x8000));
      return json({ ok: true, pdf: btoa(bin), tracking });
    }

    // ---- Alta del envío ----
    if (pedido.andreani?.pedidoId) return json({ ok: false, error: `Este pedido ya tiene envío en Andreani (${pedido.andreani.pedidoId}).` });
    const modo = pedido.entregaTipo === "sucursal" ? "sucursal" : pedido.entregaTipo === "domicilio" ? "estándar" : "";
    if (!modo) return json({ ok: false, error: "El pedido no es para enviar por Andreani (retiro en local)." });
    const sinTilde = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
    // deno-lint-ignore no-explicit-any
    const contrato = (sesion.info?.contratos || []).find((c: any) => sinTilde(String(c.modoDeEntregaNombre || "")) === sinTilde(modo));
    if (!contrato) return json({ ok: false, error: `La cuenta no tiene contrato de envío "${modo}".` });

    const nombre = String(pedido.name || "").trim();
    const partes = nombre.split(/\s+/);
    // Teléfono argentino sin +54, sin el 9 de celular y sin el 0 de larga distancia.
    const telefono = String(pedido.telefono || "").replace(/\D/g, "").replace(/^549?/, "").replace(/^0/, "");
    const faltan: string[] = [];
    if (partes.length < 2) faltan.push("nombre y apellido");
    if (telefono.length < 8) faltan.push("teléfono");
    const cp = String(pedido.postalCode || "").trim().match(/^[a-z]?(\d{4})/i)?.[1] || "";
    if (!cp) faltan.push("código postal");
    const codigoSucursal = String(cuerpo.codigoSucursal || pedido.sucursalAndreani?.codigo || "").trim();
    if (modo === "sucursal" && !codigoSucursal) faltan.push("sucursal de destino");
    if (modo === "estándar" && (!pedido.calle || !pedido.numero)) faltan.push("calle y número");
    if (faltan.length) return json({ ok: false, error: "Falta en el pedido: " + faltan.join(", ") + "." });
    // Andreani exige el mail del comercio en cada alta.
    if (!(dato(conf, "rem_email") || dato(conf, "mail_from"))) {
      return json({ ok: false, error: "Falta el mail del remitente: cargalo en Configuración → Cobros y envíos → Envíos con Andreani → Remitente." });
    }

    const { data: tienda } = await db.from("ss_store").select("products").eq("id", 1).single();
    const paq = paqueteDeItems(conf, tienda?.products || [], pedido.items || []);
    const origen: Record<string, string> = { postal_code: dato(conf, "rem_cp") || "5501" };
    const pin = dato(conf, "andreani_sucursal_origen");
    if (pin) origen.code_branch = pin;
    const body = {
      contract: { id_contract: contrato.id },
      price_shipment: Number(pedido.shippingCost) || 0,
      origin: origen,
      destination: {
        street: String(pedido.calle || "").trim(),
        number: String(pedido.numero || "").trim(),
        floor: String(pedido.pisoDepto || "").trim(),
        postal_code: cp,
        locality: String(pedido.city || pedido.sucursalAndreani?.localidad || "").trim(),
        code_branch: modo === "sucursal" ? codigoSucursal : "",
      },
      recipient: {
        name: partes[0], last_name: partes.slice(1).join(" "),
        phone_number: telefono, dni: String(pedido.dni || "").replace(/\D/g, ""), email: String(pedido.email || "").trim(),
      },
      // El alta lleva el bulto plano y en kilos (distinto del cotizador), como el plugin.
      products: [{
        price: Math.round(Number(pedido.subtotal) || paq.valor),
        quantity: 1,
        kgrams: Math.round(paq.gramos) / 1000,
        width: paq.ancho, depth: paq.largo, height: paq.alto,
      }],
      email_merchant: dato(conf, "rem_email") || dato(conf, "mail_from"),
      remito: String(fila.id),
    };
    // Sin reintentos: el alta crea un envío real y no es idempotente.
    const r = await fetch(`${API}/Pyme/ShippingRegistration`, { method: "POST", headers, body: JSON.stringify(body) });
    const texto = await r.text();
    // deno-lint-ignore no-explicit-any
    let d: any = null;
    try { d = JSON.parse(texto); } catch { /* respuesta no JSON */ }
    const pedidoId = d?.response?.pedidoId;
    if (!r.ok || !pedidoId) {
      console.error("[andreani] alta rechazada", r.status, texto.slice(0, 2000), JSON.stringify(body));
      // El motivo de Andreani, venga en el formato que venga.
      const errores = d?.errors || d?.response?.errors;
      const lista = Array.isArray(errores) ? errores.map((e: unknown) => typeof e === "string" ? e : JSON.stringify(e))
        : errores && typeof errores === "object" ? Object.entries(errores).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : v}`) : [];
      const motivo = [d?.message, d?.title, d?.detail, d?.response?.message, ...lista].filter((x) => x && x !== "Successful.").join(" · ")
        || texto.slice(0, 300);
      return json({ ok: false, error: `Andreani respondió ${r.status}${motivo ? ": " + motivo : "."}`, detalle: d, enviado: body });
    }
    const andreani = {
      pedidoId: String(pedidoId), numeroInterno: d.response.numeroInterno || null, modo,
      contrato: contrato.id, creado: new Date().toISOString(), respuesta: d.response,
    };
    // Relee y guarda solo la clave andreani, para no pisar otros cambios del pedido.
    if (soloPantalla) return json({ ok: true, andreani, guardado: false });
    const { data: actual } = await db.from("ss_orders").select("data").eq("id", fila.id).single();
    await db.from("ss_orders").update({ data: { ...(actual?.data || pedido), ...datos, andreani } }).eq("id", fila.id);
    return json({ ok: true, andreani, guardado: true });
  }

  return json({ error: "Acción desconocida." }, 400);
});
