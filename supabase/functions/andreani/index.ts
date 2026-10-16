// =====================================================================
// SOMOS SETAS — Edge Function: conexión con Andreani (cuenta PyME)
// =====================================================================
// La lógica de Andreani vive en _shared/andreani.ts (también la usa el envío
// automático al confirmarse un pago). Acá están las acciones del panel:
//
//   { accion: "estado" } → solo superadmin. Inicia sesión, lista los contratos
//     de la cuenta y cotiza 1 kg a Mendoza y a CABA. Sin secretos.
//   { accion: "cotizar", cp, pesoG?, valorDeclarado?, items? } → tarifas reales
//     de Andreani para ese CP (una por modo de entrega).
//   { accion: "sucursales", cp } → sucursales de destino de la API PyME.
//   { accion: "crear-envio", orderId, pedido?, datos? } → solo superadmin.
//     Crea el envío; `datos` son los datos de envío completados en el panel
//     y quedan guardados en el pedido. Un pedido del servidor de pruebas no
//     está en la base: llega en `pedido` y no se guarda nada.
//   { accion: "etiqueta", orderId, pedido? } → solo superadmin. Busca el
//     número de seguimiento (existe cuando el envío se pagó en el portal) y
//     devuelve la etiqueta en PDF.
//   { accion: "auto", orderId } → cualquier usuario del panel, al confirmar un
//     pedido a mano. Crea el envío solo si el interruptor andreani_auto está
//     encendido (mismo camino que el pago confirmado por Mercado Pago).
//   { accion: "ultimos-envios", cantidad? | pedido? | etiqueta? } → revisión
//     desde la computadora, con el header x-revision = secreto ANDREANI_REVISION.
//
// Deploy (la tienda llama con la publishable key, que no es un JWT; las
// acciones del panel verifican el superadmin por su cuenta):
//   supabase functions deploy andreani --no-verify-jwt
// =====================================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { leerIntegraciones } from "../_shared/integraciones.ts";
import {
  API, cabeceras, cajaDe, cotizar, crearEnvio, envioAutomatico, guardarEnPedido, buscarSeguimiento,
  leerJson, login, num, paqueteDeItems, type Paquete,
} from "../_shared/andreani.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-revision",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const cp4 = (v: unknown) => String(v || "").trim().match(/^[a-z]?(\d{4})/i)?.[1] || "";

