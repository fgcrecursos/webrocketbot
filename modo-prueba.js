// =====================================================================
// SOMOS SETAS — Modo prueba (servidor de pruebas de Vercel)
// =====================================================================
// Las ramas que no son main se publican en *.vercel.app y leen la MISMA base
// que la tienda real. Para poder recorrer el checkout sin consecuencias, en esos
// dominios (o con ?prueba=1) este archivo:
//   - no deja salir ninguna escritura a la base (pedidos, cupones, catálogo,
//     panel): responde como si se hubiera guardado;
//   - simula Mercado Pago: la tarjeta usa un formulario simulado (titular APRO
//     aprueba, OTHE rechaza) y los demás medios abren una pantalla para elegir
//     cómo termina el pago. Con ?pk=TEST-… se dibuja el formulario real;
//   - enciende el cobro con Mercado Pago y completa el alias si falta;
//   - apaga el Meta Pixel y muestra una cinta "Servidor de pruebas".
//
// Mercado Pago REAL con la cuenta de prueba (botón en la cinta, o ?mpreal=1):
// el pedido sí se guarda en la base, pero marcado data.prueba = true y con el
// nombre "PRUEBA — …"; mp-crear-pago y el webhook hablan con Mercado Pago de
// verdad, y el servidor NUNCA confirma un pedido de prueba ni registra su
// cobro (no descuenta stock ni suma en Facturación). Se ven y se borran en
// Configuración → Cobros y envíos → Pedidos de prueba.
// En somossetas.com.ar no hace nada.
// Tiene que cargarse ANTES que supabase-client.js (envuelve fetch).
// =====================================================================
(function () {
  var q = new URLSearchParams(location.search);
  var host = location.hostname;
  var activo = /\.vercel\.app$/.test(host) || q.get("prueba") === "1";
  try {
    if (q.get("prueba") === "0") sessionStorage.removeItem("ss_modo_prueba");
    else if (activo) sessionStorage.setItem("ss_modo_prueba", "1");
    else activo = sessionStorage.getItem("ss_modo_prueba") === "1";
  } catch (e) {}
  if (/(^|\.)somossetas\.com\.ar$/.test(host)) activo = false;
  if (!activo) return;

  window.__modoPrueba = true;
  var pk = q.get("pk");
  try { if (pk) sessionStorage.setItem("ss_prueba_pk", pk); else pk = sessionStorage.getItem("ss_prueba_pk"); } catch (e) {}
  var mpReal = false;
  try {
    if (q.get("mpreal") === "1") sessionStorage.setItem("ss_prueba_mp", "real");
    if (q.get("mpreal") === "0") sessionStorage.removeItem("ss_prueba_mp");
    mpReal = sessionStorage.getItem("ss_prueba_mp") === "real";
  } catch (e) {}
  window.__modoPruebaMpReal = mpReal;
  // Ids de pedidos de prueba que el panel puede borrar (los carga el panel).
  window.__idsPrueba = window.__idsPrueba || new Set();

  // ---------- Base y funciones simuladas ----------
  // RPC que pasan a la base de verdad. ss_integraciones_guardar es la única
  // escritura permitida: las credenciales viven en una sola base para los dos
  // sitios, y guardarlas no cambia nada de lo que ven las clientas (el cobro con
  // Mercado Pago se enciende aparte, en el interruptor del panel real).
  var LECTURAS_RPC = ["ss_disponibilidad", "ss_integraciones_estado", "ss_integraciones_claves", "ss_integraciones_guardar"];
  var real = window.fetch.bind(window);
  var resp = function (body, status) {
    return Promise.resolve(new Response(body == null ? null : JSON.stringify(body),
      { status: status || 200, headers: { "Content-Type": "application/json" } }));
  };
  var demora = function (body, ms) { return new Promise(function (ok) { setTimeout(function () { ok(resp(body)); }, ms); }); };
  window.__pruebaPedidos = {};
  window.__pruebaLog = [];

  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : (input && input.url) || String(input);
    var metodo = ((init && init.method) || (input && input.method) || "GET").toUpperCase();
    var cuerpo = function () { try { return JSON.parse((init && init.body) || "{}"); } catch (e) { return {}; } };

    // Borrar un pedido de prueba desde el panel: único borrado que pasa.
    if (metodo === "DELETE" && url.indexOf("/rest/v1/ss_orders") >= 0) {
      var idBorrar = decodeURIComponent((url.match(/[?&]id=eq\.([^&]+)/) || [])[1] || "");
      if (idBorrar && window.__idsPrueba.has(idBorrar)) return real(input, init);
    }

    if (url.indexOf("/rest/v1/") >= 0 && metodo !== "GET" && metodo !== "HEAD") {
      var rpc = (url.match(/\/rest\/v1\/rpc\/([\w]+)/) || [])[1];
      if (!rpc || LECTURAS_RPC.indexOf(rpc) < 0) {
        // Lo que hace la tienda (pedido, uso de cupón) se simula para poder
        // recorrer el checkout. Cualquier otro guardado (panel: configuración,
        // credenciales, catálogo…) falla con un aviso claro, para que nadie
        // crea que se guardó algo que no se guardó.
        // El alta de la tienda es un POST simple; las ediciones del panel son
        // upsert (Prefer: resolution=merge-duplicates) o PATCH.
        var h = (init && init.headers) || {};
        var prefer = String((typeof h.get === "function" ? h.get("Prefer") : (h.Prefer || h.prefer)) || "");
        var deLaTienda = url.indexOf("/rest/v1/ss_orders") >= 0 && metodo === "POST" && prefer.indexOf("merge-duplicates") < 0
          || rpc === "increment_coupon_use";
        if (!deLaTienda) {
          window.__pruebaLog.push({ rechazado: metodo + " " + url.replace(/^https?:\/\/[^/]+/, "") });
          return resp({ code: "PRUEBA", message: "En el servidor de pruebas no se guarda nada. Cargalo en el panel de www.somossetas.com.ar.", details: null, hint: null }, 403);
        }
        if (url.indexOf("/rest/v1/ss_orders") >= 0) {
          var fila = cuerpo(); if (fila && fila.id) window.__pruebaPedidos[fila.id] = fila.data;
          // Mercado Pago real: el pedido va a la base, marcado como de prueba.
          if (mpReal && fila && fila.id && fila.data) {
            fila.data.prueba = true;
            fila.data.name = "PRUEBA — " + String(fila.data.name || "").replace(/^PRUEBA — /, "");
            window.__pruebaLog.push({ pedidoDePrueba: fila.id });
            return real(input, Object.assign({}, init, { body: JSON.stringify(fila) }));
          }
        }
        window.__pruebaLog.push({ bloqueado: metodo + " " + url.replace(/^https?:\/\/[^/]+/, "") });
        return resp(null, metodo === "POST" ? 201 : 204);
      }
    }

    // Andreani solo inicia sesión y cotiza (no crea envíos): siempre real, para
    // poder probar la cuenta desde acá.
    if (url.indexOf("/functions/v1/andreani") >= 0) return real(input, init);
    if (url.indexOf("/functions/v1/mp-crear-pago") >= 0) {
      var b = cuerpo();
      // El estado (¿está deployada?, ¿acepta el token?) es solo lectura: siempre real.
      if (mpReal || b.accion === "estado") return real(input, init);
      var pedido = window.__pruebaPedidos[b.orderId] || {};
      if (b.accion === "config") return demora({ publicKey: pk || "PRUEBA" }, 300);
      if (b.accion === "estado") return demora({ deployada: true, webhook: true, token: true, modo: "prueba", valido: true, cuenta: "SIMULADA" }, 300);
      if (b.accion === "tarjeta-preparar") return demora({ publicKey: pk || "PRUEBA", total: pedido.total || 0, email: pedido.email || "" }, 300);
      if (b.accion === "tarjeta-pagar") {
        var titular = String((b.tarjeta && (b.tarjeta.cardholderName || (b.tarjeta.payer && b.tarjeta.payer.first_name))) || "").trim();
        var rechazo = /^(OTHE|RECHAZ)/i.test(titular);
        window.__pruebaLog.push({ cobroSimulado: b.orderId, cuotas: b.tarjeta && b.tarjeta.installments, rechazo: rechazo });
        return demora(rechazo ? { estado: "rejected", detalle: "cc_rejected_insufficient_amount" }
                              : { estado: "approved", detalle: "accredited", paymentId: "PRUEBA" }, 1200);
      }
      return demora({ url: location.pathname + "?mp=" + encodeURIComponent(b.orderId || "")
        + "&total=" + encodeURIComponent(pedido.total || 0) + "&medio=" + encodeURIComponent(pedido.pagoMetodo || "") }, 600);
    }
    if (url.indexOf("/functions/v1/") >= 0) return demora({ ok: true, prueba: true }, 300);

    // El catálogo real, con el cobro encendido y un alias de ejemplo si falta.
    if (url.indexOf("/rest/v1/ss_store") >= 0) {
      return real(input, init).then(function (r) {
        return r.clone().json().then(function (data) {
          var f = Array.isArray(data) ? data[0] : data;
          if (f && f.config) {
            f.config = Object.assign({}, f.config, {
              mercadoPagoActivo: true,
              transferAlias: f.config.transferAlias || "ALIAS.DE.EJEMPLO",
            });
          }
          return new Response(JSON.stringify(data), { status: r.status, headers: { "Content-Type": "application/json" } });
        }).catch(function () { return r; });
      });
    }
    return real(input, init);
  };

  // ---------- Formulario de tarjeta simulado (sin ?pk=) ----------
  if (!pk && !mpReal) {
    window.__demoTarjeta = function (el, opciones) {
      var total = opciones.total;
      var pesos = function (n) { return "$" + Math.round(n).toLocaleString("es-AR"); };
      var cuotas = [1, 3, 6, 12].map(function (c) {
        return '<option value="' + c + '">' + (c === 1 ? "1 pago de " + pesos(total) + " (sin interés)" : c + " cuotas · con interés") + '</option>';
      }).join("");
      el.innerHTML =
        '<form class="prueba-tj" novalidate>' +
        '<span class="prueba-etq">Formulario simulado de Mercado Pago</span>' +
        '<div class="field"><label>Número de tarjeta</label><input name="numero" inputmode="numeric" autocomplete="off" placeholder="1234 1234 1234 1234"/><span class="field-hint prueba-marca"></span></div>' +
        '<div class="field-row"><div class="field"><label>Vencimiento</label><input name="venc" inputmode="numeric" placeholder="MM/AA" maxlength="5"/></div>' +
        '<div class="field"><label>Código de seguridad</label><input name="cvv" inputmode="numeric" placeholder="123" maxlength="4"/></div></div>' +
        '<div class="field"><label>Nombre del titular</label><input name="titular" placeholder="APRO aprueba · OTHE rechaza"/></div>' +
        '<div class="field-row"><div class="field"><label>DNI del titular</label><input name="dni" inputmode="numeric" placeholder="12345678"/></div>' +
        '<div class="field"><label>Cuotas</label><select name="cuotas">' + cuotas + '</select></div></div>' +
        '<p class="field-hint prueba-cuotas" style="margin:-8px 0 14px"></p>' +
        '<button type="submit" class="btn-primary" style="width:100%;justify-content:center">Pagar ' + pesos(total) + '</button>' +
        '</form>';
      var f = el.querySelector("form"), marca = el.querySelector(".prueba-marca"), aviso = el.querySelector(".prueba-cuotas");
      f.numero.addEventListener("input", function () {
        var d = f.numero.value.replace(/\D/g, "").slice(0, 16);
        f.numero.value = d.replace(/(.{4})/g, "$1 ").trim();
        marca.textContent = /^4/.test(d) ? "Visa" : /^5[1-5]/.test(d) ? "Mastercard" : /^3[47]/.test(d) ? "American Express" : "";
      });
      f.venc.addEventListener("input", function () {
        var d = f.venc.value.replace(/\D/g, "").slice(0, 4);
        f.venc.value = d.length > 2 ? d.slice(0, 2) + "/" + d.slice(2) : d;
      });
      f.cuotas.addEventListener("change", function () {
        aviso.textContent = f.cuotas.value === "1" ? "" : "En cuotas, el interés lo cobra el banco o Mercado Pago y lo paga quien compra. Somos Setas cobra " + pesos(total) + ".";
      });
      f.addEventListener("submit", function (e) {
        e.preventDefault();
        var d = f.numero.value.replace(/\D/g, "");
        if (d.length < 15 || f.venc.value.length < 5 || f.cvv.value.length < 3 || !f.titular.value.trim() || f.dni.value.length < 7) {
          marca.textContent = "Completá todos los datos de la tarjeta."; return;
        }
        var btn = f.querySelector("button"); btn.disabled = true; btn.textContent = "Procesando…";
        opciones.onSubmit({
          token: "prueba_" + Date.now() + "_tok", installments: Number(f.cuotas.value),
          payment_method_id: /^4/.test(d) ? "visa" : "master", cardholderName: f.titular.value,
          payer: { identification: { type: "DNI", number: f.dni.value } },
        }).catch(function () { btn.disabled = false; btn.textContent = "Pagar " + pesos(total); });
      });
      return function () { el.innerHTML = ""; };
    };
  }

  // ---------- Cinta y pantalla que reemplaza al checkout de Mercado Pago ----------
  var css =
    ".prueba-cinta{position:fixed;left:0;right:0;bottom:0;z-index:99999;background:#2b2420;color:#fff;font:600 12px/1.4 var(--sans,sans-serif);padding:7px 16px;text-align:center}" +
    ".prueba-cinta b{color:#ffb067}.prueba-cinta a{color:#fff;text-decoration:underline;text-underline-offset:3px}.wa-fab{bottom:44px!important}" +
    ".prueba-etq{display:inline-block;font:700 10px var(--sans,sans-serif);letter-spacing:.16em;text-transform:uppercase;color:#9a5a12;background:rgba(239,121,17,.14);padding:4px 8px;border-radius:4px;margin-bottom:14px}" +
    ".prueba-sim{position:fixed;inset:0;z-index:99998;background:#f3efe9;display:grid;place-items:center;padding:24px 16px 60px;overflow:auto}" +
    ".prueba-sim-card{background:#fff;border:1px solid rgba(46,45,44,.24);border-radius:10px;max-width:460px;width:100%;padding:28px}" +
    ".prueba-sim-card h1{font:700 22px/1.2 var(--display,sans-serif);margin:0 0 8px}.prueba-sim-card p{font-size:14px;line-height:1.55;color:#55534F;margin:0 0 14px}" +
    ".prueba-sim-total{display:flex;justify-content:space-between;align-items:baseline;padding:14px 0;margin:6px 0 18px;border-top:1px solid rgba(46,45,44,.12);border-bottom:1px solid rgba(46,45,44,.12);font-size:14px}" +
    ".prueba-sim-total strong{font:700 24px var(--display,sans-serif)}.prueba-sim-btns{display:grid;gap:10px}.prueba-sim-btns a{text-align:center;text-decoration:none;justify-content:center}";
  var medios = { tarjeta: "Tarjeta de crédito o débito", efectivo: "Efectivo (Rapipago / Pago Fácil)", mercadopago: "Mercado Pago", cuotas: "Cuotas sin Tarjeta" };
  document.addEventListener("DOMContentLoaded", function () {
    var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
    var cinta = document.createElement("div");
    cinta.className = "prueba-cinta";
    cinta.innerHTML = mpReal
      ? "<b>Servidor de pruebas</b> · Mercado Pago REAL con la cuenta de prueba: los pedidos se guardan como PRUEBA y no descuentan stock · "
        + '<a href="?mpreal=0">Volver a simulado</a>'
      : "<b>Servidor de pruebas</b> · no se guardan pedidos ni cambios y Mercado Pago está simulado · "
        + '<a href="?mpreal=1">Probar con Mercado Pago real (cuenta de prueba)</a>';
    if (mpReal) cinta.style.background = "#5a2a8a";
    document.body.appendChild(cinta);

    var mp = q.get("mp");
    if (mp && !mpReal) {
      var id = mp.replace(/[^\w-]/g, ""), total = Number(q.get("total") || 0), medio = q.get("medio") || "";
      var efectivo = medio === "efectivo";
      var vuelta = function (estado) {
        return location.pathname + "?pago=" + encodeURIComponent(id) + "&status=" + estado + (efectivo ? "&payment_type=ticket" : "");
      };
      var sim = document.createElement("div");
      sim.className = "prueba-sim";
      sim.innerHTML = '<div class="prueba-sim-card"><span class="prueba-etq">Simulación</span>' +
        (efectivo
          ? '<h1>Acá se genera el cupón de pago</h1>' +
            '<p>En la tienda real, Mercado Pago le muestra a la clienta el cupón con el código para pagar en efectivo en Rapipago o Pago Fácil. Elegí qué pasa para ver qué ve al volver.</p>'
          : '<h1>Acá se abre Mercado Pago</h1>' +
            '<p>En la tienda real, la clienta sigue en Mercado Pago' + (medios[medio] ? ' con <strong>' + medios[medio] + '</strong>' : '') +
            '. Elegí cómo termina el pago para ver qué ve al volver.</p>') +
        '<div class="prueba-sim-total"><span>Pedido <span class="mono">' + id + '</span></span><strong>$' + Math.round(total).toLocaleString("es-AR") + '</strong></div>' +
        (efectivo
          ? '<div class="prueba-sim-btns"><a class="btn-primary" href="' + vuelta("pending") + '">Cupón generado (falta pagarlo)</a>' +
            '<a class="btn-ghost" href="' + vuelta("approved") + '">Cupón ya pagado</a></div></div>'
          : '<div class="prueba-sim-btns"><a class="btn-primary" href="' + vuelta("approved") + '">Pago aprobado</a>' +
            '<a class="btn-ghost" href="' + vuelta("in_process") + '">Pago en proceso</a>' +
            '<a class="btn-ghost" href="' + vuelta("rejected") + '">Pago rechazado</a></div></div>');
      document.body.appendChild(sim);
    }
  });
})();
