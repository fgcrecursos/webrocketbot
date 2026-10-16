// =====================================================================
// SOMOS SETAS — Andreani (cuenta PyME): cotizar, crear envíos, seguimiento
// =====================================================================
// Lo usan la función andreani (panel) y registrar-pago.ts (envío automático
// cuando se confirma un pago). Habla con la API del plugin oficial de Andreani
// para WooCommerce, con el "Credencial ID" de la cuenta PyME guardado en
// ss_integraciones (andreani_credencial).
//
// Circuito de una cuenta PyME: el alta crea el envío en estado "created"; hay
// que PAGARLO en pymes.andreani.com → Ver mis envíos (la API no paga). Recién
// ahí Andreani asigna el número de seguimiento, y con ese número se baja la
// etiqueta.
// =====================================================================

import { dato, leerIntegraciones } from "./integraciones.ts";

export const API = "https://woocommerce-api-acom.andreani.com/api/v1";
export const PORTAL_ENVIOS = "https://pymes.andreani.com/ver-envios";
export const num = (v: unknown) => (Number(v) > 0 ? Number(v) : 0);
export type Conf = Record<string, string>;
// deno-lint-ignore no-explicit-any
type Db = any;

// deno-lint-ignore no-explicit-any
export async function leerJson(r: Response): Promise<any> {
  try { return await r.json(); } catch { return null; }
}

// deno-lint-ignore no-explicit-any
export type Sesion = { ok: boolean; token?: string; info?: any; error?: string };

