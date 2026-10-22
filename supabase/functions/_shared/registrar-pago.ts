// =====================================================================
// SOMOS SETAS — Registrar en el pedido un pago de Mercado Pago
// =====================================================================
// Lo usan mp-webhook (cuando Mercado Pago avisa) y mp-crear-pago (cuando la
// clienta paga con tarjeta en la tienda y la respuesta llega en el momento).
// Es idempotente: el mismo pago registrado dos veces no duplica el cobro.
//
// Pago aprobado → se agrega como cobro (metodo "Mercado Pago", así lo ven
// Control de pagos y Facturación) y el pedido pasa de "nuevo" a "confirmado".
// Si el monto no alcanza el total, se registra pero NO se confirma.
// Al confirmarse, si "Crear el envío solo" está encendido, se crea el envío en
// Andreani (ver _shared/andreani.ts).
// Devuelve "" si salió bien, o el motivo del error.
// =====================================================================

import { envioAutomatico } from "./andreani.ts";

// deno-lint-ignore no-explicit-any
type Db = any;

// dd/mm/aaaa en hora de Argentina, como los cobros que se cargan a mano.
const fechaAR = (d: Date) =>
  d.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Argentina/Buenos_Aires" });

// deno-lint-ignore no-explicit-any
export async function registrarPago(db: Db, orderId: string, pago: any): Promise<string> {
  // --- 2. El pedido ------------------------------------------------------
  const { data: fila, error } = await db.from("ss_orders").select("id, status, data").eq("id", orderId).maybeSingle();
  if (error) return error.message || "no se pudo leer el pedido";
  if (!fila) { console.error("Pago de un pedido que no existe", orderId, pago.id); return ""; }

  const o = fila.data || {};
  const payments = Array.isArray(o.payments) ? o.payments : [];
  const yaRegistrado = payments.some((p: { mpPaymentId?: string }) => p.mpPaymentId === String(pago.id));
  const total = Number(o.total) || 0;
  const monto = Number(pago.transaction_amount) || 0;

  const mp = {
    ...(o.mp || {}),
    paymentId: String(pago.id),
    estado: pago.status,                // approved | pending | in_process | rejected | cancelled | refunded | charged_back
    detalle: pago.status_detail || "",
    medio: pago.payment_method_id || "",
    monto,
    montoOk: pago.currency_id === "ARS" && monto >= total - 1,
    actualizado: new Date().toISOString(),
  };

  const cambios: { status?: string; data: Record<string, unknown> } = { data: { ...o, mp } };

  // Pedido de prueba (hecho desde el servidor de pruebas): solo se anota cómo
  // terminó el pago. NO se confirma (no descuenta stock) y NO se registra el
  // cobro (no suma en Facturación ni en Control de pagos). Si por algún motivo
  // llegara plata real (live_mode), queda marcado para revisar.
  if (o.prueba) {
    cambios.data.mp = { ...mp, prueba: true, liveMode: pago.live_mode === true,
      ...(pago.live_mode === true && pago.status === "approved" ? { revisar: "Pago REAL en un pedido de prueba" } : {}) };
    const { error: errPrueba } = await db.from("ss_orders").update(cambios).eq("id", orderId);
    if (errPrueba) { console.error("No se pudo actualizar el pedido de prueba", orderId, errPrueba.message); return errPrueba.message || "no se pudo actualizar"; }
    return "";
  }

  if (pago.status === "approved" && !yaRegistrado) {
    const aprobado = new Date(pago.date_approved || Date.now());
    // Lo que Mercado Pago se queda (comisión, cuotas que absorbe la tienda y
    // retenciones): el cobro sigue siendo por el precio del pedido, pero
    // Facturación cuenta lo que de verdad llega, monto − comisión.
    const neto = Number(pago.transaction_details?.net_received_amount);
    const comision = Number.isFinite(neto) && neto > 0 ? Math.round((monto - neto) * 100) / 100 : 0;
    const cobro = {
      ts: aprobado.getTime(),
      fecha: fechaAR(aprobado),
      monto,
      ...(comision > 0 ? { comision } : {}),
      metodo: "Mercado Pago",
      comprobante: `MP ${pago.id}`,
      mpPaymentId: String(pago.id),
      notas: `Cobro automático de Mercado Pago${mp.medio ? ` (${mp.medio})` : ""}`,
      registradoPor: "Mercado Pago (automático)",
      registradoTs: Date.now(),
    };
    const nuevos = [...payments, cobro];
    const pagado = nuevos.reduce((s: number, p: { monto?: number }) => s + (Number(p.monto) || 0), 0);
    cambios.data.payments = nuevos;
    // Mismo criterio que statusTrasPagos() del panel; "anulado" no se pisa.
    if (o.paymentStatus !== "anulado") cambios.data.paymentStatus = pagado >= total ? "pagado" : "parcial";
    // Solo un pago completo confirma el pedido; si no, queda para revisar.
    if (fila.status === "nuevo" && mp.montoOk) {
      cambios.status = "confirmado";
      cambios.data.status = "confirmado";
    }
  }

  // Si el cobro ya estaba (Mercado Pago avisa varias veces por el mismo pago),
  // solo se actualiza el estado. La condición del update evita que dos avisos
  // simultáneos registren el mismo cobro dos veces.
  let q = db.from("ss_orders").update(cambios).eq("id", orderId);
  if (pago.status === "approved" && !yaRegistrado) {
    // Sin lista de pagos, "contiene" da NULL y el update no se haría: ahí la
    // condición es que siga sin lista (el primer aviso que escriba la crea).
    q = Array.isArray(o.payments)
      ? q.not("data->payments", "cs", JSON.stringify([{ mpPaymentId: String(pago.id) }]))
      : q.is("data->payments", null);
  }
  const { data: actualizadas, error: errUpd } = await q.select("id");
  if (errUpd) { console.error("No se pudo actualizar el pedido", orderId, errUpd.message); return errUpd.message || "no se pudo actualizar"; }
  // Pedido recién confirmado por el pago: si está encendido, se crea el envío en
  // Andreani (queda para pagarlo en el portal). Nunca rompe el registro del pago.
  // Solo el aviso que de verdad actualizó la fila: si Mercado Pago avisa dos veces
  // a la vez, el segundo no cambia nada y no crea otro envío.
  if (cambios.status === "confirmado" && Array.isArray(actualizadas) && actualizadas.length) await envioAutomatico(db, orderId);
  return "";
}