// Datos de envío que el panel puede completar al crear el envío.
const CLAVES_ENVIO = ["name", "telefono", "dni", "email", "calle", "numero", "pisoDepto", "city", "provincia", "postalCode", "sucursalAndreani"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Usá POST." }, 405);

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const db = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  // deno-lint-ignore no-explicit-any
  let cuerpo: any = {};
  try { cuerpo = await req.json(); } catch { /* cuerpo inválido */ }

  // Con la sesión de quien llama: ¿es superadmin?
  const esSuperadmin = async () => {
    const comoUsuario = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
    });
    const { data } = await comoUsuario.rpc("ss_is_superadmin");
    return data === true;
  };

  if (cuerpo.accion === "estado") {
    if (!(await esSuperadmin())) return json({ error: "Solo un superadmin." }, 403);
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
      contratos: (info.contratos || []).map((c: { id?: unknown; modoDeEntregaNombre?: string }) =>
        ({ modo: c.modoDeEntregaNombre || "", id: c.id ?? null })),
      mendoza, caba,
    });
  }

  if (cuerpo.accion === "cotizar") {
    const cp = cp4(cuerpo.cp);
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
    const cp = cp4(cuerpo.cp);
    if (!cp) return json({ ok: false, error: "Código postal inválido." }, 400);
    const conf = await leerIntegraciones(db);
    const sesion = await login(conf);
    if (!sesion.ok) return json({ ok: false, error: sesion.error });
    const r = await fetch(`${API}/Branch?postalCode=${cp}`, { headers: cabeceras(sesion) });
    return json({ ok: r.ok, status: r.status, respuesta: await leerJson(r) });
  }

  if (cuerpo.accion === "ultimos-envios") {
    // Trae datos de clientes: solo con el secreto ANDREANI_REVISION.
    const clave = Deno.env.get("ANDREANI_REVISION") || "";
    if (clave.length < 24 || req.headers.get("x-revision") !== clave) return json({ error: "No autorizado." }, 403);
    const conf = await leerIntegraciones(db);
    const sesion = await login(conf);
    if (!sesion.ok) return json({ ok: false, error: sesion.error });
    if (cuerpo.etiqueta) {
      // ¿Andreani devuelve la etiqueta de ese seguimiento? Solo informa tamaño y tipo.
      const t = await fetch(`${API}/Pyme/ticket`, { method: "POST", headers: cabeceras(sesion), body: JSON.stringify({ trackingNumbers: [String(cuerpo.etiqueta)] }) });
      const bytes = new Uint8Array(await t.arrayBuffer());
      return json({ status: t.status, bytes: bytes.length, inicio: new TextDecoder().decode(bytes.slice(0, 8)) });
    }
    const r = cuerpo.pedido
      ? await fetch(`${API}/Shipments/${encodeURIComponent(String(cuerpo.pedido))}`, { headers: cabeceras(sesion) })
      : await fetch(`${API}/Shipments?page=1&pageSize=${Math.min(Number(cuerpo.cantidad) || 5, 20)}`, { headers: cabeceras(sesion) });
    return json({ ok: r.ok, status: r.status, respuesta: await leerJson(r) });
  }

  // Envío automático al confirmar un pedido a mano desde el panel (pedidos por
  // WhatsApp, sin cobro online). Lo puede pedir cualquier usuario del panel: la
  // prueba es que con su sesión pueda leer el pedido (ss_orders está cerrada por
  // RLS). Lo demás lo decide el servidor sobre la fila real: el estado tiene que
  // ser confirmado o en preparación, y envioAutomatico mira el interruptor, que
  // salga por Andreani y que no tenga envío ya.
  if (cuerpo.accion === "auto") {
    const orderId = String(cuerpo.orderId || "");
    const comoUsuario = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
    });
    const { data: visible } = await comoUsuario.from("ss_orders").select("id").eq("id", orderId).maybeSingle();
    if (!visible) return json({ error: "Sin acceso a ese pedido." }, 403);
    const { data: fila } = await db.from("ss_orders").select("status").eq("id", orderId).maybeSingle();
    if (!["confirmado", "preparacion"].includes(fila?.status)) return json({ ok: true, omitido: "estado" });
    await envioAutomatico(db, orderId);
    const { data: despues } = await db.from("ss_orders").select("data").eq("id", orderId).maybeSingle();
    return json({ ok: true, andreani: despues?.data?.andreani || null });
  }

  if (cuerpo.accion === "crear-envio" || cuerpo.accion === "etiqueta") {
    if (!(await esSuperadmin())) return json({ error: "Solo un superadmin." }, 403);

    const orderId = String(cuerpo.orderId || "");
    const { data: enBase } = await db.from("ss_orders").select("id, data").eq("id", orderId).maybeSingle();
    // Un pedido del servidor de pruebas no se guarda en la base: llega con el
    // pedido que ve el panel y se trabaja con ese, sin guardar nada acá.
    const soloPantalla = !enBase && cuerpo.pedido && typeof cuerpo.pedido === "object";
    if (!enBase && !soloPantalla) return json({ ok: false, error: "No encontré el pedido en la base." });
    const datos: Record<string, unknown> = {};
    for (const k of CLAVES_ENVIO) if (cuerpo.datos && k in cuerpo.datos) datos[k] = cuerpo.datos[k];
    // deno-lint-ignore no-explicit-any
    const pedido: any = { ...((enBase || { data: cuerpo.pedido }).data || {}), ...datos };
    const conf = await leerIntegraciones(db);
    const sesion = await login(conf);
    if (!sesion.ok) return json({ ok: false, error: sesion.error });

    if (cuerpo.accion === "etiqueta") {
      if (!pedido.andreani?.pedidoId) return json({ ok: false, error: "El pedido todavía no tiene envío en Andreani." });
      let tracking = pedido.andreani.tracking || "";
      if (!tracking) {
        const s = await buscarSeguimiento(sesion, orderId);
        tracking = s.tracking;
        if (!tracking) {
          return json({ ok: false, sinPagar: true, error: `Andreani todavía no asignó el número de seguimiento (estado: ${s.estado || "sin dato"}). Si no lo pagaste, pagalo en pymes.andreani.com → Ver mis envíos.` });
        }
        if (enBase) await guardarEnPedido(db, orderId, { andreani: { ...pedido.andreani, tracking } });
      }
      const r = await fetch(`${API}/Pyme/ticket`, { method: "POST", headers: cabeceras(sesion), body: JSON.stringify({ trackingNumbers: [String(tracking)] }) });
      const bytes = new Uint8Array(await r.arrayBuffer());
      const esPdf = bytes.length > 4 && String.fromCharCode(...bytes.slice(0, 4)) === "%PDF";
      if (!r.ok || !esPdf) {
        return json({ ok: false, error: `Andreani no devolvió la etiqueta (${r.status}).`, detalle: new TextDecoder().decode(bytes.slice(0, 500)) });
      }
      let bin = "";
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.slice(i, i + 0x8000));
      return json({ ok: true, pdf: btoa(bin), tracking });
    }

    // ---- Alta del envío ----
    const r = await crearEnvio(db, conf, sesion, orderId, pedido);
    if (!r.ok) return json(r);
    if (soloPantalla) return json({ ok: true, andreani: r.andreani, guardado: false });
    await guardarEnPedido(db, orderId, { ...datos, andreani: r.andreani });
    return json({ ok: true, andreani: r.andreani, guardado: true });
  }

  return json({ error: "Acción desconocida." }, 400);
});