// Inicia sesión con la credencial. Devuelve el token y los contratos de la cuenta.
export async function login(conf: Conf): Promise<Sesion> {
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

export const cabeceras = (s: Sesion) => ({ "Content-Type": "application/json", "X-Auth-Token": s.token! });

// Paquete: la caja estándar con todo adentro.
export type Paquete = { gramos: number; valor: number; alto: number; ancho: number; largo: number };

export function cajaDe(conf: Conf) {
  return {
    alto: num(dato(conf, "caja_alto_cm")) || 10,
    ancho: num(dato(conf, "caja_ancho_cm")) || 15,
    largo: num(dato(conf, "caja_largo_cm")) || 20,
    peso: num(dato(conf, "caja_peso_g")),
  };
}

// deno-lint-ignore no-explicit-any
export function paqueteDeItems(conf: Conf, products: any[], items: any[]): Paquete {
  const caja = cajaDe(conf);
  let gramos = caja.peso, valor = 0;
  for (const it of items || []) {
    const p = (products || []).find((x) => x.id === it.productId);
    const pr = p && (p.presentations || []).find((x: { id: string }) => x.id === it.presId);
    const qty = Math.max(1, Math.floor(num(it.qty)) || 1);
    gramos += (num(pr?.pesoG) || num(it.pesoG)) * qty;
    valor += num(pr?.price) * qty;
  }
  return { gramos: Math.max(gramos, 100), valor, alto: caja.alto, ancho: caja.ancho, largo: caja.largo };
}

export async function cotizar(conf: Conf, token: string, cp: string, paq: Paquete) {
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

// Sale por Andreani la entrega en sucursal y el domicilio fuera de Gran Mendoza
// (zona "otra"); en Gran Mendoza el reparto a domicilio es propio.
// deno-lint-ignore no-explicit-any
export const saleConAndreani = (p: any) =>
  p?.entregaTipo === "sucursal" || (p?.entregaTipo === "domicilio" && (!p.zonaId || p.zonaId === "otra"));

// Número de seguimiento de un envío (se asigna cuando se paga en el portal).
export async function buscarSeguimiento(sesion: Sesion, orderId: string): Promise<{ tracking: string; estado: string }> {
  const s = await fetch(`${API}/Shipments/${encodeURIComponent(orderId)}`, { headers: cabeceras(sesion) });
  const env = (await leerJson(s))?.response;
  return { tracking: String(env?.trackingNumber || ""), estado: String(env?.status || "") };
}

// deno-lint-ignore no-explicit-any
export type ResultadoAlta = { ok: true; andreani: any } | { ok: false; error: string; detalle?: unknown; enviado?: unknown };

// Arma el envío con los datos del pedido y lo crea en Andreani. No guarda nada.
// deno-lint-ignore no-explicit-any
export async function crearEnvio(db: Db, conf: Conf, sesion: Sesion, orderId: string, pedido: any): Promise<ResultadoAlta> {
  if (pedido.andreani?.pedidoId) return { ok: false, error: `Este pedido ya tiene envío en Andreani (${pedido.andreani.pedidoId}).` };
  const modo = pedido.entregaTipo === "sucursal" ? "sucursal" : pedido.entregaTipo === "domicilio" ? "estándar" : "";
  if (!modo) return { ok: false, error: "El pedido no es para enviar por Andreani (retiro en local)." };
  const sinTilde = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  // deno-lint-ignore no-explicit-any
  const contrato = (sesion.info?.contratos || []).find((c: any) => sinTilde(String(c.modoDeEntregaNombre || "")) === sinTilde(modo));
  if (!contrato) return { ok: false, error: `La cuenta no tiene contrato de envío "${modo}".` };

  const partes = String(pedido.name || "").trim().split(/\s+/);
  // Teléfono argentino sin +54, sin el 9 de celular y sin el 0 de larga distancia.
  const telefono = String(pedido.telefono || "").replace(/\D/g, "").replace(/^549?/, "").replace(/^0/, "");
  const faltan: string[] = [];
  if (partes.length < 2) faltan.push("nombre y apellido");
  if (telefono.length < 8) faltan.push("teléfono");
  const cp = String(pedido.postalCode || "").trim().match(/^[a-z]?(\d{4})/i)?.[1] || "";
  if (!cp) faltan.push("código postal");
  const codigoSucursal = String(pedido.sucursalAndreani?.codigo || "").trim();
  if (modo === "sucursal" && !codigoSucursal) faltan.push("sucursal de destino");
  if (modo === "estándar" && (!pedido.calle || !pedido.numero)) faltan.push("calle y número");
  if (faltan.length) return { ok: false, error: "Falta en el pedido: " + faltan.join(", ") + "." };
  // Andreani exige el mail del comercio en cada alta.
  const mailComercio = dato(conf, "rem_email") || dato(conf, "mail_from");
  if (!mailComercio) {
    return { ok: false, error: "Falta el mail del remitente: cargalo en Configuración → Cobros y envíos → Envíos con Andreani → Remitente." };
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
    email_merchant: mailComercio,
    remito: String(orderId),
  };
  // Sin reintentos: el alta crea un envío real y no es idempotente.
  const r = await fetch(`${API}/Pyme/ShippingRegistration`, { method: "POST", headers: cabeceras(sesion), body: JSON.stringify(body) });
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
    return { ok: false, error: `Andreani respondió ${r.status}${motivo ? ": " + motivo : "."}`, detalle: d, enviado: body };
  }
  return {
    ok: true,
    andreani: {
      pedidoId: String(pedidoId), numeroInterno: d.response.numeroInterno || null, modo,
      contrato: contrato.id, creado: new Date().toISOString(), respuesta: d.response,
    },
  };
}

// Guarda en el pedido la clave andreani (y los datos de envío completados),
// releyendo la fila para no pisar otros cambios.
export async function guardarEnPedido(db: Db, orderId: string, cambios: Record<string, unknown>) {
  const { data: actual } = await db.from("ss_orders").select("data").eq("id", orderId).single();
  if (!actual) return;
  await db.from("ss_orders").update({ data: { ...(actual.data || {}), ...cambios } }).eq("id", orderId);
}

// Envío automático al confirmarse el pago (registrar-pago.ts). Solo con el
// interruptor andreani_auto encendido. Nunca rompe el registro del pago: si
// algo falla, queda anotado en el pedido para hacerlo a mano desde el panel.
export async function envioAutomatico(db: Db, orderId: string): Promise<void> {
  try {
    const conf = await leerIntegraciones(db);
    if (dato(conf, "andreani_auto") !== "si") return;
    const { data: fila } = await db.from("ss_orders").select("id, data").eq("id", orderId).maybeSingle();
    const pedido = fila?.data;
    if (!pedido || pedido.prueba || !saleConAndreani(pedido) || pedido.andreani?.pedidoId) return;
    const sesion = await login(conf);
    const r: ResultadoAlta = sesion.ok
      ? await crearEnvio(db, conf, sesion, orderId, pedido)
      : { ok: false, error: sesion.error || "No se pudo iniciar sesión en Andreani." };
    await guardarEnPedido(db, orderId, {
      andreani: r.ok ? { ...r.andreani, automatico: true } : { error: r.error, intento: new Date().toISOString(), automatico: true },
    });
  } catch (e) {
    console.error("[andreani] envío automático", orderId, e);
  }
}
