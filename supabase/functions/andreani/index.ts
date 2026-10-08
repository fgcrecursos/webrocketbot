// =====================================================================
// SOMOS SETAS — Edge Function: conexión con Andreani
// =====================================================================
// Usa la cuenta cargada en el panel (Configuración → Cobros y envíos → Envíos
// con Andreani), que vive en ss_integraciones. Nada de esto vuelve al navegador.
//
//   { accion: "estado" } → solo superadmin. Prueba la cuenta: inicia sesión en
//     la API con usuario y contraseña, y cotiza un envío de 1 kg a la Ciudad de
//     Mendoza con cada contrato. Devuelve qué anduvo y qué no, sin secretos.
//
//   { accion: "cotizar", cp, entregaTipo, pesoG?, valorDeclarado?, items? }
//     → precio real de Andreani para ese CP. El peso sale de pesoG o de los
//     ítems ({ productId, presId, qty }) con el catálogo, más la caja estándar.
//     Para cotizar alcanza con número de cliente y contrato (no usa la
//     contraseña). Todavía no la usa la tienda: los costos que paga la clienta
//     siguen siendo los de Descuentos → Envíos.
//
// API de Andreani: login con Basic auth en /login (devuelve el token en el
// header x-authorization-token); cotizador en /v1/tarifas. Pruebas en
// apisqa.andreani.com, producción en apis.andreani.com (campo "Entorno").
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

const BASES = { prueba: "https://apisqa.andreani.com", produccion: "https://apis.andreani.com" };
const num = (v: unknown) => (Number(v) > 0 ? Number(v) : 0);

type Conf = Record<string, string>;
const baseDe = (conf: Conf) => (dato(conf, "andreani_entorno") === "produccion" ? BASES.produccion : BASES.prueba);

// Inicia sesión en la API. Devuelve el token o el motivo del rechazo.
export async function login(conf: Conf): Promise<{ ok: boolean; token?: string; error?: string }> {
  const usuario = dato(conf, "andreani_usuario", "ANDREANI_USUARIO");
  const clave = dato(conf, "andreani_password", "ANDREANI_PASSWORD");
  if (!usuario || !clave) return { ok: false, error: "Falta el usuario o la contraseña de la API." };
  try {
    const r = await fetch(`${baseDe(conf)}/login`, { headers: { Authorization: "Basic " + btoa(`${usuario}:${clave}`) } });
    const token = r.headers.get("x-authorization-token") || "";
    await r.body?.cancel();
    if (r.ok && token) return { ok: true, token };
    if (r.status === 401 || r.status === 403) return { ok: false, error: "Andreani rechazó el usuario o la contraseña." };
    return { ok: false, error: `Andreani respondió ${r.status}.` };
  } catch {
    return { ok: false, error: "No se pudo llegar a Andreani." };
  }
}

// Bulto a cotizar: kilos, volumen en cm³ y valor declarado en pesos.
export type Bulto = { kilos: number; volumen: number; valorDeclarado: number };

export async function cotizar(conf: Conf, cp: string, entregaTipo: string, bulto: Bulto) {
  const cliente = dato(conf, "andreani_cliente");
  const contrato = dato(conf, entregaTipo === "sucursal" ? "andreani_contrato_sucursal" : "andreani_contrato_domicilio");
  if (!cliente || !contrato) return { ok: false, error: `Falta el número de cliente o el contrato de envío a ${entregaTipo}.` };
  const q = new URLSearchParams({
    cpDestino: cp, contrato, cliente,
    "bultos[0][kilos]": String(bulto.kilos),
    "bultos[0][volumen]": String(Math.round(bulto.volumen)),
    "bultos[0][valorDeclarado]": String(Math.round(bulto.valorDeclarado)),
  });
  const origen = dato(conf, "andreani_sucursal_origen");
  if (origen && /^\d+$/.test(origen)) q.set("sucursalOrigen", origen);
  try {
    const r = await fetch(`${baseDe(conf)}/v1/tarifas?${q}`);
    // deno-lint-ignore no-explicit-any
    const d: any = await r.json().catch(() => null);
    const total = Number(d?.tarifaConIva?.total);
    if (r.ok && Number.isFinite(total)) {
      return { ok: true, total, sinIva: Number(d?.tarifaSinIva?.total) || null, pesoAforado: Number(d?.pesoAforado) || null };
    }
    return { ok: false, error: d?.message || d?.detail || `Andreani respondió ${r.status}.` };
  } catch {
    return { ok: false, error: "No se pudo llegar a Andreani." };
  }
}

// Peso, volumen y valor de un carrito con el catálogo, más la caja estándar.
// deno-lint-ignore no-explicit-any
export function bultoDeItems(conf: Conf, products: any[], items: any[]): Bulto {
  let gramos = num(dato(conf, "caja_peso_g")), valor = 0, volItems = 0;
  for (const it of items || []) {
    const p = (products || []).find((x) => x.id === it.productId);
    const pr = p && (p.presentations || []).find((x: { id: string }) => x.id === it.presId);
    const qty = Math.max(1, Math.floor(num(it.qty)) || 1);
    gramos += num(pr?.pesoG) * qty;
    valor += num(pr?.price) * qty;
    volItems += num(pr?.altoCm) * num(pr?.anchoCm) * num(pr?.largoCm) * qty;
  }
  const caja = num(dato(conf, "caja_alto_cm")) * num(dato(conf, "caja_ancho_cm")) * num(dato(conf, "caja_largo_cm"));
  return { kilos: Math.max(gramos, 100) / 1000, volumen: Math.max(caja, volItems, 1000), valorDeclarado: valor };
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
    const prueba: Bulto = { kilos: 1, volumen: 3000, valorDeclarado: 30000 };
    const [sesion, sucursal, domicilio] = await Promise.all([
      login(conf),
      cotizar(conf, "5500", "sucursal", prueba),
      cotizar(conf, "5500", "domicilio", prueba),
    ]);
    return json({
      entorno: dato(conf, "andreani_entorno") === "produccion" ? "produccion" : "prueba",
      login: { ok: sesion.ok, error: sesion.error || null },
      sucursal, domicilio,
    });
  }

  if (cuerpo.accion === "cotizar") {
    const cp = String(cuerpo.cp || "").trim().match(/^[a-z]?(\d{4})/i)?.[1];
    if (!cp) return json({ ok: false, error: "Código postal inválido." }, 400);
    const entregaTipo = cuerpo.entregaTipo === "sucursal" ? "sucursal" : "domicilio";
    const conf = await leerIntegraciones(db);
    let bulto: Bulto;
    if (Array.isArray(cuerpo.items) && cuerpo.items.length) {
      const { data } = await db.from("ss_store").select("products").eq("id", 1).single();
      bulto = bultoDeItems(conf, data?.products || [], cuerpo.items.slice(0, 100));
    } else {
      const g = num(cuerpo.pesoG) || 1000;
      bulto = { kilos: (g + num(dato(conf, "caja_peso_g"))) / 1000, volumen: 3000, valorDeclarado: num(cuerpo.valorDeclarado) };
    }
    return json({ ...(await cotizar(conf, cp, entregaTipo, bulto)), bulto });
  }

  return json({ error: "Acción desconocida." }, 400);
});
