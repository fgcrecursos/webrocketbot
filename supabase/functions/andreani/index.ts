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

  return json({ error: "Acción desconocida." }, 400);
});
