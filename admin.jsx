// =====================================================================
// SOMOS SETAS — Admin Panel
// =====================================================================

const { useState: useStateA, useEffect: useEffectA, useMemo: useMemoA, useRef: useRefA } = React;

// ---------- Paginado: las listas largas se ven de a 50 ----------
// usePaginado(lista, clave) corta la lista en páginas; `clave` son los filtros
// de la sección: si cambian, vuelve a la página 1. Si la lista se achica (un
// pedido que se anuló en otra computadora) la página se ajusta sola. Exportar,
// seleccionar todos y los totales siguen usando la lista completa.
const POR_PAGINA = 50;
function usePaginado(lista, clave = "") {
  const [pagina, setPagina] = useStateA(1);
  useEffectA(() => { setPagina(1); }, [clave]);
  const total = Math.max(1, Math.ceil(lista.length / POR_PAGINA));
  const actual = Math.min(pagina, total);
  return {
    visibles: lista.slice((actual - 1) * POR_PAGINA, actual * POR_PAGINA),
    pagina: actual, total, cantidad: lista.length, setPagina,
  };
}
// Barra de páginas: "51–100 de 748" y los números, con … cuando son muchas.
function Paginador({ pag, style }) {
  const ref = useRefA(null);
  if (pag.cantidad <= POR_PAGINA) return null;
  const ir = (n) => {
    pag.setPagina(n);
    // Vuelve al principio de la lista: sube las cajas con scroll propio que la
    // contienen y lleva la página hasta el panel.
    for (let el = ref.current && ref.current.parentElement; el && el !== document.body; el = el.parentElement) {
      if (el.scrollTop > 0) el.scrollTop = 0;
    }
    const panel = ref.current && (ref.current.closest(".panel") || ref.current.parentElement);
    if (panel && panel.getBoundingClientRect().top < 0) panel.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const nums = [];
  for (let n = 1; n <= pag.total; n++) {
    if (n === 1 || n === pag.total || Math.abs(n - pag.pagina) <= 2) nums.push(n);
    else if (nums[nums.length - 1] !== "…") nums.push("…");
  }
  const desde = (pag.pagina - 1) * POR_PAGINA + 1;
  const hasta = Math.min(pag.pagina * POR_PAGINA, pag.cantidad);
  return (
    <div ref={ref} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", padding: "14px 16px", ...style }}>
      <span style={{ fontSize: 13, color: "var(--ink-3)" }}>{desde}–{hasta} de {pag.cantidad}</span>
      <nav className="chip-row" aria-label="Páginas" style={{ gap: 6 }}>
        <button type="button" className="chip" disabled={pag.pagina === 1} onClick={() => ir(pag.pagina - 1)} aria-label="Página anterior">‹</button>
        {nums.map((n, i) => n === "…"
          ? <span key={"g" + i} style={{ alignSelf: "center", color: "var(--ink-3)" }}>…</span>
          : <button key={n} type="button" className={"chip" + (n === pag.pagina ? " is-active" : "")} aria-current={n === pag.pagina ? "page" : undefined} onClick={() => ir(n)}>{n}</button>)}
        <button type="button" className="chip" disabled={pag.pagina === pag.total} onClick={() => ir(pag.pagina + 1)} aria-label="Página siguiente">›</button>
      </nav>
    </div>
  );
}

// Quién puede hacer qué ya no se decide por email fijo: sale de la tabla ss_users
// y del catálogo de permisos de permissions.js (store.can("…")).

// Perfil comercial DECLARADO de un pedido, en orden de confianza: el que se
// guardó en el remito, el que el cliente eligió al comprar en la tienda
// (`clientType`) o, para remitos manuales anteriores a este campo, el que se
// deduce de la lista de precios que se usó. Vacío = nadie lo declaró nunca.
const tipoClienteDeclarado = (o) =>
  o?.remito?.tipoCliente
  || o?.clientType
  || (o?.remito?.lista === "mayorista" ? "mayorista" : "")
  || "";

// Tipo de cliente de un pedido. Manda lo declarado; recién si no hay dato se
// clasifica por el subtotal (mismos tramos que la tienda), que es lo que hacía
// el panel cuando el perfil no se guardaba en ningún lado. Así un mayorista que
// hizo una compra chica deja de contarse como minorista en los reportes.
const tipoClienteDe = (o) => {
  const declarado = tipoClienteDeclarado(o);
  if (declarado) return declarado;
  const sub = Number(o.subtotal) || (o.items || []).reduce((s, i) => s + (Number(i.price) || 0) * (Number(i.qty) || 0), 0);
  const t = (typeof getPricingTier === "function") ? getPricingTier(sub) : { id: null };
  return t.id === "distribuidor" ? "distribuidor" : t.id === "mayorista" ? "mayorista" : "minorista";
};
const TIPO_CLIENTE_LABEL = { minorista: "Minorista", mayorista: "Mayorista", distribuidor: "Distribuidor / Dietética" };
// En el remito impreso va la etiqueta que el cliente ve en la tienda ("Distribuidor"),
// no la interna de los reportes ("Distribuidor / Dietética").
const tipoClienteLabel = (id) =>
  (typeof clientTypeInfo === "function" ? clientTypeInfo(id)?.label : "") || TIPO_CLIENTE_LABEL[id] || "";

// Estados de un pedido, en el orden en que avanza. El valor es lo que se guarda en la
// columna `status` de ss_orders (sin tildes ni espacios); la etiqueta es lo que se ve.
const ESTADOS_PEDIDO = ["nuevo", "confirmado", "preparacion", "enviado", "entregado"];
const ESTADO_PEDIDO_LABEL = { preparacion: "en preparación" };
const estadoLabel = (s) => ESTADO_PEDIDO_LABEL[s] || s || "nuevo";
// Morado para "en preparación": pedido del cliente para distinguir de un vistazo los
// pedidos que se están armando (antes se veían igual que cualquier estado sin color).
const PREP_COLOR = { fg: "#6b3f96", line: "#8452b0", soft: "#f5eefb" };
// Amarillo para "nuevo": que el pedido recién entrado resalte en el selector de estado.
const NUEVO_COLOR = { fg: "#8a6400", line: "#e0ac00", soft: "#fff6d1" };

// Estado de cobro de un pedido. Vive en `paymentStatus`, pero los pedidos viejos
// no lo traen: ahí se deduce comparando lo pagado contra el total.
const PAGO_ESTADO_LABEL = { pendiente: "Pendiente", parcial: "Pago parcial", pagado: "Pagado", anulado: "Anulado", "cuenta-corriente": "Cuenta corriente" };
const PAGO_ESTADO_COLOR = { pendiente: "#c0392b", parcial: "#e8a317", pagado: "#2a9d5c", anulado: "#8a8a8a", "cuenta-corriente": "#1c6cae" };
const pagadoDe = (o) => (o.payments || []).reduce((s, p) => s + (Number(p.monto) || 0), 0);
const pagoEstadoDe = (o) => {
  if (o.paymentStatus) return o.paymentStatus;
  const total = Number(o.total) || 0, paid = pagadoDe(o);
  return (paid > 0 && paid >= total) ? "pagado" : paid > 0 ? "parcial" : "pendiente";
};
const pagoEstadoLabel = (p) => PAGO_ESTADO_LABEL[p] || p || "—";

// ---------------------------------------------------------------------
// COBRANZAS — la plata que entra, con su propia fecha
// ---------------------------------------------------------------------
// Un pago guarda la fecha dos veces: `ts` (el instante en que se cargó) y
// `fecha`, el string dd/mm/aaaa que sale impreso en el recibo y que se puede
// corregir a mano. Para la cobranza manda el string: es el que dice CUÁNDO se
// cobró de verdad cuando alguien registra hoy un pago de un remito de hace tres
// meses. El `ts` queda de respaldo por si la fecha vino vacía o ilegible.
const parseFechaAR = (s) => {
  const m = /^\s*(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})\s*$/.exec(String(s || ""));
  if (!m) return null;
  const d = Number(m[1]), mes = Number(m[2]);
  const a = Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]);
  // Mediodía: así ningún cambio de huso corre el cobro al día anterior.
  const dt = new Date(a, mes - 1, d, 12);
  if (dt.getFullYear() !== a || dt.getMonth() !== mes - 1 || dt.getDate() !== d) return null;
  return dt.getTime();
};
/** Cuándo se cobró: la fecha escrita en el pago; si no se puede leer, cuándo se cargó. */
const fechaCobroTs = (p, o) => {
  const escrita = parseFechaAR(p && p.fecha);
  if (escrita != null) return escrita;
  return Number(p && p.ts) || Number(o && o.ts) || 0;
};
/** AAAA-MM-DD → dd/mm/aaaa, que es como se guarda y se imprime la fecha de un pago. */
const fechaARDe = (ymd) => {
  const [a, m, d] = String(ymd || "").split("-");
  return `${d}/${m}/${a}`;
};
/** "AAAA-MM" de una fecha, para comparar a qué mes pertenece un remito o un cobro. */
const mesDeTs = (ts) => {
  const d = new Date(Number(ts) || 0);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
/** Lo que todavía se debe de un remito. Puede dar negativo si se pagó de más. */
const saldoDe = (o) => (Number(o.total) || 0) - pagadoDe(o);
/**
 * ¿Es cobranza atrasada? Es decir: entró en el período que se está mirando,
 * pero el remito que cancela quedó FUERA de ese período, más atrás en el tiempo.
 *
 * Se mide contra el período elegido y no contra el mes calendario: con el
 * filtro en "últimos 30 días", un remito del 20 de agosto cobrado el 3 de
 * septiembre está adentro del recorte, así que ese cobro no es atrasado aunque
 * el remito sea de otro mes. Sin período (el filtro en "Todo") no hay afuera:
 * nada es atrasado.
 */
const cobroAtrasado = (c, bounds) => !!bounds && c.tsPedido < bounds.from;

// Los medios de cobro que se administran: transferencia, efectivo y Mercado
// Pago (desde el 30/09/2026 la tienda cobra online; esos cobros los registra
// solo mp-webhook, pero también se pueden cargar a mano).
// "Nota de crédito" no está acá a propósito — no es un medio de cobro que se
// elija a mano, lo escribe el sistema al aplicar una nota (esCredito).
const METODOS_PAGO = ["Transferencia", "Efectivo", "Mercado Pago"];

/**
 * Las opciones de cualquier selector de método de pago del panel.
 * `actual` conserva el método de un pago viejo (MercadoPago, Otro, Nota de
 * crédito) para que abrir ese pago y guardarlo no se lo cambie sin querer:
 * la opción aparece marcada como histórica y no se puede elegir en un pago nuevo.
 */
function OpcionesMetodoPago({ actual }) {
  const historico = actual && !METODOS_PAGO.includes(actual) ? actual : null;
  return (
    <React.Fragment>
      {METODOS_PAGO.map((m) => <option key={m} value={m}>{m}</option>)}
      {historico && <option value={historico}>{historico} (histórico)</option>}
    </React.Fragment>
  );
}

/**
 * Lo que Mercado Pago se quedó de un cobro (comisión, cuotas que absorbe la
 * tienda y retenciones). Lo anota mp-webhook al registrar el pago; los cobros
 * del Checkout anteriores al 22/10/2026 se completaron con el dato real de
 * Mercado Pago. Control de pagos sigue mirando el monto entero (la clienta
 * pagó el precio); Facturación descuenta esto para contar lo que llega.
 */
const comisionDe = (p) => Math.max(Number(p && p.comision) || 0, 0);
const comisionDePedido = (o) => (o.payments || []).reduce((s, p) => s + comisionDe(p), 0);

/**
 * Todos los cobros registrados, uno por renglón: cada pago de cada remito con
 * su fecha de cobro, su cliente, su remito y el detalle con el que se cargó.
 * Es el libro de cobranzas del panel — lo que Facturación agrupaba en un total
 * por método, acá se ve movimiento por movimiento.
 *
 * El consumo interno queda afuera (no se le cobra a nadie) igual que en el
 * resto de Facturación; los remitos anulados entran marcados, porque un cobro
 * que existió tiene que seguir viéndose aunque después se anule el pedido.
 */
function cobrosDePedidos(orders) {
  const out = [];
  (orders || []).forEach((o) => {
    if (o.consumoInterno) return;
    (o.payments || []).forEach((p, i) => {
      const bruto = Number(p.monto) || 0;
      if (!bruto) return;
      // Facturación cuenta lo que llega: un cobro de Mercado Pago entra neto de
      // comisión. `bruto` es lo que pagó la clienta (el precio del pedido).
      const comision = comisionDe(p);
      const monto = bruto - comision;
      out.push({
        key: `${o.id}#${i}`, orderId: o.id, payIdx: i,
        ts: fechaCobroTs(p, o),
        tsPedido: Number(o.ts) || 0,
        cliente: o.name || (o.remito && o.remito.cliente) || "",
        dni: o.dni || (o.remito && o.remito.dni) || "",
        remito: (o.remito && o.remito.numero) || o.id,
        metodo: p.metodo || "Otro",
        esCredito: !!p.esCredito,
        notas: p.notas || "",
        comprobante: p.comprobante || "",
        registradoPor: p.registradoPor || "",
        registradoTs: Number(p.registradoTs) || 0,
        anulado: o.status === "anulado" || o.paymentStatus === "anulado",
        tipoCliente: tipoClienteDe(o),
        monto, bruto, comision,
      });
    });
  });
  // Del cobro más nuevo al más viejo; a igual fecha, primero el remito más nuevo.
  return out.sort((a, b) => (b.ts - a.ts) || (b.tsPedido - a.tsPedido));
}

// ---------------------------------------------------------------------
// CAMBIOS ENTRE MEDIOS — efectivo que se pasa a digital y al revés
// ---------------------------------------------------------------------
// El cobro queda registrado con el medio con el que pagó la clienta, pero
// después la plata puede cambiar de medio: el efectivo de varios cobros se
// deposita, o se saca efectivo de la cuenta. El total que entró no cambia; lo
// que cambia es cuánto queda en cada medio. Cada cambio vive en su propia tabla
// (ss_cambios_medio, ver supabase/cambios_medio_2026-10-29.sql), cuenta por SU
// fecha —igual que un cobro— y no se borra: si se cargó mal se anula.
// ---------------------------------------------------------------------
/** La fecha del cambio (AAAA-MM-DD) como instante, al mediodía: como los cobros. */
const cambioTs = (c) => {
  const [a, m, d] = String((c && c.fecha) || "").split("-").map(Number);
  return a && m && d ? new Date(a, m - 1, d, 12).getTime() : 0;
};
const cambioVigente = (c) => !c.anulado_ts;

/**
 * Los cobros por medio, corregidos por los cambios del período.
 * cobrado: { medio → monto } tal como se cobró. Devuelve, por medio, lo
 * cobrado, lo que entró y salió por cambios y con cuánto queda.
 */
function mediosConCambios(cobrado, cambios, bounds) {
  const out = {};
  const fila = (m) => (out[m] = out[m] || { cobrado: 0, entra: 0, sale: 0, queda: 0 });
  Object.entries(cobrado || {}).forEach(([m, v]) => { fila(m).cobrado += v; });
  let cantidad = 0, movido = 0;
  (cambios || []).forEach((c) => {
    if (!cambioVigente(c) || !enPeriodo(cambioTs(c), bounds)) return;
    const monto = Number(c.monto) || 0;
    fila(c.desde).sale += monto;
    fila(c.hacia).entra += monto;
    cantidad++; movido += monto;
  });
  Object.values(out).forEach((r) => { r.queda = r.cobrado + r.entra - r.sale; });
  return { porMedio: out, cantidad, movido };
}

/**
 * Lee y escribe los cambios entre medios. Va en vivo (Realtime) como los
 * pedidos. Si la tabla todavía no existe —falta correr el SQL— no rompe nada:
 * `falta` queda en true y Facturación sigue como antes.
 */
function useCambiosMedio(store) {
  const [lista, setLista] = useStateA([]);
  const [cargando, setCargando] = useStateA(true);
  const [falta, setFalta] = useStateA(false);
  const [error, setError] = useStateA("");

  const esFalta = (err) => !!err && (err.code === "PGRST205" || err.code === "42P01"
    || /ss_cambios_medio/.test(err.message || "") && /exist|schema cache/i.test(err.message || ""));

  // Servidor de pruebas (modo-prueba.js): la base se LEE de verdad, pero lo que
  // se carga o anula queda solo en este navegador (sessionStorage) y se mezcla
  // con lo real. Así se puede probar la cuenta completa sin tocar la base.
  const prueba = !!window.__modoPrueba;
  const CLAVE_PRUEBA = "ss_prueba_cambios_medio";
  const leerPrueba = () => {
    try { const v = JSON.parse(sessionStorage.getItem(CLAVE_PRUEBA) || "null"); if (v) return v; } catch (e) {}
    return { nuevos: [], anulados: {} };
  };
  const guardarPrueba = (v) => { try { sessionStorage.setItem(CLAVE_PRUEBA, JSON.stringify(v)); } catch (e) {} };
  const conPrueba = (filas) => {
    if (!prueba) return filas;
    const loc = leerPrueba();
    return [...loc.nuevos, ...filas].map((c) => (loc.anulados[c.id] ? { ...c, ...loc.anulados[c.id] } : c));
  };

  const cargar = React.useCallback(async () => {
    if (!window.sb) { setCargando(false); return; }
    const { data, error: err } = await window.sb.from("ss_cambios_medio").select("*").order("fecha", { ascending: false }).limit(5000);
    setCargando(false);
    if (err) {
      if (esFalta(err)) { setFalta(true); setLista([]); return; }
      setError(err.message || "No se pudieron leer los cambios entre medios.");
      return;
    }
    setFalta(false); setError("");
    setLista(conPrueba(data || []));
  }, []);

  useEffectA(() => {
    cargar();
    if (!window.sb || !window.sb.channel) return;
    const canal = window.sb.channel("ss_cambios_medio_live")
      .on("postgres_changes", { event: "*", schema: "public", table: "ss_cambios_medio" }, () => cargar())
      .subscribe();
    return () => { try { window.sb.removeChannel(canal); } catch (e) {} };
  }, [cargar]);

  const quien = () => (store.me && (store.me.nombre || store.me.email)) || store.userEmail || "";

  // Plata: se espera la base antes de dar el cambio por cargado.
  const registrar = async ({ fecha, desde, hacia, monto, notas }) => {
    if (prueba) {
      const fila = {
        id: "prueba-" + Date.now(), fecha, desde, hacia, monto, notas: notas || "", registrado_por: quien(),
        created_at: new Date().toISOString(), anulado_ts: null, anulado_por: null, anulado_motivo: null, prueba: true,
      };
      const loc = leerPrueba(); loc.nuevos.unshift(fila); guardarPrueba(loc);
      setLista((prev) => [fila, ...prev]);
      return { ok: true };
    }
    const { data, error: err } = await window.sb.from("ss_cambios_medio")
      .insert({ fecha, desde, hacia, monto, notas: notas || "", registrado_por: quien() })
      .select("*").single();
    if (err) return { ok: false, error: esFalta(err) ? "Falta crear la tabla de cambios en la base (supabase/cambios_medio_2026-10-29.sql)." : (err.message || "No se pudo guardar.") };
    setLista((prev) => [data, ...prev.filter((c) => c.id !== data.id)]);
    return { ok: true };
  };

  const anular = async (id, motivo) => {
    if (prueba) {
      const cambio = { anulado_ts: new Date().toISOString(), anulado_por: quien(), anulado_motivo: motivo || "" };
      const loc = leerPrueba(); loc.anulados[id] = cambio; guardarPrueba(loc);
      setLista((prev) => prev.map((c) => (c.id === id ? { ...c, ...cambio } : c)));
      return { ok: true };
    }
    const { data, error: err } = await window.sb.from("ss_cambios_medio")
      .update({ anulado_ts: new Date().toISOString(), anulado_por: quien(), anulado_motivo: motivo || "" })
      .eq("id", id).is("anulado_ts", null)
      .select("*");
    if (err) return { ok: false, error: err.message || "No se pudo anular." };
    if (!data || !data.length) { cargar(); return { ok: false, error: "No se anuló: puede que otra persona ya lo haya anulado. Se recargó la lista." }; }
    setLista((prev) => prev.map((c) => (c.id === id ? data[0] : c)));
    return { ok: true };
  };

  const borrarPrueba = () => { try { sessionStorage.removeItem(CLAVE_PRUEBA); } catch (e) {} cargar(); };

  return { lista, cargando, falta, error, registrar, anular, recargar: cargar, prueba, borrarPrueba };
}

// Tipos de entrega sin costo (retiro en local / en dietética).
const isFreeDelivery = (tipo) => tipo === "local" || tipo === "dietetica";
// Costo de envío por defecto para remitos, con los mismos montos que la tienda
// (config.envio, se editan en Descuentos → Envíos). Sucursal es un monto plano;
// domicilio varía por zona, así que se precarga con la zona "resto del país"
// (la más cara) y el admin lo ajusta a mano según la localidad real del pedido.
// Retiros (local/dietética) son gratis.
const shippingDefaultFor = (tipo, config) => {
  const envio = envioDe(config);
  return tipo === "domicilio" ? zonaEnvio("otra", envio.zonas).costo
    : tipo === "sucursal" ? envio.costoSucursal
    : 0;
};

// Tasa de descuento según el nombre del tramo. Se usa para RECALCULAR el monto del
// descuento sobre el subtotal ACTUAL del remito. Antes el monto quedaba congelado del
// pedido original: si después se editaban los ítems (bajaba el subtotal), el % mostrado
// salía mal (ej. un Mayorista 30% aparecía como 44%).
const tierRateFromName = (name) => {
  const n = (name || "").toString().trim().toLowerCase();
  if (n === "distribuidor") return 0.40;
  if (n === "mayorista") return 0.30;
  return 0;
};

// Listas de precios de los remitos manuales. El precio mayorista es opcional por
// presentación: si no está cargado se usa el minorista (el de la tienda).
const LISTAS_PRECIO = [
  { id: "minorista", label: "Precio minorista" },
  { id: "mayorista", label: "Precio mayorista" },
];
const presPriceFor = (pres, lista) => {
  if (!pres) return 0;
  if (lista === "mayorista" && Number(pres.priceMayorista) > 0) return Number(pres.priceMayorista);
  return Number(pres.price) || 0;
};

// Puntos de retiro en local. Al elegir uno se completa el "Domicilio de entrega".
const PUNTOS_RETIRO = [
  {
    id: "bendita",
    label: "Local Bendita — Ciudad de Mendoza",
    texto: "RETIRO EN LOCAL BENDITA\nSan Juan 481, Ciudad de Mendoza\nLun a Vie 9 a 20 hs · Sáb 9:30 a 13:30 hs",
  },
  {
    id: "hipodromo",
    label: "Laboratorio V. Hipódromo — Godoy Cruz",
    texto: "RETIRO EN LABORATORIO V. HIPÓDROMO\nGodoy Cruz\nLun a Vie 9 a 13 hs",
  },
];

// Redimensiona una imagen con canvas.
// Si es PNG (puede tener transparencia) → exporta como PNG.
// Si es JPG/WEBP/etc → exporta como JPEG comprimido.
// opts.opaco: exporta siempre JPEG (banners: un PNG de 3200 px pesaría varios MB).
// opts.originalHasta: si la imagen ya entra en maxSize y pesa menos que esto
// (bytes), se sube el archivo tal cual, sin recomprimir.
function resizeToBlob(file, maxSize = 900, quality = 0.82, opts = {}) {
  const isPng = file.type === "image/png" && !opts.opaco;
  const mimeOut = isPng ? "image/png" : "image/jpeg";
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const tiposWeb = { "image/jpeg": "jpg", "image/webp": "webp", "image/png": "png" };
        if (opts.originalHasta && tiposWeb[file.type] && file.size <= opts.originalHasta
            && Math.max(img.width, img.height) <= maxSize) {
          resolve({ blob: file, mimeOut: file.type, ext: tiposWeb[file.type], origW: img.width, origH: img.height });
          return;
        }
        const canvas = document.createElement("canvas");
        let { width, height } = img;
        if (width > height) {
          if (width > maxSize) { height = Math.round(height * maxSize / width); width = maxSize; }
        } else {
          if (height > maxSize) { width = Math.round(width * maxSize / height); height = maxSize; }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        // Para PNG: fondo transparente (no rellenar)
        // Para JPEG: fondo blanco para evitar negro en áreas alfa residuales
        if (!isPng) {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, width, height);
        }
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob((blob) => resolve({ blob, mimeOut, ext: isPng ? "png" : "jpg", origW: img.width, origH: img.height }), mimeOut, isPng ? undefined : quality);
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

// Banners: el hero ocupa todo el ancho (~1900 px en escritorio, el doble en
// pantallas retina). Con 1600 px al 80% se veían borrosos. Ahora el archivo
// se sube tal cual salvo que sea enorme (más de 3840 px o de 8 MB); recién
// ahí se achica, y al 95%.
const BANNER_MAX_PX = 3840;
const BANNER_MOBILE_MAX_PX = 2160;
const BANNER_CALIDAD = 0.95;
const BANNER_OPTS = { opaco: true, originalHasta: 8 * 1024 * 1024, conMedidas: true };
// Por debajo de esto el banner se ve borroso en un monitor común.
const BANNER_MIN_PX = 1920;
const BANNER_MOBILE_MIN_PX = 1080;
const avisoResolucion = (w, min) => w < min
  ? `La imagen mide ${w} px de ancho y se va a ver borrosa (mínimo ${min} px). Subí el archivo original de diseño, no uno descargado de la web o de WhatsApp.`
  : "";

// Panel desactualizado: el panel es una sola página y el código queda en
// memoria mientras la pestaña siga abierta. Si se publica una versión nueva,
// esa pestaña sigue usando la vieja hasta recargar (así se siguieron subiendo
// banners con la compresión vieja después del arreglo). Compara el ?v= de
// admin.jsx con el que trae hoy index.html.
const PANEL_VERSION = (document.querySelector('script[src^="admin.jsx"]')?.getAttribute("src") || "").split("?v=")[1] || "";
async function panelDesactualizado() {
  if (!PANEL_VERSION) return false;
  try {
    const html = await fetch(location.pathname + "?_=" + Date.now(), { cache: "no-store" }).then((r) => r.text());
    const v = (html.match(/admin\.jsx\?v=([\w-]+)/) || [])[1];
    return !!v && v !== PANEL_VERSION;
  } catch { return false; }
}
function usePanelDesactualizado() {
  const [viejo, setViejo] = useStateA(false);
  useEffectA(() => {
    let vivo = true;
    const revisar = () => panelDesactualizado().then((d) => { if (vivo && d) setViejo(true); });
    revisar();
    const t = setInterval(revisar, 120000);
    const alVolver = () => { if (document.visibilityState === "visible") revisar(); };
    document.addEventListener("visibilitychange", alVolver);
    return () => { vivo = false; clearInterval(t); document.removeEventListener("visibilitychange", alVolver); };
  }, []);
  return viejo;
}
// Antes de subir una imagen: con código viejo se comprimiría con las reglas viejas.
async function frenarSiPanelViejo() {
  if (!(await panelDesactualizado())) return false;
  if (confirm("Hay una versión nueva del panel y esta pestaña tiene la vieja. Recargá antes de subir la imagen (se pierden los cambios sin guardar de este formulario).\n\n¿Recargar ahora?")) location.reload();
  return true;
}

// Sube una imagen a Supabase Storage y devuelve la URL pública
async function uploadImage(file, folder = "productos", maxSize = 900, quality = 0.82, opts = {}) {
  const { blob, mimeOut, ext, origW, origH } = await resizeToBlob(file, maxSize, quality, opts);
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
  const { error } = await window.sb.storage.from("somos-setas").upload(path, blob, {
    contentType: mimeOut,
    cacheControl: "31536000",
  });
  if (error) throw error;
  const { data } = window.sb.storage.from("somos-setas").getPublicUrl(path);
  return opts.conMedidas ? { url: data.publicUrl, width: origW, height: origH } : data.publicUrl;
}

// =====================================================================
// LOGIN
// =====================================================================
function AdminLogin() {
  const [user, setUser] = useStateA("");
  const [pass, setPass] = useStateA("");
  const [err, setErr] = useStateA("");
  const [loading, setLoading] = useStateA(false);

  const submit = async (e) => {
    e?.preventDefault();
    setLoading(true);
    setErr("");
    const { error } = await window.sb.auth.signInWithPassword({ email: user, password: pass });
    if (error) setErr("Credenciales incorrectas. Verificá tu email y contraseña.");
    setLoading(false);
  };

  return (
    <div className="login-shell">
      <aside className="login-side">
        <div>
          <a href="#" aria-label="Somos Setas — Inicio">
            <img src="assets/logo-blanco.png" alt="Somos Setas" className="logo-img small"/>
          </a>
        </div>
        <div>
          <span className="eyebrow">Panel de gestión</span>
          <div className="display">Administrá tu <em>catálogo de hongos</em>, banners y pedidos en un solo lugar.</div>
        </div>
        <div className="login-foot">Acceso restringido a personal autorizado.</div>
      </aside>
      <div className="login-form-wrap">
        <form className="login-form" onSubmit={submit}>
          <h2>Ingresar al panel</h2>
          <p>Ingresá tus credenciales de administrador.</p>
          {err && <div className="err">{err}</div>}
          <div className="field">
            <label>Email</label>
            <input type="email" value={user} onChange={(e) => setUser(e.target.value)} autoFocus autoComplete="email"/>
          </div>
          <div className="field">
            <label>Contraseña</label>
            <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="current-password"/>
          </div>
          <button type="submit" className="btn-primary" disabled={loading}>{loading ? "Ingresando…" : "Iniciar sesión"}</button>
          <a href="#" className="back-home">← Volver al sitio</a>
        </form>
      </div>
    </div>
  );
}

// Sesión válida pero sin permisos cargados en ss_users: la persona se autenticó,
// pero nadie le dio acceso al panel todavía (o se lo dieron de baja).
function AdminSinAcceso({ store }) {
  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg)", padding: 24 }}>
      <div className="panel" style={{ maxWidth: 460, textAlign: "center", padding: "48px 36px" }}>
        <img src="assets/logo-vertical.png" alt="Somos Setas" style={{ height: 70, marginBottom: 20 }}/>
        <h3 className="display" style={{ fontSize: 26, margin: "0 0 10px" }}>Acceso no habilitado</h3>
        <p style={{ color: "var(--ink-3)", fontSize: 13, lineHeight: 1.55, margin: "0 0 6px" }}>
          Iniciaste sesión como <strong>{store.userEmail}</strong>, pero ese usuario todavía no tiene
          permisos asignados en el panel.
        </p>
        <p style={{ color: "var(--ink-3)", fontSize: 13, lineHeight: 1.55, margin: "0 0 22px" }}>
          Pedile a un administrador que te dé de alta en <strong>Usuarios</strong>.
        </p>
        <button className="btn-primary" onClick={() => { window.sb.auth.signOut(); navigate(""); }}>Cerrar sesión</button>
      </div>
    </div>
  );
}

// =====================================================================
// DASHBOARD HOME
// =====================================================================
function AdminDashboard({ store }) {
  const totalProducts = store.products.length;
  const activeBanners = store.banners.filter((b) => b.active).length;

  // Filtro de período. Las opciones, los límites y cómo se lee salen del único
  // filtro de tiempo del panel (ver "PERÍODO" más abajo).
  const { periodo, setPeriodo, bounds: periodBounds, activo: periodoActivo, limpiar: limpiarPeriodo } = usePeriodo("mes-actual");
  const meses = useMemoA(() => mesesDePedidos(store.orders), [store.orders]);

  const filteredOrders = useMemoA(() => {
    const list = store.orders || [];
    if (!periodBounds) return list;
    return list.filter(o => {
      const t = Number(o.ts) || 0;
      return t >= periodBounds.from && t <= periodBounds.to;
    });
  }, [store.orders, periodBounds]);

  // Los pedidos anulados no cuentan para facturación.
  const vigentes = filteredOrders.filter(o => o.status !== "anulado");
  const paidOf = (o) => (o.payments || []).reduce((s, p) => s + (Number(p.monto) || 0), 0);
  const facturado = vigentes.reduce((s, o) => s + (Number(o.total) || 0), 0);
  const cobrado   = vigentes.reduce((s, o) => s + Math.min(paidOf(o), Number(o.total) || 0), 0);
  const porCobrar = Math.max(facturado - cobrado, 0);
  const manualCount = filteredOrders.filter(o => o.origen === "manual").length;
  const webCount = filteredOrders.length - manualCount;
  const recentOrders = filteredOrders.slice(0, 5);

  const periodoLabel = () => labelDePeriodo(periodo);

  return (
    <div>
      <div className="admin-head">
        <div>
          <h1>Resumen</h1>
          <div className="sub">Vista general del estado del sitio.</div>
        </div>
        <div style={{display: "flex", gap: 8}}>
          <a href="#" className="btn-ghost">↗ Ver sitio</a>
        </div>
      </div>

      {/* Filtro de período */}
      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-head" style={{ gap: 10 }}>
          <BarraFiltros
            activos={periodoActivo ? [periodoLabel()] : []}
            onLimpiar={limpiarPeriodo}
          >
            <FiltroPeriodo periodo={periodo} onChange={setPeriodo} meses={meses} defecto="mes-actual" />
          </BarraFiltros>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-label">Productos</div>
          <div className="stat-val">{totalProducts}</div>
          <div className="stat-meta">En el catálogo activo</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Banners activos</div>
          <div className="stat-val">{activeBanners}<span style={{fontSize: 18, opacity: 0.4}}>/{store.banners.length}</span></div>
          <div className="stat-meta">Visibles en home</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Pedidos</div>
          <div className="stat-val">{filteredOrders.length}</div>
          <div className="stat-meta">{webCount} web + {manualCount} manual · {periodoLabel()}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Por cobrar</div>
          <div className="stat-val mono" style={{fontSize: 28, fontFamily: "var(--mono)", color: porCobrar > 0 ? "#c0392b" : "#2a9d5c"}}>{fmtPrice(porCobrar)}</div>
          <div className="stat-meta">Saldo pendiente · {periodoLabel()}</div>
        </div>
      </div>

      <div style={{display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 24}}>
        <div className="panel">
          <div className="panel-head">
            <h3>Últimos pedidos</h3>
            <button className="btn-ghost" onClick={() => navigate("admin/pedidos")}>Ver todos</button>
          </div>
          {recentOrders.length === 0 ? (
            <div style={{padding: 40, textAlign: "center", color: "var(--ink-3)", fontSize: 14}}>
              Aún no hay pedidos recibidos.
            </div>
          ) : (
            <table className="tbl">
              <thead><tr><th>N° Remito</th><th>Cliente</th><th>Items</th><th>Total</th><th>Estado</th></tr></thead>
              <tbody>
                {recentOrders.map((o) => (
                  <tr key={o.id}>
                    <td className="mono" style={{fontSize: 11}}>
                      <span style={{fontWeight: 700}}>{o.remito?.numero || "—"}</span>
                      <div style={{fontSize: 9, color: "var(--ink-3)"}}>{o.id}</div>
                    </td>
                    <td>{o.name || "—"}<div style={{fontSize: 11, color: "var(--ink-3)"}}>{o.city}</div></td>
                    <td>{o.items.reduce((s, i) => s + i.qty, 0)} prod.</td>
                    <td className="mono">{fmtPrice(o.total)}</td>
                    <td><span className={"tag " + (o.status === "preparacion" ? "violet" : "amber")}>{estadoLabel(o.status)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="panel">
          <div className="panel-head"><h3>Accesos rápidos</h3></div>
          <div className="panel-body" style={{display: "grid", gap: 10}}>
            <button className="btn-ghost" onClick={() => navigate("admin/productos")} style={{justifyContent: "flex-start"}}>Gestionar productos →</button>
            <button className="btn-ghost" onClick={() => navigate("admin/banners")} style={{justifyContent: "flex-start"}}>Editar banners promocionales →</button>
            <button className="btn-ghost" onClick={() => navigate("admin/pedidos")} style={{justifyContent: "flex-start"}}>Ver pedidos recibidos →</button>
            <button className="btn-ghost" onClick={() => navigate("admin/config")} style={{justifyContent: "flex-start"}}>Configuración general →</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// =====================================================================
// PRODUCT LIST
// =====================================================================
function AdminProducts({ store }) {
  const [filter, setFilter] = useStateA("all");
  const [search, setSearch] = useStateA("");
  const [editingId, setEditingId] = useStateA(null);
  const [publicando, setPublicando] = useStateA(false);
  const puedeEditar = store.can("productos.editar"); // sin esto, solo consulta

  const filtered = store.products.filter((p) => {
    if (filter !== "all" && p.category !== filter) return false;
    // Ignora tildes: "limon" encuentra "Limón" y al revés (ver searchNormalize).
    if (search && !searchNormalize(p.name).includes(searchNormalize(search))) return false;
    return true;
  });
  const pagProductos = usePaginado(filtered, JSON.stringify([filter, search]));

  const handleDelete = (id) => {
    if (confirm("¿Eliminar este producto del catálogo?")) {
      store.setProducts((prev) => prev.filter((p) => p.id !== id));
    }
  };

  const handleToggleFeatured = (id) => {
    store.setProducts((prev) => prev.map((p) => p.id === id ? { ...p, featured: !p.featured } : p));
  };

  const handleToggleVisible = (id) => {
    store.setProducts((prev) => prev.map((p) => p.id === id ? { ...p, visible: p.visible === false ? true : false } : p));
  };

  return (
    <div>
      <div className="admin-head">
        <div>
          <h1>Productos</h1>
          <div className="sub">{store.products.length} productos en el catálogo.</div>
        </div>
        {/* Sin "Nuevo producto" ni "Duplicar": los productos se dan de alta en la
            plataforma de Stock, que conoce la receta, y se publican desde acá ya
            vinculados. Un producto creado a mano nacía sin vínculo y sus ventas
            no descontaban stock. */}
        {puedeEditar && (
          <button className="btn-primary" onClick={() => setPublicando(true)}><Icon.plus width="12" height="12"/> Publicar desde Stock</button>
        )}
      </div>

      <div className="panel">
        <div className="panel-head" style={{ gap: 10 }}>
          <BarraFiltros
            search={search}
            setSearch={setSearch}
            placeholder="Buscar por nombre…"
            activos={filter !== "all" ? [window.SS_CATEGORIES.find((c) => c.id === filter)?.name || filter] : []}
            onLimpiar={() => setFilter("all")}
          >
            <GrupoFiltro titulo="Categoría">
              <button className={"chip" + (filter === "all" ? " is-active" : "")} onClick={() => setFilter("all")}>Todos</button>
              {window.SS_CATEGORIES.map((c) => (
                <button key={c.id} className={"chip" + (filter === c.id ? " is-active" : "")} onClick={() => setFilter(c.id)}>{c.name}</button>
              ))}
            </GrupoFiltro>
          </BarraFiltros>
        </div>

        <div className="tbl-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th></th>
              <th>Producto</th>
              <th>Categoría</th>
              <th>Presentaciones</th>
              <th>Precio desde</th>
              <th>Visible</th>
              <th>Destacado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {pagProductos.visibles.map((p) => {
              const cat = window.SS_CATEGORIES.find((c) => c.id === p.category)?.name;
              const min = Math.min(...p.presentations.map((pr) => pr.price));
              const ocultas = p.presentations.filter((pr) => pr.visible === false).length;
              return (
                <tr key={p.id}>
                  <td>
                    <div className="thumb" style={{overflow: "hidden", background: p.image ? "transparent" : undefined}}>
                      {p.image && <img src={p.image} alt={p.name} style={{width: "100%", height: "100%", objectFit: "cover", display: "block"}}/>}
                    </div>
                  </td>
                  <td>
                    <div style={{fontFamily: "var(--display)", fontSize: 18, fontWeight: 500, color: "var(--moss-3)"}}>{p.name}</div>
                    {p.scientific && <div style={{fontSize: 11, color: "var(--ink-3)", fontStyle: "italic"}}>{p.scientific}</div>}
                  </td>
                  <td><span className="tag">{cat}</span></td>
                  <td>
                    <span className="mono" style={{fontSize: 12}}>{p.presentations.length}</span>
                    {ocultas > 0 && <div style={{fontSize: 11, color: "var(--ink-3)", whiteSpace: "nowrap"}}>{ocultas === 1 ? "1 oculta" : `${ocultas} ocultas`}</div>}
                  </td>
                  <td className="mono">{fmtPrice(min)}</td>
                  <td>
                    <div className={"switch" + (p.visible !== false ? " is-on" : "")} onClick={() => puedeEditar && handleToggleVisible(p.id)}
                      style={puedeEditar ? undefined : { opacity: 0.5, cursor: "not-allowed" }}
                      title={p.visible !== false ? "Visible en tienda" : "Oculto en tienda"}></div>
                  </td>
                  <td>
                    <div className={"switch" + (p.featured ? " is-on" : "")} onClick={() => puedeEditar && handleToggleFeatured(p.id)}
                      style={puedeEditar ? undefined : { opacity: 0.5, cursor: "not-allowed" }}></div>
                  </td>
                  <td>
                    <div className="tbl-actions">
                      <button onClick={() => setEditingId(p.id)}>{puedeEditar ? "Editar" : "Ver"}</button>
                      {puedeEditar && (
                        <React.Fragment>
                          <button className="danger" onClick={() => handleDelete(p.id)}>Eliminar</button>
                        </React.Fragment>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr><td colSpan="7" style={{textAlign: "center", padding: 60, color: "var(--ink-3)"}}>No se encontraron productos.</td></tr>
            )}
          </tbody>
        </table>
          <Paginador pag={pagProductos}/>
        </div>
      </div>

      {publicando && (
        <PublicarDesdeStockModal
          store={store}
          onClose={() => setPublicando(false)}
          onCreado={(nuevoId) => { setPublicando(false); if (nuevoId) setEditingId(nuevoId); }}
        />
      )}
      {editingId && (
        <ProductEditor
          store={store}
          productId={editingId === "__new" ? null : editingId}
          onClose={() => setEditingId(null)}
        />
      )}
    </div>
  );
}

// =====================================================================
// PUBLICAR DESDE STOCK
// =====================================================================
// Única puerta para sumar algo a la tienda: se parte de un producto que ya
// existe en la plataforma de Stock (que conoce su receta) y se publica ya
// vinculado en st_sku_map, así sus ventas descuentan stock desde el primer
// pedido. Tres destinos posibles:
//   · "vincular": una presentación que ya está en la web pero sin vínculo
//   · "presentacion": una presentación nueva de un producto de la web
//   · "nuevo": un producto nuevo (nace oculto, para completar fotos y textos)
function PublicarDesdeStockModal({ store, onClose, onCreado }) {
  const [stockItems, setStockItems] = useStateA(null);
  const [skuMap, setSkuMap] = useStateA(null);
  const [error, setError] = useStateA(null);
  const [q, setQ] = useStateA("");
  const [verTodos, setVerTodos] = useStateA(false);
  const [elegido, setElegido] = useStateA(null);       // ítem de st_items
  const [destino, setDestino] = useStateA("vincular");
  const [presLibre, setPresLibre] = useStateA("");      // "productId::presId"
  const [productoId, setProductoId] = useStateA("");
  const [nombre, setNombre] = useStateA("");
  const [categoria, setCategoria] = useStateA(window.SS_CATEGORIES[0]?.id || "");
  const [label, setLabel] = useStateA("");
  const [precio, setPrecio] = useStateA("");
  const [precioMay, setPrecioMay] = useStateA("");
  const [guardando, setGuardando] = useStateA(false);

  useEffectA(() => {
    let cancelado = false;
    Promise.all([
      window.sb.from("st_items").select("categoria,codigo,nombre,actual,data").eq("categoria", "producto"),
      window.sb.from("st_sku_map").select("producto_id,pres_id,categoria,codigo,activo"),
    ]).then(([a, b]) => {
      if (cancelado) return;
      if (a.error || b.error) { setError((a.error || b.error).message); return; }
      setStockItems(a.data || []);
      setSkuMap(b.data || []);
    });
    return () => { cancelado = true; };
  }, []);

  const activos = (skuMap || []).filter((m) => m.activo);
  const publicado = (it) => activos.some((m) => m.categoria === it.categoria && m.codigo === it.codigo);
  const items = (stockItems || [])
    .filter((it) => verTodos || !publicado(it))
    .filter((it) => !q.trim() || searchNormalize(`${it.nombre} ${it.codigo}`).includes(searchNormalize(q.trim())))
    .sort((a, b) => a.nombre.localeCompare(b.nombre));
  const sinPublicar = (stockItems || []).filter((it) => !publicado(it)).length;

  // Presentaciones de la web que hoy no descuentan nada (sin vínculo activo).
  const presSinVinculo = store.products.flatMap((p) => (p.presentations || [])
    .filter((pr) => !activos.some((m) => m.producto_id === p.id && m.pres_id === pr.id))
    .map((pr) => ({ key: p.id + "::" + pr.id, productId: p.id, presId: pr.id, texto: etiquetaCatalogo(p, pr), oculto: p.visible === false || pr.visible === false })));

  const elegir = (it) => {
    setElegido(it);
    setNombre(it.nombre);
    setLabel(it.data?.presentacion || "");
    setDestino(presSinVinculo.length ? "vincular" : "presentacion");
  };

  const idLibre = (base, usados) => {
    let id = base || "p", n = 2;
    while (usados.has(id)) id = `${base}-${n++}`;
    return id;
  };

  const publicar = async () => {
    setError(null);
    let productId, presId, etiqueta, cambioCatalogo = null;
    const pMin = Number(precio), pMay = Number(precioMay) || 0;

    if (destino === "vincular") {
      const pr = presSinVinculo.find((x) => x.key === presLibre);
      if (!pr) return setError("Elegí la presentación de la web.");
      ({ productId, presId } = pr);
      etiqueta = pr.texto;
    } else {
      if (!label.trim()) return setError("Escribí cómo se llama la presentación (p. ej. «Cápsulas — 60u × 500 mg»).");
      if (!(pMin > 0)) return setError("Poné el precio minorista (mayor a 0).");
      const presentacion = { label: label.trim(), price: pMin, priceMayorista: pMay };
      if (destino === "presentacion") {
        const prod = store.products.find((p) => p.id === productoId);
        if (!prod) return setError("Elegí a qué producto de la web se suma.");
        productId = prod.id;
        presId = idLibre(slug(label) || "p", new Set((prod.presentations || []).map((x) => x.id)));
        etiqueta = etiquetaCatalogo(prod, presentacion);
        const nueva = { ...presentacion, id: presId };
        cambioCatalogo = (prev) => prev.map((p) => p.id === productId && !(p.presentations || []).some((x) => x.id === presId)
          ? { ...p, presentations: [...(p.presentations || []), nueva] } : p);
      } else {
        if (!nombre.trim()) return setError("Escribí el nombre del producto.");
        productId = idLibre(slug(nombre) || "producto", new Set(store.products.map((p) => p.id)));
        presId = slug(label) || "p1";
        etiqueta = `${nombre.trim()} — ${presentacion.label}`;
        const nuevo = {
          id: productId, name: nombre.trim(), scientific: "", category: categoria,
          tagline: "", description: "", benefits: [],
          presentations: [{ ...presentacion, id: presId }],
          image: "", gallery: [], video: "",
          featured: false, visible: false,   // nace oculto: falta foto y descripción
        };
        cambioCatalogo = (prev) => prev.some((p) => p.id === productId) ? prev : [nuevo, ...prev];
      }
    }

    setGuardando(true);
    // Si justo alguien lo vinculó desde otra sesión, no se pisa.
    const { data: ya, error: e1 } = await window.sb.from("st_sku_map").select("codigo,activo")
      .eq("producto_id", productId).eq("pres_id", presId).maybeSingle();
    if (e1) { setGuardando(false); return setError(e1.message); }
    if (ya?.activo) { setGuardando(false); return setError(`Esa presentación ya quedó vinculada a ${ya.codigo} desde otra sesión. Cerrá y volvé a abrir.`); }

    const { error: e2 } = await window.sb.from("st_sku_map").upsert({
      producto_id: productId, pres_id: presId,
      categoria: elegido.categoria, codigo: elegido.codigo,
      unidades: 1, activo: true, revisar: false, etiqueta,
      updated_at: new Date().toISOString(), updated_by: store.userEmail || "panel",
    }, { onConflict: "producto_id,pres_id" });
    if (e2) {
      setGuardando(false);
      return setError(/row-level security|permission/i.test(e2.message)
        ? "Tu usuario no puede vincular con el stock: hace falta ser administrador en la plataforma de Stock. Avisale a Franco."
        : e2.message);
    }
    if (cambioCatalogo) store.setProducts(cambioCatalogo);
    setGuardando(false);
    onCreado(destino === "nuevo" ? productId : null);
  };

  const lista = { maxHeight: 280, overflowY: "auto", border: "1px solid var(--line-2)", borderRadius: 8 };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" style={{ maxWidth: 680 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>Publicar desde Stock</h3>
          <button className="icon-btn" onClick={onClose}><Icon.close width="18" height="18"/></button>
        </div>
        <div className="modal-body">
          {!stockItems && !error && <p style={{ color: "var(--ink-3)" }}>Cargando el inventario…</p>}

          {stockItems && !elegido && (
            <>
              <p style={{ fontSize: 13, color: "var(--ink-3)", marginTop: 0 }}>
                Elegí el producto del inventario. Si no está, primero hay que darlo de alta en la plataforma de Stock, con su receta.
                {" "}{sinPublicar === 1 ? "Hay 1 producto sin publicar." : `Hay ${sinPublicar} productos sin publicar.`}
              </p>
              <div className="field" style={{ marginBottom: 8 }}>
                <input type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre o código…" autoFocus/>
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--ink-3)", marginBottom: 10 }}>
                <input type="checkbox" checked={verTodos} onChange={(e) => setVerTodos(e.target.checked)}/>
                Mostrar también los que ya están en la web (para sumarles otra presentación)
              </label>
              <div style={lista}>
                {items.map((it) => (
                  <div key={it.codigo} onClick={() => elegir(it)}
                    style={{ padding: "10px 14px", cursor: "pointer", borderBottom: "1px solid #f0f0f0", display: "flex", justifyContent: "space-between", gap: 12, fontSize: 13 }}>
                    <span>{it.nombre} <span style={{ color: "var(--ink-3)" }}>· {it.data?.presentacion || "—"}</span></span>
                    <span style={{ fontFamily: "var(--mono)", fontSize: 12, color: "var(--ink-3)", flexShrink: 0 }}>
                      {it.codigo}{publicado(it) ? " · en la web" : ""}
                    </span>
                  </div>
                ))}
                {items.length === 0 && <p style={{ padding: 16, margin: 0, color: "var(--ink-3)", fontSize: 13 }}>No hay productos que coincidan.</p>}
              </div>
            </>
          )}

          {elegido && (
            <>
              <div style={{ padding: "10px 14px", background: "var(--primary-soft)", borderRadius: 8, marginBottom: 16, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, fontSize: 13 }}>
                <span>📦 <b>{elegido.nombre}</b> <span style={{ color: "var(--ink-3)" }}>· {elegido.data?.presentacion || "—"} · {elegido.codigo}</span></span>
                <button type="button" className="btn-ghost" onClick={() => setElegido(null)} style={{ padding: "4px 10px", fontSize: 12 }}>Cambiar</button>
              </div>

              <div className="field">
                <label>¿Dónde va en la tienda?</label>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {presSinVinculo.length > 0 && (
                    <button type="button" className={"chip" + (destino === "vincular" ? " is-active" : "")} onClick={() => setDestino("vincular")}>Ya está en la web, sin vínculo</button>
                  )}
                  <button type="button" className={"chip" + (destino === "presentacion" ? " is-active" : "")} onClick={() => setDestino("presentacion")}>Nueva presentación de un producto</button>
                  <button type="button" className={"chip" + (destino === "nuevo" ? " is-active" : "")} onClick={() => setDestino("nuevo")}>Producto nuevo</button>
                </div>
              </div>

              {destino === "vincular" && (
                <div className="field">
                  <label>Presentación de la web que hoy no descuenta stock</label>
                  <select value={presLibre} onChange={(e) => setPresLibre(e.target.value)}>
                    <option value="">Elegí una…</option>
                    {presSinVinculo.map((pr) => <option key={pr.key} value={pr.key}>{pr.texto}{pr.oculto ? " (oculto en la web)" : ""}</option>)}
                  </select>
                </div>
              )}

              {destino === "presentacion" && (
                <div className="field">
                  <label>Producto de la web</label>
                  <select value={productoId} onChange={(e) => setProductoId(e.target.value)}>
                    <option value="">Elegí uno…</option>
                    {[...store.products].sort((a, b) => a.name.localeCompare(b.name)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
              )}

              {destino === "nuevo" && (
                <div className="field-row">
                  <div className="field">
                    <label>Nombre en la tienda</label>
                    <input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)}/>
                  </div>
                  <div className="field">
                    <label>Categoría</label>
                    <select value={categoria} onChange={(e) => setCategoria(e.target.value)}>
                      {window.SS_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                </div>
              )}

              {destino !== "vincular" && (
                <div className="field-row">
                  <div className="field" style={{ flex: 2 }}>
                    <label>Presentación</label>
                    <input type="text" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Cápsulas — 60u × 500 mg"/>
                  </div>
                  <div className="field">
                    <label>Minorista ($)</label>
                    <input type="number" min="0" value={precio} onChange={(e) => setPrecio(e.target.value)}/>
                  </div>
                  <div className="field">
                    <label>Mayorista ($)</label>
                    <input type="number" min="0" value={precioMay} onChange={(e) => setPrecioMay(e.target.value)} placeholder="Opcional"/>
                  </div>
                </div>
              )}

              {destino === "nuevo" && (
                <p style={{ fontSize: 12, color: "var(--ink-3)", margin: 0 }}>
                  Se crea <b>oculto</b> y se abre el editor para cargar fotos, descripción y beneficios. Cuando esté completo, lo hacés visible.
                </p>
              )}
            </>
          )}

          {error && <p style={{ margin: "12px 0 0", fontSize: 12.5, color: "#b91c1c", fontWeight: 600 }}>{error}</p>}
        </div>
        <div className="modal-foot">
          <button className="btn-ghost" onClick={onClose}>Cancelar</button>
          {elegido && (
            <button className="btn-primary" onClick={publicar} disabled={guardando}>
              {guardando ? "Publicando…" : destino === "vincular" ? "Vincular" : "Publicar"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// =====================================================================
// PRODUCT EDITOR MODAL
// =====================================================================
function ProductEditor({ store, productId, onClose }) {
  const existing = productId ? store.products.find((p) => p.id === productId) : null;
  const [form, setForm] = useStateA(() => {
    if (existing) {
      // Backward compat: si no tiene gallery, construirla desde image
      const gallery = existing.gallery?.length ? existing.gallery : (existing.image ? [existing.image] : []);
      return { ...existing, gallery, video: existing.video || "" };
    }
    return {
      id: "", name: "", scientific: "", category: "hongos",
      tagline: "", description: "",
      benefits: ["", "", "", ""],
      presentations: [{ id: "gotas", label: "Extracto en gotas — 60 ml", price: 0, priceMayorista: 0 }],
      image: "", gallery: [], video: "", featured: false, visible: true,
    };
  });

  const update = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const updateBenefit = (i, v) => setForm((f) => {
    const benefits = [...f.benefits]; benefits[i] = v; return { ...f, benefits };
  });
  const updatePres = (i, k, v) => setForm((f) => {
    const presentations = [...f.presentations];
    const valor = (k === "price" || k === "priceMayorista") ? Number(v)
      : CAMPOS_BULTO.includes(k) ? (v === "" ? null : Number(v)) : v;
    presentations[i] = { ...presentations[i], [k]: valor };
    return { ...f, presentations };
  });
  const removePres = (i) => setForm((f) => ({ ...f, presentations: f.presentations.filter((_, idx) => idx !== i) }));
  const addBenefit = () => setForm((f) => ({ ...f, benefits: [...f.benefits, ""] }));
  const removeBenefit = (i) => setForm((f) => ({ ...f, benefits: f.benefits.filter((_, idx) => idx !== i) }));

  const [imgUploading, setImgUploading] = useStateA(false);

  // Sube una o varias imágenes y las agrega a la galería
  const handleImageUpload = async (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;
    setImgUploading(true);
    try {
      for (const file of files) {
        const url = await uploadImage(file, "productos", 900, 0.82);
        setForm((f) => {
          const gallery = [...(f.gallery || []), url];
          return { ...f, gallery, image: gallery[0] };
        });
      }
    } catch (err) {
      alert("Error al subir imagen: " + err.message);
    } finally {
      setImgUploading(false);
      e.target.value = "";
    }
  };

  const removeFromGallery = (i) => setForm((f) => {
    const gallery = f.gallery.filter((_, idx) => idx !== i);
    return { ...f, gallery, image: gallery[0] || "" };
  });

  const save = () => {
    // Descartar filas de presentación totalmente vacías (sin nombre y sin precio).
    const pres = form.presentations.filter((p) => (p.label || "").trim() !== "" || Number(p.price) > 0);
    if (pres.length === 0) { alert("El producto necesita al menos una presentación con nombre y precio."); return; }
    // Validar que cada presentación tenga nombre y precio > 0.
    if (pres.some((p) => (p.label || "").trim() === "")) { alert("Hay presentaciones sin descripción. Completá el nombre o eliminá la fila."); return; }
    if (pres.some((p) => !(Number(p.price) > 0))) { alert("Hay presentaciones con precio 0 o inválido. Poné un precio mayor a 0 o eliminá la fila."); return; }
    // Validar IDs de presentaciones únicos y no vacíos dentro del producto.
    const presIds = pres.map((p) => (p.id || "").trim());
    if (presIds.some((id) => !id)) { alert("Cada presentación necesita un ID (columna izquierda)."); return; }
    const dupes = presIds.filter((id, i) => id && presIds.indexOf(id) !== i);
    if (dupes.length) { alert(`IDs de presentación duplicados: ${[...new Set(dupes)].join(", ")}.\nCada presentación necesita un ID único dentro del producto.`); return; }

    const cleaned = { ...form, presentations: pres, benefits: form.benefits.filter((b) => b.trim()) };
    if (!cleaned.gallery) cleaned.gallery = cleaned.image ? [cleaned.image] : [];
    cleaned.image = cleaned.gallery[0] || "";
    if (!cleaned.id) cleaned.id = window.slug(cleaned.name) || "producto-" + Date.now().toString(36);
    if (existing) {
      store.setProducts((prev) => prev.map((p) => p.id === productId ? cleaned : p));
    } else {
      store.setProducts((prev) => [cleaned, ...prev]);
    }
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" style={{maxWidth: 820}} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{existing ? "Editar producto" : "Nuevo producto"}</h3>
          <button className="icon-btn" onClick={onClose}><Icon.close width="18" height="18"/></button>
        </div>
        <div className="modal-body">
          <div className="field-row">
            <div className="field">
              <label>Nombre</label>
              <input type="text" value={form.name} onChange={(e) => update("name", e.target.value)}/>
            </div>
            <div className="field">
              <label>Nombre científico</label>
              <input type="text" value={form.scientific} onChange={(e) => update("scientific", e.target.value)}/>
            </div>
          </div>

          <div className="field">
            <label>Categoría</label>
            <select value={form.category} onChange={(e) => update("category", e.target.value)}>
              {window.SS_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>

          <div className="field">
            <label>Fotos del producto</label>
            <div className="gallery-manager">
              {(form.gallery || []).map((url, i) => (
                <div key={url + i} className="gallery-thumb">
                  <img src={url} alt={`Foto ${i + 1}`}/>
                  {i === 0 && <span className="gallery-main-badge">Principal</span>}
                  <button className="gallery-remove" onClick={() => removeFromGallery(i)} title="Quitar">×</button>
                </div>
              ))}
              <label className={"gallery-add" + (imgUploading ? " is-uploading" : "")}>
                {imgUploading
                  ? <><span className="gallery-spinner"></span><span>Subiendo…</span></>
                  : <><Icon.plus width="18" height="18"/><span>Agregar fotos</span></>}
                <input type="file" accept="image/*" multiple onChange={handleImageUpload} disabled={imgUploading} style={{display: "none"}}/>
              </label>
            </div>
            <p style={{fontSize: 12, color: "var(--ink-3)", margin: "6px 0 0"}}>La primera foto es la imagen principal. Podés subir varias a la vez. Recomendado: 800 × 1000 px.</p>
          </div>

          <div className="field">
            <label>Video del producto (opcional)</label>
            <input type="url" value={form.video || ""} onChange={(e) => update("video", e.target.value)}
              placeholder="Pegá un link de YouTube, Vimeo o .mp4 directo"/>
            {form.video && window.parseVideoUrl && !window.parseVideoUrl(form.video) && (
              <p style={{fontSize: 12, color: "#c0392b", margin: "4px 0 0"}}>⚠ URL no reconocida — verificá que sea un link válido de YouTube, Vimeo o .mp4</p>
            )}
          </div>

          <div className="field">
            <label>Tagline (frase corta)</label>
            <input type="text" value={form.tagline} onChange={(e) => update("tagline", e.target.value)}/>
          </div>

          <div className="field">
            <label>Descripción</label>
            <textarea rows="3" value={form.description} onChange={(e) => update("description", e.target.value)}></textarea>
          </div>

          <div className="field">
            <label>Beneficios</label>
            <div style={{display: "grid", gap: 8}}>
              {form.benefits.map((b, i) => (
                <div key={i} style={{display: "flex", gap: 8}}>
                  <input type="text" value={b} onChange={(e) => updateBenefit(i, e.target.value)} placeholder={`Beneficio ${i + 1}`}/>
                  <button className="btn-ghost btn-danger" onClick={() => removeBenefit(i)} style={{padding: "8px 10px"}}>−</button>
                </div>
              ))}
              <button className="btn-ghost" onClick={addBenefit} style={{justifyContent: "flex-start"}}>+ Agregar beneficio</button>
            </div>
          </div>

          <div className="field">
            <label>Presentaciones y precios</label>
            <div style={{display: "grid", gap: 8}}>
              <div style={{display: "grid", gridTemplateColumns: "90px 1fr 120px 120px 56px 40px", gap: 8, fontSize: 11, color: "var(--ink-3)", textTransform: "uppercase", letterSpacing: "0.04em", fontWeight: 700}}>
                <span>ID</span><span>Descripción</span><span>Minorista</span><span>Mayorista</span><span>Visible</span><span></span>
              </div>
              {form.presentations.map((p, i) => (
                <div key={i} style={{display: "grid", gridTemplateColumns: "90px 1fr 120px 120px 56px 40px", gap: 8, alignItems: "center", opacity: p.visible === false ? 0.6 : 1}}>
                  <input type="text" value={p.id} readOnly={!!existing && (existing.presentations || []).some((x) => x.id === p.id)}
                    title="El ID vincula la presentación con el stock: no se cambia una vez publicada"
                    onChange={(e) => updatePres(i, "id", e.target.value)} placeholder="id"/>
                  <input type="text" value={p.label} onChange={(e) => updatePres(i, "label", e.target.value)} placeholder="Descripción"/>
                  <input type="number" value={p.price} onChange={(e) => updatePres(i, "price", e.target.value)} placeholder="Precio ARS"/>
                  <input type="number" value={p.priceMayorista || ""} onChange={(e) => updatePres(i, "priceMayorista", e.target.value)} placeholder="Opcional"/>
                  <div className={"switch" + (p.visible !== false ? " is-on" : "")}
                    onClick={() => updatePres(i, "visible", p.visible === false)}
                    title={p.visible !== false ? "Visible en la tienda: tocá para ocultarla" : "Oculta en la tienda: tocá para mostrarla"}></div>
                  <button className="btn-ghost btn-danger" onClick={() => removePres(i)} style={{padding: "8px 10px"}}>−</button>
                </div>
              ))}
            </div>
            {form.presentations.some((p) => p.visible === false) && (
              <p style={{fontSize: 12, color: "var(--ink-3)", margin: "6px 0 0"}}>
                {form.presentations.every((p) => p.visible === false)
                  ? <b>Todas las presentaciones están ocultas: el producto no se muestra en la tienda.</b>
                  : "Las presentaciones ocultas no se ven en la tienda, pero se siguen pudiendo cargar en los remitos."}
              </p>
            )}
            <p style={{fontSize: 12, color: "var(--ink-3)", margin: "6px 0 0"}}>El precio minorista es el que se muestra en la tienda. El mayorista solo se usa en los remitos manuales; si lo dejás vacío se toma el minorista.</p>
            <p style={{fontSize: 12, color: "var(--ink-3)", margin: "6px 0 0"}}>Para sumar una presentación, dala de alta en Stock y publicala con <b>Publicar desde Stock</b>: así nace vinculada y sus ventas descuentan stock.</p>
          </div>

          <div className="field">
            <label>Peso y medidas para el envío</label>
            <div style={{display: "grid", gap: 8}}>
              <div style={{display: "grid", gridTemplateColumns: "1fr 90px 80px 80px 80px", gap: 8, fontSize: 11, color: "var(--ink-3)", textTransform: "uppercase", letterSpacing: "0.04em", fontWeight: 700}}>
                <span>Presentación</span><span>Peso (g)</span><span>Alto (cm)</span><span>Ancho (cm)</span><span>Largo (cm)</span>
              </div>
              {form.presentations.map((p, i) => (
                <div key={i} style={{display: "grid", gridTemplateColumns: "1fr 90px 80px 80px 80px", gap: 8, alignItems: "center"}}>
                  <span style={{fontSize: 13, color: "var(--ink-2)"}}>{p.label || p.id || "—"}</span>
                  {CAMPOS_BULTO.map((k) => (
                    <input key={k} type="number" min="0" value={p[k] ?? ""} onChange={(e) => updatePres(i, k, e.target.value)}/>
                  ))}
                </div>
              ))}
            </div>
            <p style={{fontSize: 12, color: "var(--ink-3)", margin: "6px 0 0"}}>Con el envase puesto, como se despacha. Andreani los pide para cotizar y generar la etiqueta. Para cargar todo el catálogo de una vez: Descuentos → Envíos.</p>
          </div>

          <div className="field" style={{display: "flex", alignItems: "center", gap: 12}}>
            <div className={"switch" + (form.visible !== false ? " is-on" : "")} onClick={() => update("visible", form.visible === false ? true : false)}></div>
            <label style={{margin: 0}}>Visible en la tienda</label>
          </div>
          <div className="field" style={{display: "flex", alignItems: "center", gap: 12}}>
            <div className={"switch" + (form.featured ? " is-on" : "")} onClick={() => update("featured", !form.featured)}></div>
            <label style={{margin: 0}}>Marcar como destacado en la home</label>
          </div>
          <div className="field" style={{display: "flex", alignItems: "center", gap: 12}}>
            <div className={"switch" + (form.promoted ? " is-on" : "")} onClick={() => update("promoted", !form.promoted)}></div>
            <label style={{margin: 0}}>Marcar en promoción (muestra badge "Promo" en la card)</label>
          </div>
        </div>
        <div className="modal-foot">
          <button className="btn-ghost" onClick={onClose}>{store.can("productos.editar") ? "Cancelar" : "Cerrar"}</button>
          {store.can("productos.editar") && <button className="btn-primary" onClick={save}>Guardar producto</button>}
        </div>
      </div>
    </div>
  );
}

// =====================================================================
// BANNERS
// =====================================================================
function AdminBanners({ store }) {
  const [editing, setEditing] = useStateA(null);
  const puedeEditar = store.can("banners.editar"); // sin esto, solo consulta

  const toggleBanner = (id) => {
    store.setBanners((prev) => prev.map((b) => b.id === id ? { ...b, active: !b.active } : b));
  };
  const removeBanner = (id) => {
    if (confirm("¿Eliminar este banner?")) {
      store.setBanners((prev) => prev.filter((b) => b.id !== id));
    }
  };
  // El carrusel muestra los banners en el orden de la lista: subir/bajar
  // cambia el lugar en que aparece en la home.
  const moveBanner = (id, dir) => {
    store.setBanners((prev) => {
      const i = prev.findIndex((b) => b.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  };
  const activos = store.banners.filter((b) => b.active);

  return (
    <div>
      <div className="admin-head">
        <div>
          <h1>Banners promocionales</h1>
          <div className="sub">Carrusel principal de la home — {activos.length} activos. Se muestran en el orden de esta lista; usá las flechas para cambiarlo.</div>
        </div>
        {puedeEditar && (
          <button className="btn-primary" onClick={() => setEditing("__new")}><Icon.plus width="12" height="12"/> Nuevo banner</button>
        )}
      </div>

      <div>
        {store.banners.map((b, i) => (
          <div key={b.id} className="banner-row">
            <div className="banner-orden">
              {puedeEditar && (
                <button className="banner-orden-btn" onClick={() => moveBanner(b.id, -1)} disabled={i === 0}
                  aria-label="Subir" title="Subir">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 15l6-6 6 6"/></svg>
                </button>
              )}
              <span className="banner-orden-num" title={b.active ? `Se muestra en el lugar ${activos.indexOf(b) + 1}` : "Oculto: no se muestra"}>
                {b.active ? activos.indexOf(b) + 1 : "–"}
              </span>
              {puedeEditar && (
                <button className="banner-orden-btn" onClick={() => moveBanner(b.id, 1)} disabled={i === store.banners.length - 1}
                  aria-label="Bajar" title="Bajar">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6"/></svg>
                </button>
              )}
            </div>
            {b.soloImagen && b.image
              ? <img className="banner-swatch" src={b.image} alt="" style={{objectFit: "cover"}}/>
              : <div className="banner-swatch" style={{background: `linear-gradient(135deg, ${b.bg}, ${b.accent})`}}></div>}
            <div className="banner-row-info">
              <h5>{b.title || "Banner sin nombre"}</h5>
              <p>{b.soloImagen
                ? <>Solo imagen · Link → {b.ctaHref}</>
                : <>{b.eyebrow} · CTA: {b.ctaLabel} → {b.ctaHref}</>}</p>
            </div>
            <div style={{display: "flex", gap: 12, alignItems: "center"}}>
              <div className={"switch" + (b.active ? " is-on" : "")} onClick={() => puedeEditar && toggleBanner(b.id)}
                style={puedeEditar ? undefined : { opacity: 0.5, cursor: "not-allowed" }}></div>
              <button className="btn-ghost" onClick={() => setEditing(b.id)}>{puedeEditar ? "Editar" : "Ver"}</button>
              {puedeEditar && <button className="btn-ghost btn-danger" onClick={() => removeBanner(b.id)}>Eliminar</button>}
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <BannerEditor
          store={store}
          bannerId={editing === "__new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function BannerEditor({ store, bannerId, onClose }) {
  const existing = bannerId ? store.banners.find((b) => b.id === bannerId) : null;
  const [form, setForm] = useStateA(() => {
    if (existing) {
      const gallery = existing.gallery?.length ? existing.gallery : (existing.image ? [existing.image] : []);
      return { ...existing, gallery, video: existing.video || "" };
    }
    return {
      id: "b" + Date.now().toString(36),
      eyebrow: "Promo", title: "", subtitle: "",
      ctaLabel: "Ver productos", ctaHref: "#catalogo",
      bg: "#2E2D2C", fg: "#F6F4E6", accent: "#F9A559",
      image: "", gallery: [], video: "", active: true,
    };
  });
  const update = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const [bannerImgUploading, setBannerImgUploading] = useStateA(false);
  const [avisoImg, setAvisoImg] = useStateA(""); // se recalcula al cargar la miniatura principal
  const [avisoImgMobile, setAvisoImgMobile] = useStateA("");
  const [mediaTab, setMediaTab] = useStateA(form.video ? "video" : "images");

  const handleImageUpload = async (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;
    if (await frenarSiPanelViejo()) { e.target.value = ""; return; }
    setBannerImgUploading(true);
    try {
      for (const file of files) {
        const { url } = await uploadImage(file, "banners", BANNER_MAX_PX, BANNER_CALIDAD, BANNER_OPTS);
        setForm((f) => {
          const gallery = [...(f.gallery || []), url];
          return { ...f, gallery, image: gallery[0] };
        });
      }
    } catch (err) {
      alert("Error al subir imagen: " + err.message);
    } finally {
      setBannerImgUploading(false);
      e.target.value = "";
    }
  };

  const removeBannerImg = (i) => setForm((f) => {
    const gallery = f.gallery.filter((_, idx) => idx !== i);
    return { ...f, gallery, image: gallery[0] || "" };
  });

  // Imagen para celular (solo banners sin textos): el banner en móvil es casi
  // cuadrado y la horizontal se recorta, así que se puede subir otra aparte.
  const [mobileImgUploading, setMobileImgUploading] = useStateA(false);
  const handleMobileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (await frenarSiPanelViejo()) { e.target.value = ""; return; }
    setMobileImgUploading(true);
    try {
      const { url } = await uploadImage(file, "banners", BANNER_MOBILE_MAX_PX, BANNER_CALIDAD, BANNER_OPTS);
      update("imageMobile", url);
    } catch (err) {
      alert("Error al subir imagen: " + err.message);
    } finally {
      setMobileImgUploading(false);
      e.target.value = "";
    }
  };

  const save = () => {
    const saved = { ...form };
    if (!saved.gallery) saved.gallery = saved.image ? [saved.image] : [];
    saved.image = saved.gallery[0] || "";
    if (saved.soloImagen && !saved.image) {
      alert("Un banner sin textos necesita al menos una imagen.");
      return;
    }
    if (existing) {
      store.setBanners((prev) => prev.map((b) => b.id === bannerId ? saved : b));
    } else {
      store.setBanners((prev) => [...prev, saved]);
    }
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{existing ? "Editar banner" : "Nuevo banner"}</h3>
          <button className="icon-btn" onClick={onClose}><Icon.close width="18" height="18"/></button>
        </div>
        <div className="modal-body">
          <div role="switch" aria-checked={!form.soloImagen} tabIndex={0}
            onClick={() => update("soloImagen", !form.soloImagen)}
            onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); update("soloImagen", !form.soloImagen); } }}
            style={{display: "flex", alignItems: "center", gap: 12, marginBottom: 18, cursor: "pointer"}}>
            <div className={"switch" + (!form.soloImagen ? " is-on" : "")} style={{flexShrink: 0}}></div>
            <span>
              <strong style={{display: "block", fontSize: 14}}>Mostrar textos y botón</strong>
              <span style={{fontSize: 12, color: "var(--ink-3)"}}>
                {form.soloImagen
                  ? "Apagado: el banner es solo la imagen y toda la imagen lleva al link."
                  : "Encendido: etiqueta, título, subtítulo y botón sobre el fondo."}
              </span>
            </span>
          </div>

          {/* Preview */}
          {form.soloImagen ? (
            <div style={{
              background: form.bg, borderRadius: 8, marginBottom: 22, overflow: "hidden",
              aspectRatio: "8 / 3", display: "flex", alignItems: "center", justifyContent: "center",
              color: "var(--ink-3)", fontSize: 13,
            }}>
              {form.image
                ? <img src={form.image} alt="" style={{width: "100%", height: "100%", objectFit: "cover", display: "block"}}/>
                : "Subí una imagen para ver la vista previa"}
            </div>
          ) : (
          <div style={{
            background: form.bg,
            color: form.fg,
            padding: "32px 28px",
            borderRadius: 8,
            marginBottom: 22,
            position: "relative",
            overflow: "hidden",
            minHeight: form.image ? 160 : "auto",
          }}>
            {form.image && (
              <img src={form.image} alt="" style={{
                position: "absolute", inset: 0, width: "100%", height: "100%",
                objectFit: "cover", opacity: 0.35, pointerEvents: "none",
              }}/>
            )}
            <div style={{position: "relative"}}>
              <div style={{fontSize: 10, letterSpacing: "0.16em", textTransform: "uppercase", opacity: 0.7, marginBottom: 10}}>{form.eyebrow}</div>
              <div style={{fontFamily: "var(--display)", fontSize: 36, lineHeight: 1.05, marginBottom: 8}}>{form.title || "Título del banner"}</div>
              <div style={{fontSize: 14, opacity: 0.85, marginBottom: 16}}>{form.subtitle}</div>
              <span style={{display: "inline-block", padding: "8px 14px", borderRadius: 999, background: form.accent, color: form.bg, fontSize: 11, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase"}}>
                {form.ctaLabel}
              </span>
            </div>
          </div>
          )}

          {form.soloImagen ? (
            <>
              <div className="field">
                <label>Nombre del banner</label>
                <input type="text" value={form.title} onChange={(e) => update("title", e.target.value)}
                  placeholder="Ej.: Promo invierno"/>
                <p style={{fontSize: 12, color: "var(--ink-3)", margin: "6px 0 0"}}>No se muestra en la web: sirve para reconocerlo en esta lista y como descripción de la imagen para lectores de pantalla.</p>
              </div>
              <div className="field">
                <label>Link del banner</label>
                <input type="text" value={form.ctaHref} onChange={(e) => update("ctaHref", e.target.value)}
                  placeholder="#catalogo o https://…"/>
                <p style={{fontSize: 12, color: "var(--ink-3)", margin: "6px 0 0"}}>A dónde lleva al tocar cualquier parte de la imagen.</p>
              </div>
            </>
          ) : (
            <>
              <div className="field">
                <label>Eyebrow (etiqueta superior)</label>
                <input type="text" value={form.eyebrow} onChange={(e) => update("eyebrow", e.target.value)}/>
              </div>
              <div className="field">
                <label>Título</label>
                <input type="text" value={form.title} onChange={(e) => update("title", e.target.value)}/>
              </div>
              <div className="field">
                <label>Subtítulo</label>
                <textarea rows="2" value={form.subtitle} onChange={(e) => update("subtitle", e.target.value)}></textarea>
              </div>
              <div className="field-row">
                <div className="field">
                  <label>Texto del botón</label>
                  <input type="text" value={form.ctaLabel} onChange={(e) => update("ctaLabel", e.target.value)}/>
                </div>
                <div className="field">
                  <label>Link del botón</label>
                  <input type="text" value={form.ctaHref} onChange={(e) => update("ctaHref", e.target.value)}/>
                </div>
              </div>
            </>
          )}
          <div className="field">
            <label>{form.soloImagen ? "Imagen del banner" : "Media de fondo (opcional)"}</label>
            {!form.soloImagen && (
              <div className="chip-row" style={{marginBottom: 10}}>
                <button className={"chip" + (mediaTab === "images" ? " is-active" : "")} onClick={() => setMediaTab("images")}>Imágenes</button>
                <button className={"chip" + (mediaTab === "video" ? " is-active" : "")} onClick={() => setMediaTab("video")}>Video</button>
              </div>
            )}
            {(form.soloImagen || mediaTab === "images") ? (
              <>
                <div className="gallery-manager">
                  {(form.gallery || []).map((url, i) => (
                    <div key={url + i} className="gallery-thumb">
                      <img src={url} alt="" onLoad={i === 0 ? (e) => setAvisoImg(avisoResolucion(e.currentTarget.naturalWidth, BANNER_MIN_PX)) : undefined}/>
                      {i === 0 && <span className="gallery-main-badge">Principal</span>}
                      <button className="gallery-remove" onClick={() => removeBannerImg(i)}>×</button>
                    </div>
                  ))}
                  <label className={"gallery-add" + (bannerImgUploading ? " is-uploading" : "")}>
                    {bannerImgUploading
                      ? <><span className="gallery-spinner"></span><span>Subiendo…</span></>
                      : <><Icon.plus width="18" height="18"/><span>Agregar imágenes</span></>}
                    <input type="file" accept="image/*" multiple onChange={handleImageUpload} disabled={bannerImgUploading} style={{display: "none"}}/>
                  </label>
                </div>
                <p style={{fontSize: 12, color: "var(--ink-3)", margin: "6px 0 0"}}>
                  {form.soloImagen
                    ? "Recomendado: 3200 × 1200 px (mínimo 1920 × 720). Se usa la primera imagen, sin oscurecer. Dejá los textos de la imagen lejos de los bordes: según la pantalla se recorta un poco."
                    : "Recomendado: 3200 × 1200 px (mínimo 1920 × 720). La primera imagen se usa como fondo principal."}
                </p>
                {(form.gallery || []).length > 0 && avisoImg && <p style={{fontSize: 12, color: "var(--danger, #b42318)", margin: "6px 0 0", fontWeight: 600}}>{avisoImg}</p>}
                {form.soloImagen && (
                  <div style={{marginTop: 16}}>
                    <label>Imagen para celular (opcional)</label>
                    <div className="gallery-manager">
                      {form.imageMobile && (
                        <div className="gallery-thumb">
                          <img src={form.imageMobile} alt="" onLoad={(e) => setAvisoImgMobile(avisoResolucion(e.currentTarget.naturalWidth, BANNER_MOBILE_MIN_PX))}/>
                          <button className="gallery-remove" onClick={() => update("imageMobile", "")}>×</button>
                        </div>
                      )}
                      {!form.imageMobile && (
                        <label className={"gallery-add" + (mobileImgUploading ? " is-uploading" : "")}>
                          {mobileImgUploading
                            ? <><span className="gallery-spinner"></span><span>Subiendo…</span></>
                            : <><Icon.plus width="18" height="18"/><span>Agregar imagen</span></>}
                          <input type="file" accept="image/*" onChange={handleMobileUpload} disabled={mobileImgUploading} style={{display: "none"}}/>
                        </label>
                      )}
                    </div>
                    <p style={{fontSize: 12, color: "var(--ink-3)", margin: "6px 0 0"}}>Recomendado: 1080 × 1080 px. En el celular el banner es casi cuadrado; si no subís una, se recorta la horizontal.</p>
                    {form.imageMobile && avisoImgMobile && <p style={{fontSize: 12, color: "var(--danger, #b42318)", margin: "6px 0 0", fontWeight: 600}}>{avisoImgMobile}</p>}
                  </div>
                )}
              </>
            ) : (
              <>
                <input type="url" value={form.video || ""} onChange={(e) => update("video", e.target.value)}
                  placeholder="Pegá un link de YouTube, Vimeo o .mp4 directo"/>
                <p style={{fontSize: 12, color: "var(--ink-3)", margin: "6px 0 0"}}>El video se reproducirá en loop sin sonido como fondo del banner.</p>
              </>
            )}
          </div>
          {form.soloImagen ? (
            <div className="field" style={{maxWidth: 200}}>
              <label>Fondo (mientras carga)</label>
              <input type="color" value={form.bg} onChange={(e) => update("bg", e.target.value)} style={{height: 42, padding: 2}}/>
            </div>
          ) : (
          <div className="field-row-3">
            <div className="field">
              <label>Fondo</label>
              <input type="color" value={form.bg} onChange={(e) => update("bg", e.target.value)} style={{height: 42, padding: 2}}/>
            </div>
            <div className="field">
              <label>Texto</label>
              <input type="color" value={form.fg} onChange={(e) => update("fg", e.target.value)} style={{height: 42, padding: 2}}/>
            </div>
            <div className="field">
              <label>Acento (botón)</label>
              <input type="color" value={form.accent} onChange={(e) => update("accent", e.target.value)} style={{height: 42, padding: 2}}/>
            </div>
          </div>
          )}
        </div>
        <div className="modal-foot">
          <button className="btn-ghost" onClick={onClose}>{store.can("banners.editar") ? "Cancelar" : "Cerrar"}</button>
          {store.can("banners.editar") && <button className="btn-primary" onClick={save}>Guardar banner</button>}
        </div>
      </div>
    </div>
  );
}

// =====================================================================
// ORDERS
// =====================================================================
// =====================================================================
// REMITO — generador de HTML reutilizable
// =====================================================================
const REMITO_COLOR = "#ef7911"; // color institucional de la marca para casillas destacadas
const REMITO_LAO_TSE = "\"Nada es más blando o flexible que el agua, pero nada puede resistirla.\"  \"Lao Tsu\"";
const REMITO_DESPACHO_DEFAULT = "DESPACHO PRODUCTO FINAL  R-DPF-BPN.01";

// Convierte índice 0..N en letras A, B, C, ..., Z, AA, AB, ...
function idxToLetter(idx) {
  let n = idx;
  let result = "";
  do {
    result = String.fromCharCode(65 + (n % 26)) + result;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return result;
}

// Genera el número de remito con formato NN-DDMMYY:
// NN = secuencia del pedido dentro del día (01, 02, ...) según orden cronológico.
// DDMMYY = fecha del pedido. allOrders se usa para calcular la secuencia diaria.
function genRemitoNumero(order, allOrders) {
  // Si el pedido ya tiene un número de remito asignado, se conserva SIEMPRE.
  // Evita renumerar remitos ya impresos/entregados al reabrirlos.
  const existing = order?.remito?.numero;
  if (existing && /^\d{2}-\d{6}$/.test(existing)) return existing;

  const d = order ? new Date(order.ts) : new Date();
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yy = String(d.getFullYear()).slice(-2);
  const fechaStr = `${dd}${mm}${yy}`;

  // Secuencia = máximo número YA usado ese día + 1 (estable y sin colisiones,
  // tanto para remitos manuales como los generados desde un pedido web).
  let maxSeq = 0;
  if (Array.isArray(allOrders)) {
    allOrders.forEach((o) => {
      const num = o?.remito?.numero;
      if (!num || o.id === order?.id) return;
      const m = /^(\d{2})-(\d{6})$/.exec(num);
      if (m && m[2] === fechaStr) {
        const n = parseInt(m[1], 10);
        if (n > maxSeq) maxSeq = n;
      }
    });
  }
  return `${String(maxSeq + 1).padStart(2, "0")}-${fechaStr}`;
}

function buildRemitoTableHtml({ numero, fecha, cliente, dni, tipoCliente, items, descuentoMode, descuentoPct, descuentoFijo, subtotal, discAmt, total, totalCant, logoUrl, loteGlobal, entregaTipo, shippingCost, datosDespacho, domicilioEntrega, tierDiscAmt, tierName, tierPct, couponDiscAmt, couponCode, couponPct, creditAplicado, whatsappPct }) {
  const rowsHtml = items.map((item, idx) => {
    const loteShow = item.lote || loteGlobal || "";
    return `
    <tr style="background:${idx % 2 === 0 ? "#f0f4f8" : "#fff"}">
      <td width="28" style="width:28px;text-align:center;border:1px solid #999;padding:3px 2px;font-size:11px;font-weight:700;color:#000">${idxToLetter(idx)}</td>
      <td width="150" style="border:1px solid #999;padding:3px 8px;font-size:11px;font-weight:600;color:#000;line-height:1.25">${item.desc || "—"}</td>
      <td width="42" style="text-align:center;border:1px solid #999;padding:3px 4px;font-size:11px;font-weight:700;color:#000">${item.cant}</td>
      <td width="88" style="text-align:right;border:1px solid #999;padding:3px 8px;font-size:11px;font-weight:600;color:#000">$${Number(item.unitario).toLocaleString("es-AR")},00</td>
      <td width="92" style="text-align:right;border:1px solid #999;padding:3px 8px;font-size:11px;font-weight:700;color:#000">$${(Number(item.cant) * Number(item.unitario)).toLocaleString("es-AR")},00</td>
      <td width="300" style="border:1px solid #999;padding:3px 6px;font-size:10px;font-weight:600;color:#333">${loteShow}</td>
    </tr>`;
  }).join("");

  // Descuento de TRAMO recalculado desde el subtotal actual (no se confía en el monto
  // que llega, que pudo quedar CONGELADO del pedido original y dar un % errado si después
  // se editaron los ítems — ej. un Mayorista 30% mostrándose como 44%).
  const tierAmt = Math.round(Number(subtotal) * tierRateFromName(tierName));
  const tierPctCalc = subtotal ? Math.round(tierAmt / Number(subtotal) * 100) : 0;

  // Líneas de descuento dinámicas: cada concepto va por separado (tier, cupón, manual)
  const discountLines = [];
  if (tierAmt > 0) {
    const pctStr = tierPctCalc ? ` (${tierPctCalc}%)` : "";
    const tierLbl = tierName ? `DESCUENTO ${String(tierName).toUpperCase()}${pctStr}` : `DESCUENTO${pctStr}`;
    discountLines.push({ label: tierLbl, amount: tierAmt });
  }
  if (Number(couponDiscAmt) > 0) {
    const code = couponCode ? String(couponCode).toUpperCase() : "";
    discountLines.push({ label: code ? `CUPÓN ${code}` : "CUPÓN", amount: Number(couponDiscAmt) });
  }
  // Descuento manual: se muestra siempre que el usuario lo haya configurado.
  // Se suma a tier/cupón cuando coexisten.
  const manualAmt = descuentoMode === "fijo"
    ? Math.min(Number(descuentoFijo) || 0, subtotal)
    : Math.round(subtotal * Number(descuentoPct) / 100);
  if (manualAmt > 0) {
    const manualLbl = descuentoMode === "fijo" ? "DESCUENTO" : `DESCUENTO (${descuentoPct}%)`;
    discountLines.push({ label: manualLbl, amount: manualAmt });
  }
  // Pedido por WhatsApp: descuento de la comisión de Mercado Pago sobre los
  // productos (después del tramo y el cupón). Se recalcula como el tramo, así
  // sigue siendo correcto si se editan los ítems.
  const waAmt = descuentoWhatsapp(Number(subtotal) - tierAmt - (Number(couponDiscAmt) || 0), Number(whatsappPct) || 0);
  if (waAmt > 0) {
    discountLines.push({ label: `DESCUENTO PEDIDO POR WHATSAPP (${Number(whatsappPct).toLocaleString("es-AR")}%)`, amount: waAmt });
  }
  // Nota de crédito a favor del cliente aplicada a este remito.
  const creditAmt = Math.max(Number(creditAplicado) || 0, 0);
  if (creditAmt > 0) {
    discountLines.push({ label: "NOTA DE CRÉDITO A FAVOR", amount: creditAmt });
  }

  // Total recalculado y consistente con los descuentos mostrados (subtotal − descuentos + envío).
  const shipForTotal = isFreeDelivery(entregaTipo) ? 0 : (Number(shippingCost) || 0);
  const totalCalc = Number(subtotal) - tierAmt - (Number(couponDiscAmt) || 0) - waAmt - manualAmt - creditAmt + shipForTotal;

  // Envío: SIEMPRE se muestra una línea según el tipo de entrega seleccionado.
  const envioLabel = entregaTipo === "domicilio"
    ? "ENVÍO A DOMICILIO"
    : entregaTipo === "local"
      ? "RETIRO EN LOCAL"
      : entregaTipo === "dietetica"
        ? "ENVÍO A DIETÉTICA"
        : "ENVÍO A SUCURSAL";
  const envioMonto = Number(shippingCost) || 0;
  const envioValorTxt = envioMonto > 0 ? `+ $${envioMonto.toLocaleString("es-AR")},00` : "GRATIS";
  const envioColor = envioMonto > 0 ? "#1c6cae" : "#2a9d5c";

  const discountRowsHtml = discountLines.map((d) => `
    <tr>
      <td colspan="3" style="border:1px solid #bbb;padding:2px 8px;font-size:10px;text-align:right;color:#c0392b">${d.label}</td>
      <td colspan="2" style="border:1px solid #bbb;padding:2px 8px;text-align:right;font-size:11px;color:#c0392b">− $${d.amount.toLocaleString("es-AR")},00</td>
      <td style="border:1px solid #bbb"></td>
    </tr>`).join("");

  const summaryRows = `
    <tr>
      <td colspan="3" style="border:1px solid #bbb;padding:2px 8px;font-size:10px;text-align:right;color:#555">SUBTOTAL</td>
      <td colspan="2" style="border:1px solid #bbb;padding:2px 8px;text-align:right;font-size:11px">$${subtotal.toLocaleString("es-AR")},00</td>
      <td style="border:1px solid #bbb"></td>
    </tr>
    ${discountRowsHtml}
    <tr>
      <td colspan="3" style="border:1px solid #bbb;padding:2px 8px;font-size:10px;text-align:right;color:${envioColor}">${envioLabel}</td>
      <td colspan="2" style="border:1px solid #bbb;padding:2px 8px;text-align:right;font-size:11px;color:${envioColor}">${envioValorTxt}</td>
      <td style="border:1px solid #bbb"></td>
    </tr>`;

  const despachoBlock = (datosDespacho || domicilioEntrega) ? `
<table style="width:100%;border-collapse:collapse;border:2px solid #333;margin-top:6px;table-layout:fixed">
  <colgroup>
    <col style="width:28px"/><col style="width:38%"/><col style="width:8%"/>
    <col style="width:16%"/><col style="width:17%"/><col style="width:20%"/>
  </colgroup>
  <tr style="background:#e0e0e0">
    <td colspan="3" style="border:1px solid #bbb;padding:3px 8px;font-weight:700;font-size:10px;letter-spacing:1px;text-align:center">DATOS DE DESPACHO</td>
    <td colspan="3" style="border:1px solid #bbb;padding:3px 8px;font-weight:700;font-size:10px;letter-spacing:1px;text-align:center">DOMICILIO DE ENTREGA</td>
  </tr>
  <tr>
    <td colspan="3" style="border:1px solid #bbb;padding:5px 8px;font-size:11px;vertical-align:top;white-space:pre-wrap;line-height:1.25">${datosDespacho || ""}</td>
    <td colspan="3" style="border:1px solid #bbb;padding:5px 8px;font-size:11px;vertical-align:top;white-space:pre-wrap;line-height:1.25">${domicilioEntrega || ""}</td>
  </tr>
</table>` : "";

  return `<table style="width:100%;border-collapse:collapse;border:2px solid #333;table-layout:fixed">
  <colgroup>
    <col width="26" style="width:28px"/><col width="150" style="width:24%"/><col width="42" style="width:7%"/>
    <col width="88" style="width:13%"/><col width="92" style="width:14%"/><col width="300" style="width:42%"/>
  </colgroup>
  <tr>
    <td colspan="2" rowspan="2" style="border:1px solid #bbb;padding:6px 10px;vertical-align:top">
      <div style="font-weight:700;font-size:13px;text-transform:uppercase;line-height:1.2">${cliente || "CLIENTE"}${dni ? ` <span style="font-size:10px;font-weight:600;color:#555;text-transform:none">— DNI ${dni}</span>` : ""}</div>
      <div style="font-size:10px;color:#555;margin-top:3px">${fecha}${tipoClienteLabel(tipoCliente) ? ` · <span style="font-weight:700;color:#333">${tipoClienteLabel(tipoCliente).toUpperCase()}</span>` : ""}</div>
    </td>
    <td colspan="2" style="border:1px solid #bbb;padding:5px 8px;font-family:monospace;font-size:11px;text-align:center">${numero}</td>
    <td style="border:1px solid #bbb;padding:5px 8px;text-align:center;font-weight:700;font-size:10px;letter-spacing:2px">DESPACHO</td>
    <td rowspan="2" style="border:1px solid #bbb;padding:4px;text-align:center;vertical-align:middle">
      <img src="${logoUrl}" alt="Somos Setas" style="max-height:48px;max-width:100%;display:block;margin:0 auto" onerror="this.style.display='none'"/>
    </td>
  </tr>
  <tr>
    <td colspan="2" style="border:1px solid #bbb;padding:3px"></td>
    <td style="border:1px solid #bbb;padding:3px;text-align:center;font-weight:700;font-size:10px;letter-spacing:2px">CONTROL</td>
  </tr>
  <tr style="background:#e0e0e0">
    <td width="28" style="width:28px;border:1px solid #bbb;padding:4px 2px;font-weight:700;font-size:10px;letter-spacing:1px;text-align:center">ÍTEM</td>
    <td width="150" style="border:1px solid #bbb;padding:4px 8px;font-weight:700;font-size:10px;letter-spacing:1px">DESCRIPCIÓN</td>
    <td width="42" style="border:1px solid #bbb;padding:4px 4px;font-weight:700;font-size:10px;letter-spacing:1px;text-align:center">CANT</td>
    <td width="88" style="border:1px solid #bbb;padding:4px 8px;font-weight:700;font-size:10px;letter-spacing:1px;text-align:center">UNITARIO</td>
    <td width="92" style="border:1px solid #bbb;padding:4px 8px;font-weight:700;font-size:10px;letter-spacing:1px;text-align:center">TOTAL</td>
    <td width="300" style="border:1px solid #bbb;padding:4px 6px;font-weight:700;font-size:10px;letter-spacing:1px;text-align:center">LOTE<img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" width="300" height="1" style="display:block;border:0"/></td>
  </tr>
  ${rowsHtml}${summaryRows}
  <tr style="background:#e0e0e0;color:#000">
    <td colspan="2" style="border:1px solid #bbb;padding:6px 10px;vertical-align:middle">
      <div style="font-size:9px;font-style:italic;line-height:1.3;color:#333">${REMITO_LAO_TSE}</div>
      ${loteGlobal ? `<div style="margin-top:3px;font-size:9px;font-weight:700;letter-spacing:1px">LOTE GENERAL: <span style="font-weight:700">${loteGlobal}</span></div>` : ""}
    </td>
    <td style="border:1px solid #bbb;padding:6px 4px;text-align:center;font-weight:700;font-size:15px;color:#000">${totalCant}</td>
    <td colspan="2" style="border:1px solid #bbb;padding:6px 8px;text-align:right;font-weight:700;font-size:14px;color:#000">$${totalCalc.toLocaleString("es-AR")},00</td>
    <td style="border:1px solid #bbb;padding:4px 6px;color:#333;line-height:1.25">
      <div style="font-size:8px;font-weight:700;margin-bottom:1px">TRANSFERENCIAS:</div>
      <div style="font-size:8px">ALIAS: ECOANDINO</div>
      <div style="font-size:8px">BANCO: GALICIA</div>
      <div style="font-size:8px">CUIT-20-32122426-2 JUAN SANTI</div>
    </td>
  </tr>
</table>
${despachoBlock}`;
}

// Une calle, localidad y CP en un solo domicilio sin repetir lo que ya trae.
// El domicilio guardado de un remito manual ya incluye localidad y CP, y hay
// clientes con la dirección entera cargada también en "ciudad": sin esto, cada
// remito nuevo volvía a pegar las partes y la dirección crecía sin fin.
function unirDomicilio(...partes) {
  const vistos = new Set(), out = [];
  for (const parte of partes) {
    for (const seg of String(parte || "").split(",")) {
      const t = seg.trim(), k = t.toLowerCase().replace(/\s+/g, " ");
      if (!k || vistos.has(k)) continue;
      vistos.add(k); out.push(t);
    }
  }
  return out.join(", ");
}

// Genera datos de remito a partir de un pedido.
// Si ya existe un remito guardado (order.remito), lo retorna pero garantiza que tenga
// los campos nuevos (datosDespacho default, totales recalculados con shipping, etc).
// Para pedidos sin remito guardado, deriva los valores DIRECTAMENTE del pedido para
// que el remito coincida exactamente con lo que pagó el cliente.
function buildRemitoFromOrder(order, allOrders) {
  // Datos comunes
  const today  = new Date(order.ts);
  const fecha  = today.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });
  const numero = genRemitoNumero(order, allOrders);
  const domicilioEntregaAuto = entregaSucursalTexto(order) || unirDomicilio(order.domicilio, order.city, order.postalCode);

  // Items SIEMPRE desde los del pedido original (precios reales pagados)
  const items = (order.items || []).map((i, idx) => ({
    id: String(idx + 1),
    desc: `${i.productName} — ${i.presLabel}`,
    cant: i.qty,
    unitario: i.price,
    lote: "",
  }));

  // Subtotal: usar el del pedido si existe (es lo que realmente se calculó), si no, recalcular
  const subtotalOrder = order.subtotal ?? items.reduce((s, i) => s + i.cant * i.unitario, 0);

  // Descuentos separados: tier (mayorista/distribuidor) y cupón van en líneas distintas
  const tierDiscAmt   = order.tierDiscAmt   || 0;
  const couponDiscAmt = order.couponDiscAmt || 0;
  const tierName  = order.tierName  || "";
  const couponCode = order.couponCode || "";
  const tierPct   = (tierDiscAmt   && subtotalOrder) ? Math.round((tierDiscAmt   / subtotalOrder) * 100) : 0;
  const couponPct = (couponDiscAmt && subtotalOrder) ? Math.round((couponDiscAmt / subtotalOrder) * 100) : 0;
  const discAmt   = tierDiscAmt + couponDiscAmt;

  // Envío: se cobra para sucursal y domicilio; los retiros (local/dietética) son gratis.
  const entregaTipo  = order.entregaTipo  || "sucursal";
  const shippingCost = order.shippingCost || 0;
  const shippingAmt  = isFreeDelivery(entregaTipo) ? 0 : shippingCost;

  // Total: el del pedido es la verdad. Si no está, lo reconstruimos.
  const total = order.total ?? (subtotalOrder - discAmt + shippingAmt);

  // Si ya tiene remito guardado, lo respetamos pero garantizamos defaults para los campos nuevos
  // Pedido por WhatsApp: el remito lleva su descuento (ver buildRemitoTableHtml).
  const whatsappPct = Number(order.whatsappPct) || 0;

  if (order.remito) {
    return {
      datosDespacho: REMITO_DESPACHO_DEFAULT,
      whatsappPct,
      tierDiscAmt, tierName, tierPct,
      couponDiscAmt, couponCode, couponPct,
      entregaTipo, shippingCost,
      ...order.remito,
      tipoCliente: tipoClienteDeclarado(order),
      // Número con el formato NN-DDMMYY (corrige remitos guardados con formato viejo)
      numero,
      dni: order.remito.dni || order.dni || "",
    };
  }

  return {
    numero, fecha,
    cliente: order.name || "", dni: order.dni || "",
    tipoCliente: tipoClienteDeclarado(order),
    items,
    // Descuento manual = 0 cuando viene de pedido (tier y cupón ya están separados)
    descuentoMode: "pct", descuentoPct: 0, descuentoFijo: 0,
    // Descuentos del pedido para mostrar en líneas separadas
    tierDiscAmt, tierName, tierPct,
    couponDiscAmt, couponCode, couponPct,
    whatsappPct,
    subtotal: subtotalOrder, discAmt, total,
    loteGlobal: "",
    entregaTipo, shippingCost,
    datosDespacho: REMITO_DESPACHO_DEFAULT,
    domicilioEntrega: domicilioEntregaAuto,
  };
}

function downloadRemitosAsExcel(remitos, filename = "remitos.xls") {
  const logoUrl = window.location.origin + "/assets/logo-vertical.png";
  const blocks = remitos.map((r) => {
    const totalCant = r.items.reduce((s, i) => s + Number(i.cant), 0);
    return `${buildRemitoTableHtml({ ...r, totalCant, logoUrl })}<br/><br/>`;
  }).join("");

  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="UTF-8"/>
<!--[if gte mso 9]><xml>
<x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet>
<x:Name>Remitos</x:Name>
<x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions>
</x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook>
</xml><![endif]-->
<style>body{font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#000;font-weight:600}</style>
</head><body>${blocks}</body></html>`;

  const blob = new Blob(["﻿" + html], { type: "application/vnd.ms-excel" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function printRemitos(remitos) {
  const logoUrl = window.location.origin + "/assets/logo-vertical.png";
  const blocks = remitos.map((r, idx) => {
    const totalCant = r.items.reduce((s, i) => s + Number(i.cant), 0);
    const breakStyle = idx < remitos.length - 1 ? "page-break-after:always;margin-bottom:12px" : "";
    return `<div style="${breakStyle}">${buildRemitoTableHtml({ ...r, totalCant, logoUrl })}</div>`;
  }).join("");

  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8">
<title>Remitos (${remitos.length})</title>
<style>
  * { margin:0; padding:0; box-sizing:border-box; }
  @page { size: A4; margin: 8mm; }
  body { font-family: Arial, Helvetica, sans-serif; font-size:11px; color:#000; font-weight:600; padding:14px; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  @media print { body { padding:0; } }
</style></head><body>${blocks}
<script>window.onload=function(){window.print();}<\/script>
</body></html>`;

  const win = window.open("", "_blank", "width=900,height=720");
  if (win) { win.document.write(html); win.document.close(); }
}

// =====================================================================
// VÍNCULO LÍNEA DEL REMITO ↔ CATÁLOGO
// =====================================================================
// El stock sabe qué descontar de una línea SOLO por su productId/presId (vía
// st_sku_map). La descripción es texto libre para el remito impreso. Estas
// funciones evitan que el vínculo se pierda por tocar el texto: antes, agregar
// " (SIN ETIQUETA)" o " (ZIPLOC)" a una línea elegida del catálogo la
// desvinculaba en silencio y esa venta nunca se descontaba.
const normLinea = (s) => searchNormalize(s).replace(/\s+/g, " ").trim();
const etiquetaCatalogo = (p, pr) => `${p.name} — ${pr?.label || ""}`;

// Presentación del catálogo cuya etiqueta es EXACTAMENTE esta descripción
// (sin tildes ni mayúsculas). Mismo criterio que st_sync_pedido en la base.
function presentacionPorEtiqueta(products, desc) {
  const d = normLinea(desc);
  if (!d) return null;
  for (const p of products || []) {
    for (const pr of p.presentations || []) {
      if (normLinea(etiquetaCatalogo(p, pr)) === d) return { productId: p.id, presId: pr.id };
    }
  }
  return null;
}

// ¿La descripción editada sigue siendo la del producto vinculado? Sí mientras
// empiece con su etiqueta del catálogo: sumarle una aclaración no cambia qué
// se vendió; cambiar la presentación ("60 ml" → "100 ml") sí.
function sigueSiendoElProducto(products, item, desc) {
  if (!item.productId) return false;
  const p = (products || []).find((x) => x.id === item.productId);
  const pr = p && (p.presentations || []).find((x) => x.id === item.presId);
  if (!pr) return false;
  return normLinea(desc).startsWith(normLinea(etiquetaCatalogo(p, pr)));
}

// =====================================================================
// PRODUCT SEARCH SELECT — combobox con búsqueda tipeada para la remitera
// =====================================================================
// Combobox CONTROLADO: el texto que se ve es la descripción del ítem (value).
// Escribir actualiza la descripción en vivo (onChangeText) → siempre se guarda,
// aunque el producto no esté en el catálogo. El dropdown es solo una ayuda:
// elegir una opción del catálogo completa nombre + precio (onSelect).
function ProductSearchSelect({ products, value, onChangeText, onSelect, lista = "minorista" }) {
  const [open, setOpen] = useStateA(false);
  const [highlight, setHighlight] = useStateA(0);
  const [rect, setRect] = useStateA(null);
  const inputRef = React.useRef(null);
  const query = value || "";

  const options = useMemoA(() => {
    const q = searchNormalize(query.trim()); // ignora tildes: "capsulas" == "Cápsulas"
    if (!q) return [];
    // Incluye los productos ocultos en la web: se siguen vendiendo por remito, y
    // si no aparecen acá se escriben a mano y esa venta no descuenta stock.
    const all = (products || []).flatMap((p) =>
      p.presentations.map((pr) => ({
        productId: p.id, presId: pr.id,
        oculto: p.visible === false || pr.visible === false,
        label: etiquetaCatalogo(p, pr),
        price: presPriceFor(pr, lista),
        searchText: searchNormalize(`${p.name} ${pr.label}`),
      }))
    );
    return all.filter((o) => o.searchText.includes(q)).slice(0, 30);
  }, [products, query, lista]);

  useEffectA(() => { setHighlight(0); }, [query]);

  // Reposicionar el dropdown cuando se abre / cambia el input / scrollea el modal
  useEffectA(() => {
    if (!open) return;
    const measure = () => {
      if (inputRef.current) setRect(inputRef.current.getBoundingClientRect());
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, query]);

  const choose = (o) => {
    onSelect(o.productId, o.presId);
    setOpen(false);
  };

  const onKey = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setHighlight((h) => Math.min(h + 1, options.length - 1)); }
    else if (e.key === "ArrowUp")  { e.preventDefault(); setHighlight((h) => Math.max(h - 1, 0)); }
    else if (e.key === "Enter")    { if (open && options[highlight]) { e.preventDefault(); choose(options[highlight]); } }
    else if (e.key === "Escape")   { setOpen(false); }
  };

  // Ancho y posición del dropdown flotante (position: fixed, escapa del modal-body)
  const dropdownWidth = rect ? Math.max(rect.width, 420) : 420;
  const dropdownStyle = rect ? {
    position: "fixed",
    top: rect.bottom + 2,
    left: Math.min(rect.left, window.innerWidth - dropdownWidth - 12),
    width: dropdownWidth,
    zIndex: 9999,
    background: "white",
    border: "1px solid var(--line-2)",
    borderRadius: 6,
    boxShadow: "0 8px 24px rgba(0,0,0,0.18)",
  } : { display: "none" };

  return (
    <div style={{ position: "relative" }}>
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={(e) => { onChangeText(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={onKey}
        placeholder="Buscar o escribir un producto…"
        style={{ fontSize: 13, color: "var(--ink-1)", width: "100%" }}
      />
      {open && options.length > 0 && (
        <div style={{ ...dropdownStyle, maxHeight: 460, overflowY: "auto" }}>
          {options.map((o, i) => (
            <div
              key={o.productId + "::" + o.presId}
              onMouseDown={(e) => { e.preventDefault(); choose(o); }}
              onMouseEnter={() => setHighlight(i)}
              style={{
                padding: "10px 14px", cursor: "pointer", fontSize: 13,
                background: i === highlight ? "var(--primary-soft)" : "white",
                color: i === highlight ? "var(--primary)" : "var(--ink-1)",
                borderBottom: "1px solid #f0f0f0",
                display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12,
              }}
            >
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {o.label}
                {o.oculto && <span style={{ marginLeft: 8, fontSize: 11, color: "var(--ink-3)", fontWeight: 400 }}>(oculto en la web)</span>}
              </span>
              <span style={{ fontSize: 12, color: "var(--ink-3)", fontFamily: "var(--mono)", flexShrink: 0, fontWeight: 600 }}>{fmtPrice(o.price)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// =====================================================================
// STOCK LINK SEARCH SELECT — vincular un renglón sin catálogo con el inventario
// =====================================================================
// Para las líneas del remito que NO están en el catálogo de la tienda (venta
// suelta fuera de los productos web: se armó con materia prima e insumos
// sueltos, sin que el producto terminado esté registrado). Busca directo
// contra st_items —el inventario de https://somos-setas-stock.vercel.app,
// mismo proyecto de Supabase— para armarle a esa línea una receta ad-hoc
// (uno o más ítems, cada uno con su cantidad por unidad vendida) y que
// descuente stock al confirmar el remito, sin pasar por st_sku_map (que solo
// conoce el catálogo web). Ver supabase/stock_remito_receta_2026-09-18.sql.
// ---------------------------------------------------------------------
// ¿Qué ítem del stock es esta línea escrita a mano?
//
// En 45 días, 282 líneas de remito (unas 1.050 unidades) no descontaron
// stock porque se escribieron a mano y nadie les cargó qué salía del
// depósito: extractos "sin etiqueta", cápsulas a granel, reventa. Acá se
// propone el ítem más parecido para vincularlo con un toque. Es una
// propuesta: la persona la confirma, nunca se vincula sola.
// ---------------------------------------------------------------------
const STOCK_VACIAS = new Set(["de", "del", "la", "el", "los", "las", "en", "con", "por", "x", "y", "gotas", "ml", "gr", "grs", "g", "kg", "k", "u", "un", "unidad", "unidades", "cc", "mg"]);
function tokensStock(texto) {
  return searchNormalize(String(texto || "").replace(/\(.*?\)/g, " "))
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !STOCK_VACIAS.has(w) && !/^\d+$/.test(w))
    // "cápsulas"/"capsula", "ashwagandha"/"ashwaganda": se comparan por la raíz
    .map((w) => (w.length > 4 ? w.replace(/s$/, "").slice(0, 6) : w));
}
function sugerirStock(desc, stockItems) {
  const d = new Set(tokensStock(desc));
  if (!d.size) return [];
  // A granel no salió un producto terminado sino materia prima suelta, y
  // cuántos gramos lleva cada unidad no se puede adivinar: se busca a mano.
  if (/granel|ziploc/.test(searchNormalize(String(desc || "")))) return [];
  const esCombinado = String(desc || "").includes("+");
  const sinEtiqueta = /sin\s*e\w*q/.test(searchNormalize(String(desc || "")));
  const numerosDesc = new Set(String(desc || "").match(/\d+/g) || []);
  const candidatos = [];
  for (const it of stockItems || []) {
    // Una venta saca un producto (o materia prima suelta), nunca sólo una etiqueta o un envase
    if (it.categoria !== "producto" && it.categoria !== "materia_prima") continue;
    const data = it.data || {};
    const nombre = tokensStock(it.nombre);
    if (!nombre.length) continue;
    // Todo el nombre del ítem tiene que estar en la descripción
    if (nombre.some((w) => !d.has(w))) continue;
    const delItem = new Set([...nombre, ...tokensStock(data.tipo), ...tokensStock(data.presentacion)]);
    let puntos = nombre.length * 2;
    if (it.categoria === "producto") puntos += 1;
    if (tokensStock(data.tipo).some((w) => d.has(w))) puntos += 3;
    if ((String(data.presentacion || "").match(/\d+/g) || []).some((n) => numerosDesc.has(n))) puntos += 2;
    if (it.categoria === "producto") puntos += !!data.sinEtiquetar === sinEtiqueta ? 2 : -2;
    // "Melena + Ashwagandha" no es "Melena": la mezcla va con la mezcla
    puntos += String(it.nombre || "").includes("+") === esCombinado ? 1 : -2;
    // Lo que la descripción dice y el ítem no ("Serum … Rosas") resta
    for (const w of d) if (!delItem.has(w)) puntos -= 1;
    if (puntos >= 5) candidatos.push({ it, puntos });
  }
  return candidatos.sort((a, b) => b.puntos - a.puntos).slice(0, 3).map((c) => c.it);
}

function StockItemSearchSelect({ stockItems, onSelect }) {
  const [q, setQ] = useStateA("");
  const [open, setOpen] = useStateA(false);
  const [rect, setRect] = useStateA(null);
  const inputRef = React.useRef(null);

  const options = useMemoA(() => {
    const nq = searchNormalize(q.trim());
    if (!nq) return [];
    return (stockItems || [])
      .filter((it) => searchNormalize(`${it.nombre} ${it.codigo}`).includes(nq))
      .slice(0, 20);
  }, [stockItems, q]);

  // El renglón del remito recorta con overflow:hidden (para las esquinas
  // redondeadas de la tabla) y el modal entero scrollea: un dropdown con
  // position:absolute quedaría cortado ahí adentro. Con position:fixed y la
  // posición medida en vivo (mismo truco que ProductSearchSelect) escapa de
  // ambos y siempre se ve completo, sin importar dónde esté la fila.
  useEffectA(() => {
    if (!open) return;
    const medir = () => { if (inputRef.current) setRect(inputRef.current.getBoundingClientRect()); };
    medir();
    window.addEventListener("resize", medir);
    window.addEventListener("scroll", medir, true);
    return () => {
      window.removeEventListener("resize", medir);
      window.removeEventListener("scroll", medir, true);
    };
  }, [open, q]);

  const dropdownStyle = rect ? {
    position: "fixed", top: rect.bottom + 2, left: rect.left, width: rect.width,
    zIndex: 9999, background: "white", border: "1px solid var(--line-2)", borderRadius: 6,
    boxShadow: "0 8px 24px rgba(0,0,0,0.18)", maxHeight: 260, overflowY: "auto",
  } : { display: "none" };

  return (
    <div style={{ position: "relative", marginTop: 4 }}>
      <input
        ref={inputRef}
        type="text"
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Buscar en el stock qué salió del depósito…"
        style={{ fontSize: 11.5, width: "100%", color: "var(--ink-3)", border: "1px dashed var(--line-2)", background: "transparent" }}
      />
      {open && options.length > 0 && (
        <div style={dropdownStyle}>
          {options.map((it) => (
            <div
              key={it.categoria + "::" + it.codigo}
              onMouseDown={(e) => { e.preventDefault(); onSelect(it); setQ(""); setOpen(false); }}
              style={{
                padding: "8px 12px", cursor: "pointer", fontSize: 12.5,
                borderBottom: "1px solid #f0f0f0",
                display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10,
              }}
            >
              <span>{it.nombre} <span style={{ color: "var(--ink-3)", fontFamily: "var(--mono)" }}>{it.codigo}</span></span>
              <span style={{ color: "var(--ink-3)", flexShrink: 0, fontSize: 11.5 }}>
                {it.actual}{it.data && it.data.unidad ? " " + it.data.unidad : ""}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Buscador de CLIENTES para el remito. Igual que el de productos: se puede escribir
// un cliente nuevo a mano, y el dropdown lista los que ya compraron (derivados de
// los pedidos con groupCustomersFromOrders). Elegir uno completa todos sus datos.
function ClienteSearchSelect({ customers, value, onChangeText, onSelect }) {
  const [open, setOpen] = useStateA(false);
  const [highlight, setHighlight] = useStateA(0);
  const [rect, setRect] = useStateA(null);
  const inputRef = React.useRef(null);
  const query = value || "";

  const options = useMemoA(() => {
    const q = searchNormalize(query.trim()); // ignora tildes
    const all = customers || [];
    // Sin texto: mostramos los últimos clientes, así se puede elegir sin escribir.
    if (!q) return all.slice(0, 30);
    return all
      .filter((c) => searchNormalize([c.name, c.dni, c.email, c.contact, c.city].filter(Boolean).join(" ")).includes(q))
      .slice(0, 30);
  }, [customers, query]);

  useEffectA(() => { setHighlight(0); }, [query]);

  useEffectA(() => {
    if (!open) return;
    const measure = () => { if (inputRef.current) setRect(inputRef.current.getBoundingClientRect()); };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, query]);

  const choose = (c) => { onSelect(c); setOpen(false); };

  const onKey = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setHighlight((h) => Math.min(h + 1, options.length - 1)); }
    else if (e.key === "ArrowUp")  { e.preventDefault(); setHighlight((h) => Math.max(h - 1, 0)); }
    else if (e.key === "Enter")    { if (open && options[highlight]) { e.preventDefault(); choose(options[highlight]); } }
    else if (e.key === "Escape")   { setOpen(false); }
  };

  const dropdownWidth = rect ? Math.max(rect.width, 420) : 420;
  const dropdownStyle = rect ? {
    position: "fixed",
    top: rect.bottom + 2,
    left: Math.min(rect.left, window.innerWidth - dropdownWidth - 12),
    width: dropdownWidth,
    zIndex: 9999,
    background: "white",
    border: "1px solid var(--line-2)",
    borderRadius: 6,
    boxShadow: "0 8px 24px rgba(0,0,0,0.18)",
  } : { display: "none" };

  return (
    <div style={{ position: "relative" }}>
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={(e) => { onChangeText(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={onKey}
        placeholder="Buscar un cliente habitual o escribir uno nuevo…"
        style={{ fontSize: 13, color: "var(--ink-1)", width: "100%" }}
      />
      {open && options.length > 0 && (
        <div style={{ ...dropdownStyle, maxHeight: 400, overflowY: "auto" }}>
          <div style={{ padding: "7px 14px", fontSize: 10, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--ink-3)", background: "var(--bg-2)", borderBottom: "1px solid #f0f0f0" }}>
            Clientes que ya compraron
          </div>
          {options.map((c, i) => (
            <div
              key={c.key}
              onMouseDown={(e) => { e.preventDefault(); choose(c); }}
              onMouseEnter={() => setHighlight(i)}
              style={{
                padding: "9px 14px", cursor: "pointer", fontSize: 13,
                background: i === highlight ? "var(--primary-soft)" : "white",
                borderBottom: "1px solid #f0f0f0",
                display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12,
              }}
            >
              <span style={{ overflow: "hidden" }}>
                <span style={{ fontWeight: 600, color: i === highlight ? "var(--primary)" : "var(--ink-1)" }}>{c.name || "—"}</span>
                <span style={{ display: "block", fontSize: 11, color: "var(--ink-3)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {[c.dni && `DNI ${c.dni}`, c.city, c.contact].filter(Boolean).join(" · ") || c.email}
                </span>
              </span>
              <span style={{ flexShrink: 0, textAlign: "right" }}>
                <span style={{ display: "block", fontSize: 11, color: "var(--ink-3)" }}>{c.orderCount} pedido{c.orderCount !== 1 ? "s" : ""}</span>
                {c.totalPending > 0 && (
                  <span className="mono" style={{ fontSize: 11, fontWeight: 700, color: "#c0392b" }}>Debe {fmtPrice(c.totalPending)}</span>
                )}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// =====================================================================
// REMITO MODAL
// =====================================================================
function RemitoModal({ store, onClose, order, readOnly = false }) {
  const today = new Date();
  const dateStr = today.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });

  // Número con formato NN-DDMMYY. Si viene de pedido, usa la secuencia diaria; si es manual, 01-DDMMYY de hoy.
  const genNumero = () => genRemitoNumero(order || null, store?.orders);

  // Cuando viene un pedido con tier/cupón, no usamos un descuento manual: cada concepto
  // se muestra como línea separada. Por eso devolvemos 0 acá.
  const calcDiscountPct = () => 0;

  const initItems = () => {
    // Remitos guardados antes del arreglo pueden tener líneas del catálogo que
    // perdieron el vínculo: si la descripción es exactamente la etiqueta de una
    // presentación, se recupera (la base hace lo mismo al sincronizar el stock).
    const revincular = (i) => {
      if (i.productId || (i.stockComponentes || []).length) return i;
      const hit = presentacionPorEtiqueta(store.products, i.desc);
      return hit ? { ...i, ...hit } : i;
    };
    if (order?.remito?.items) return order.remito.items.map((i) => revincular({ ...i, id: i.id || Math.random().toString(36).slice(2) }));
    if (order?.items) {
      // productId/presId viajan del pedido web al remito: sin ellos, guardar el
      // remito reescribía el pedido sin vínculo y el stock devolvía lo descontado.
      return order.items.map((i, idx) => revincular({
        id: String(idx + 1),
        desc: i.presLabel ? `${i.productName} — ${i.presLabel}` : i.productName,
        cant: i.qty,
        unitario: i.price,
        lote: "",
        productId: i.productId || "",
        presId: i.presId || "",
        stockComponentes: i.stockComponentes || [],
        sinStock: !!i.sinStock,
      }));
    }
    return [{ id: "1", desc: "", cant: 1, unitario: 0, lote: "" }];
  };

  const [cliente, setCliente] = useStateA(order?.remito?.cliente || order?.name || "");
  const [dni, setDni]         = useStateA(order?.remito?.dni || order?.dni || "");
  // Resto de la ficha del cliente. Se guardan en el remito Y en el pedido, así
  // el cliente queda completo en el listado de Clientes y en el control de pagos.
  const [email, setEmail]         = useStateA(order?.remito?.email || order?.email || "");
  const [contacto, setContacto]   = useStateA(order?.remito?.contacto || order?.contact || "");
  const [ciudad, setCiudad]       = useStateA(order?.remito?.ciudad || order?.city || "");
  const [cp, setCp]               = useStateA(order?.remito?.cp || order?.postalCode || "");
  // Clave del cliente habitual elegido (null = cliente nuevo escrito a mano).
  const [clienteKey, setClienteKey] = useStateA(null);
  // Siempre con el formato NN-DDMMYY (corrige también remitos guardados con formato viejo)
  const [numero, setNumero] = useStateA(genNumero());
  const [fecha, setFecha] = useStateA(order?.remito?.fecha || dateStr);
  // Descuento puede ser por porcentaje o por monto fijo.
  // Valores que escribe el usuario (input "pendiente"):
  const [descuentoMode, setDescuentoMode]   = useStateA(order?.remito?.descuentoMode || "pct"); // "pct" | "fijo"
  const [descuentoPct,  setDescuentoPct]    = useStateA(order?.remito?.descuentoPct ?? calcDiscountPct());
  const [descuentoFijo, setDescuentoFijo]   = useStateA(order?.remito?.descuentoFijo ?? 0);
  // Valores ya APLICADOS al total. Al abrir el modal arrancan iguales al input (lo que estaba guardado).
  // Solo cambian cuando el usuario hace click en "Aplicar descuento".
  const [appliedMode, setAppliedMode] = useStateA(order?.remito?.descuentoMode || "pct");
  const [appliedPct,  setAppliedPct]  = useStateA(order?.remito?.descuentoPct ?? 0);
  const [appliedFijo, setAppliedFijo] = useStateA(order?.remito?.descuentoFijo ?? 0);
  // Descuentos del pedido (tier y cupón) — se muestran en líneas separadas y no se editan acá.
  // El monto del TRAMO se recalcula más abajo desde el subtotal actual (ver tierDiscAmt).
  const couponDiscAmt = order?.remito?.couponDiscAmt ?? order?.couponDiscAmt ?? 0;
  const tierName      = order?.remito?.tierName      ?? order?.tierName      ?? "";
  const couponCode    = order?.remito?.couponCode    ?? order?.couponCode    ?? "";
  // Pedido enviado por WhatsApp: % de descuento (comisión de Mercado Pago que no
  // se pagó). Viene del pedido y no se edita acá; el monto se recalcula abajo.
  const whatsappPct   = Number(order?.remito?.whatsappPct ?? order?.whatsappPct ?? 0) || 0;
  // Nuevos campos
  const [loteGlobal, setLoteGlobal]               = useStateA(order?.remito?.loteGlobal || "");
  const [entregaTipo, setEntregaTipo]             = useStateA(order?.remito?.entregaTipo || order?.entregaTipo || "sucursal");
  const [shippingCost, setShippingCost]           = useStateA(order?.remito?.shippingCost ?? order?.shippingCost ?? 0);
  const [datosDespacho, setDatosDespacho]         = useStateA(order?.remito?.datosDespacho || "DESPACHO PRODUCTO FINAL  R-DPF-BPN.01");
  const [domicilioEntrega, setDomicilioEntrega]   = useStateA(
    order?.remito?.domicilioEntrega ||
    entregaSucursalTexto(order) ||
    unirDomicilio(order?.domicilio, order?.city, order?.postalCode) ||
    ""
  );
  const [items, setItems] = useStateA(initItems);
  // Inventario del stock (st_items), para vincular renglones sin catálogo web.
  // Se trae una sola vez al abrir el remito. Si la cuenta logueada no tiene
  // acceso a la plataforma de stock (no está en st_users, o RLS la bloquea),
  // el buscador de vínculo se queda sin resultados para siempre — por eso se
  // guarda el error, para avisarlo en la fila en vez de fallar en silencio.
  const [stockItems, setStockItems] = useStateA([]);
  const [stockItemsError, setStockItemsError] = useStateA(null);
  // Vínculo presentación de la tienda → ítem del inventario (st_sku_map). null
  // mientras carga o si la cuenta no tiene acceso: en ese caso no se opina.
  const [skuMap, setSkuMap] = useStateA(null);
  // RLS no da error a quien no está en st_users: devuelve listas vacías. Sin
  // este flag, un mapa vacío se leía como "nada está vinculado" y cada línea
  // mostraba un aviso falso (el descuento real lo hace la base igual).
  const [sinAccesoStock, setSinAccesoStock] = useStateA(false);
  useEffectA(() => {
    let cancelado = false;
    (async () => {
      // ss_stock_para_remito() deja leer inventario y vínculos a todo usuario
      // activo del panel. Si la función todavía no existe, se leen las tablas.
      const rpc = await window.sb.rpc("ss_stock_para_remito");
      if (cancelado) return;
      if (!rpc.error && rpc.data) {
        setStockItems(rpc.data.items || []);
        setSkuMap(rpc.data.map || []);
        return;
      }
      const [it, mp] = await Promise.all([
        window.sb.from("st_items").select("categoria,codigo,nombre,actual,data"),
        window.sb.from("st_sku_map").select("producto_id,pres_id,categoria,codigo,activo"),
      ]);
      if (cancelado) return;
      if (it.error) { setStockItemsError(it.error.message); return; }
      if (!(it.data || []).length && !(mp.data || []).length) { setSinAccesoStock(true); return; }
      setStockItems(it.data || []);
      if (!mp.error && mp.data) setSkuMap(mp.data);
    })();
    return () => { cancelado = true; };
  }, []);

  // Qué va a descontar cada línea al confirmar el pedido. Espeja st_sync_pedido:
  // receta ad-hoc → esos ítems; producto del catálogo → su vínculo en st_sku_map;
  // si no hay ninguna de las dos, la venta no toca el stock.
  const destinoStock = (item) => {
    const comps = (item.stockComponentes || []).filter((c) => c.codigo && Number(c.cantidad) > 0);
    if (comps.length) return { estado: "adhoc" };
    // Marcada a propósito: no es mercadería (flete, redondeo, un servicio)
    if (item.sinStock && !item.productId) return { estado: "sinStock" };
    if (!item.productId) return { estado: "nada" };
    if (!skuMap) return { estado: "desconocido" };
    const m = skuMap.find((x) => x.producto_id === item.productId && x.pres_id === item.presId && x.activo);
    const it = m && stockItems.find((s) => s.categoria === m.categoria && s.codigo === m.codigo);
    if (!m || !it) return { estado: "sinVinculo" };
    return { estado: "ok", codigo: it.codigo, nombre: it.nombre };
  };
  const lineasSinDescontar = items.filter((i) => (i.desc || "").trim() !== "")
    .filter((i) => ["nada", "sinVinculo"].includes(destinoStock(i).estado));
  // Lista de precios del remito manual. No aplica a los remitos que vienen de un
  // pedido web: ahí los precios son los que el cliente ya pagó en la tienda.
  const [lista, setLista] = useStateA(() => {
    if (order?.remito?.lista) return order.remito.lista;
    const perfil = tipoClienteDeclarado(order);
    return perfil && perfil !== "minorista" ? "mayorista" : "minorista";
  });
  // Perfil comercial del cliente. En los pedidos de la tienda ya viene elegido
  // por el cliente; en los remitos manuales se carga acá. Va impreso en el
  // remito y se sincroniza al pedido, que es donde vive el dato.
  const [tipoCliente, setTipoCliente] = useStateA(() => tipoClienteDeclarado(order) || "minorista");
  // CONSUMO INTERNO: el pedido lo hace gente de la casa. No es una venta —queda
  // fuera de facturación, de productos vendidos y del control de pagos— pero
  // igual descuenta stock cuando se confirma, porque se gastaron los productos,
  // las bolsas y la materia prima lo mismo que en una venta.
  const [consumoInterno, setConsumoInterno] = useStateA(!!order?.consumoInterno);
  const [saved, setSaved] = useStateA(false);
  // Para remitos manuales (sin pedido), guardamos el id del pedido creado en un ref
  // (síncrono) así clics rápidos de Guardar/Imprimir no crean pedidos duplicados.
  const manualOrderIdRef = React.useRef(null);

  // Bloquear el scroll del dashboard de fondo mientras el modal está abierto,
  // así solo scrollea el remito (una sola barra) y no la lista de pedidos detrás.
  useEffectA(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  // Al cambiar el tipo de entrega → aplicar el costo por defecto de ese tipo.
  // Se saltea la primera ejecución (al abrir) para NO pisar el costo ya guardado
  // del pedido/remito. El admin siempre puede editar el monto a mano.
  const shippingFirstRun = React.useRef(true);
  useEffectA(() => {
    if (shippingFirstRun.current) { shippingFirstRun.current = false; return; }
    setShippingCost(shippingDefaultFor(entregaTipo, store.config));
  }, [entregaTipo]);

  // Crédito a favor del cliente (notas de crédito emitidas − ya gastado). Se descuenta
  // del total del remito. Al reabrir un remito guardado se respeta el valor ya aplicado;
  // en un remito nuevo se propone usar todo el crédito disponible.
  // Clientes ya existentes (derivados de los pedidos) para el buscador y el crédito.
  const customers = useMemoA(() => groupCustomersFromOrders(store.orders), [store.orders]);

  // Al elegir un cliente habitual del buscador se completa toda su ficha.
  const pickCliente = (c) => {
    setClienteKey(c.key);
    setCliente(c.name || "");
    setDni(c.dni || "");
    setEmail(c.email || "");
    setContacto(c.contact || "");
    setCiudad(c.city || "");
    setCp(c.postalCode || "");
    // El domicilio de entrega solo se pisa si el cliente tiene uno cargado.
    const dom = unirDomicilio(c.domicilio, c.city, c.postalCode);
    if (dom) setDomicilioEntrega(dom);
    datosEnvioClienteRef.current = { calle: c.calle, numero: c.numero, pisoDepto: c.pisoDepto, provincia: c.provincia, telefono: c.telefono, dom };
  };
  // Lo que Andreani necesita del cliente elegido (dirección en partes, provincia,
  // teléfono) para que el pedido manual nazca listo para despachar.
  const datosEnvioClienteRef = useRefA(null);

  const creditPool = useMemoA(() => {
    // Crédito del cliente (agrupado por datos repetidos) + lo que este remito ya
    // tenía aplicado, para poder re-decidir cuánto usar sin perder el disponible.
    if (order) {
      const cust = customers.find((c) => (c.orders || []).some((oo) => oo.id === order.id));
      if (!cust) return 0;
      return (cust.creditAvailable || 0) + (Number(order.creditApplied) || 0);
    }
    // Remito manual con un cliente habitual elegido: su crédito también se puede usar.
    if (clienteKey) return customers.find((c) => c.key === clienteKey)?.creditAvailable || 0;
    return 0;
  }, [order, customers, clienteKey]);
  const [creditAplicado, setCreditAplicado] = useStateA(() =>
    order?.remito ? (Number(order.remito.creditAplicado) || 0) : creditPool
  );

  const subtotal = items.reduce((s, i) => s + Number(i.cant) * Number(i.unitario), 0);
  // Monto del descuento por TRAMO recalculado sobre el subtotal actual (no congelado):
  // el % siempre coincide con la tasa del tramo (Mayorista 30% / Distribuidor 40%).
  const tierDiscAmt = Math.round(subtotal * tierRateFromName(tierName));
  // El descuento manual SOLO impacta cuando se hace click en "Aplicar descuento":
  // el cálculo usa los valores APLICADOS, no los del input. Se suma a tier/cupón si los hay.
  const manualDiscAmt = appliedMode === "fijo"
    ? Math.min(Number(appliedFijo) || 0, subtotal)
    : Math.round(subtotal * Number(appliedPct) / 100);
  // Indica si hay cambios pendientes de aplicar (input != aplicado).
  const isDescuentoPending =
    descuentoMode !== appliedMode ||
    Number(descuentoPct)  !== Number(appliedPct) ||
    Number(descuentoFijo) !== Number(appliedFijo);
  // Descuento del pedido por WhatsApp, sobre los productos después de tramo y cupón.
  const whatsappDescAmt = descuentoWhatsapp(subtotal - Number(tierDiscAmt) - Number(couponDiscAmt), whatsappPct);
  // discAmt total = tier + cupón + WhatsApp + manual
  const discAmt  = Number(tierDiscAmt) + Number(couponDiscAmt) + whatsappDescAmt + manualDiscAmt;
  // El envío se cobra para sucursal Y domicilio; los retiros (local/dietética) son gratis.
  const shippingAmt = isFreeDelivery(entregaTipo) ? 0 : Number(shippingCost) || 0;
  const totalBeforeCredit = subtotal - discAmt + shippingAmt;
  // El crédito aplicado se limita al crédito disponible y a lo que queda por pagar.
  const creditMax  = Math.min(Number(creditPool) || 0, Math.max(totalBeforeCredit, 0));
  const creditUsed = Math.min(Math.max(Number(creditAplicado) || 0, 0), creditMax);
  const total    = totalBeforeCredit - creditUsed;
  const totalCant = items.reduce((s, i) => s + Number(i.cant), 0);
  // Porcentajes para mostrar en líneas separadas
  const tierPct   = (tierDiscAmt   && subtotal) ? Math.round((Number(tierDiscAmt)   / subtotal) * 100) : 0;
  const couponPct = (couponDiscAmt && subtotal) ? Math.round((Number(couponDiscAmt) / subtotal) * 100) : 0;

  const addItem    = () => setItems((prev) => [...prev, { id: Date.now().toString(), desc: "", cant: 1, unitario: 0, lote: "" }]);
  const removeItem = (id) => setItems((prev) => prev.length > 1 ? prev.filter((i) => i.id !== id) : prev);
  // Editar la descripción NO desvincula la línea mientras siga empezando con la
  // etiqueta del producto (p. ej. "… — 60 ml (SIN ETIQUETA)"): se sigue
  // descontando del stock. Solo se desvincula si se cambia el producto o la
  // presentación. Tocar el texto lo marca como precio manual (como antes, cuando
  // desvinculaba): un cambio de lista no le pisa el precio al usuario.
  const updateItem = (id, field, val) => setItems((prev) => prev.map((i) => {
    if (i.id !== id) return i;
    if (field !== "desc") return { ...i, [field]: val };
    return sigueSiendoElProducto(store.products, i, val)
      ? { ...i, desc: val, precioManual: true }
      : { ...i, desc: val, productId: "", presId: "", precioManual: true };
  }));
  const desvincular = (id) => setItems((prev) => prev.map((i) => i.id === id ? { ...i, productId: "", presId: "" } : i));
  const marcarSinStock = (id, valor) => setItems((prev) => prev.map((i) => i.id === id ? { ...i, sinStock: valor } : i));

  // Freno antes de guardar: si quedan líneas que no van a descontar y nadie
  // dijo por qué, se pregunta una vez. No bloquea (hay ventas que no están en
  // el stock), pero deja de pasar sin que nadie lo decida.
  const [frenoStock, setFrenoStock] = useStateA(null);
  const conFreno = (accion, hacer) => () => {
    if (!readOnly && lineasSinDescontar.length > 0 && frenoStock !== accion) {
      setFrenoStock(accion);
      return;
    }
    setFrenoStock(null);
    hacer();
  };

  // Receta ad-hoc de un renglón sin catálogo: uno o más ítems del inventario
  // (materia prima, insumos, etiquetas…) que esa venta suelta consume, cada
  // uno con su cantidad POR UNIDAD vendida de la línea (igual criterio que
  // la receta de un producto: al confirmar se multiplica por item.cant).
  const addComponente = (itemId, stockItem) => setItems((prev) => prev.map((i) => {
    if (i.id !== itemId) return i;
    const actuales = i.stockComponentes || [];
    if (actuales.some((c) => c.categoria === stockItem.categoria && c.codigo === stockItem.codigo)) return i;
    return { ...i, stockComponentes: [...actuales, { categoria: stockItem.categoria, codigo: stockItem.codigo, nombre: stockItem.nombre, cantidad: 1 }] };
  }));
  const quitarComponente = (itemId, idx) => setItems((prev) => prev.map((i) => i.id === itemId
    ? { ...i, stockComponentes: (i.stockComponentes || []).filter((_, k) => k !== idx) }
    : i));
  const setCantidadComponente = (itemId, idx, val) => setItems((prev) => prev.map((i) => i.id === itemId
    ? { ...i, stockComponentes: (i.stockComponentes || []).map((c, k) => k === idx ? { ...c, cantidad: val } : c) }
    : i));

  const quickFill = (itemId, productId, presId) => {
    const prod = store.products.find((p) => p.id === productId);
    if (!prod) return;
    const pres = prod.presentations.find((p) => p.id === presId) || prod.presentations[0];
    setItems((prev) => prev.map((i) => i.id === itemId
      ? { ...i, productId, presId, desc: etiquetaCatalogo(prod, pres), unitario: presPriceFor(pres, lista), precioManual: false }
      : i));
  };

  // Al cambiar de lista se re-precian las líneas cargadas desde el catálogo.
  // Las escritas o retocadas a mano conservan el precio que puso el usuario.
  const cambiarLista = (nueva) => {
    setLista(nueva);
    setItems((prev) => prev.map((i) => {
      const prod = i.productId && !i.precioManual && store.products.find((p) => p.id === i.productId);
      if (!prod) return i;
      const pres = prod.presentations.find((p) => p.id === i.presId);
      if (!pres) return i;
      return { ...i, unitario: presPriceFor(pres, nueva) };
    }));
  };

  // Elegir el perfil también mueve la lista de precios, pero solo en los remitos
  // manuales: en los que vienen de la tienda los precios son los que el cliente
  // ya pagó y no se tocan. Mayorista y Distribuidor comparten lista mayorista
  // (igual que en la tienda), y después se puede ajustar la lista a mano.
  const cambiarTipoCliente = (nuevo) => {
    setTipoCliente(nuevo);
    if (order) return;
    cambiarLista(nuevo === "minorista" ? "minorista" : "mayorista");
  };

  // Estilo de los chips del encabezado del remito (perfil del cliente y lista de precios).
  const rotuloRemito = { fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--primary)" };
  const chipRemito = (activo) => ({
    padding: "8px 16px", fontSize: 12, fontWeight: 700,
    border: "1.5px solid " + (activo ? "var(--primary)" : "var(--line-2)"),
    background: activo ? "var(--primary)" : "white",
    color: activo ? "white" : "var(--ink-3)",
    borderRadius: 6, cursor: "pointer",
  });

  // Ítems válidos: descartamos filas vacías (sin descripción) para no persistir basura.
  const cleanItems = () => items.filter((i) => (i.desc || "").trim() !== "");
  // Subtotal recalculado desde los ítems limpios (coincide con la suma de líneas).
  const cleanSubtotal = () => cleanItems().reduce((s, i) => s + (Number(i.cant) || 0) * (Number(i.unitario) || 0), 0);

  const remitoData = () => ({
    numero, fecha, cliente, dni, email, contacto, ciudad, cp, items: cleanItems(), lista, tipoCliente,
    // Persistimos los valores APLICADOS (lo que afecta al total impreso),
    // no los que están pendientes en el input.
    descuentoMode: appliedMode,
    descuentoPct: Number(appliedPct),
    descuentoFijo: Number(appliedFijo) || 0,
    tierDiscAmt: Number(tierDiscAmt) || 0, tierName, tierPct,
    couponDiscAmt: Number(couponDiscAmt) || 0, couponCode, couponPct,
    whatsappPct, whatsappDescAmt,
    loteGlobal, entregaTipo, shippingCost: Number(shippingCost) || 0,
    datosDespacho, domicilioEntrega,
    subtotal, discAmt, shippingAmt, total,
    creditAplicado: creditUsed,
  });

  // Convierte los ítems del remito al formato que usa el dashboard de pedidos.
  //
  // productId/presId se conservan cuando la línea salió del catálogo (las carga
  // el buscador rápido): son la única forma que tiene el sistema de stock de
  // saber QUÉ ítem del inventario descontar cuando el pedido se confirma. Las
  // líneas escritas a mano no tienen catálogo detrás; si además no se les
  // cargó una receta ad-hoc (stockComponentes, buscador de abajo), no
  // descuentan stock y aparecen listadas en Pedidos → Líneas sin vincular.
  const orderItemsFromRemito = () => cleanItems().map((i) => ({
    productId: i.productId || "", presId: i.presId || "",
    productName: i.desc || "—", presLabel: "",
    price: Number(i.unitario) || 0, qty: Number(i.cant) || 0,
    // Receta ad-hoc: ítems del inventario que consume esta línea sin catálogo
    // web (venta suelta de materia prima/insumos), cada uno con su cantidad
    // POR UNIDAD vendida.
    stockComponentes: (i.stockComponentes || []).map((c) => ({
      categoria: c.categoria, codigo: c.codigo, cantidad: Number(c.cantidad) || 0,
    })),
    // No es mercadería del depósito: Stock no la lista como pendiente de vincular.
    sinStock: !i.productId && !(i.stockComponentes || []).length && !!i.sinStock,
  }));

  const handleSave = () => {
    const rd = remitoData();
    const overrides = {
      name: cliente, dni, total,
      // Ficha del cliente: se sincroniza con el pedido para que el listado de
      // Clientes y el control de pagos muestren los datos completos.
      email, contact: contacto, city: ciudad, postalCode: cp,
      clientType: tipoCliente,
      creditApplied: creditUsed, // crédito a favor descontado en este remito
      entregaTipo, shippingCost: Number(shippingCost) || 0,
      // Sincronizamos SIEMPRE los ítems y el subtotal del pedido con lo que
      // muestra el remito, así el dashboard y las estadísticas por producto
      // reflejan cualquier edición (cantidades, líneas agregadas, etc.).
      items: orderItemsFromRemito(),
      subtotal: cleanSubtotal(),
      // Lo lee el sistema de stock para registrarlo como consumo y no como venta.
      consumoInterno,
    };

    if (order?.id) {
      // Remito de un pedido existente → sincroniza con el dashboard
      store.updateOrderRemito(order.id, rd, overrides);
    } else if (manualOrderIdRef.current) {
      // Remito manual ya creado → actualiza el mismo pedido
      store.updateOrderRemito(manualOrderIdRef.current, rd, overrides);
    } else {
      // Remito manual nuevo → crea un pedido para que aparezca en la lista.
      // ID con sufijo aleatorio para que dos remitos en el mismo milisegundo
      // no colisionen en la clave primaria (que perdería uno silenciosamente).
      const newId = "ORD-" + Date.now().toString(36).toUpperCase() + "-" + Math.random().toString(36).slice(2, 6).toUpperCase();
      manualOrderIdRef.current = newId;
      store.addOrder({
        id: newId, ts: Date.now(),
        name: cliente, dni, email,
        clientType: tipoCliente,
        // Con retiro en local el campo lleva el texto del punto de retiro, que no
        // es el domicilio del cliente: en ese caso no lo guardamos como tal.
        domicilio: entregaTipo === "local" ? "" : domicilioEntrega,
        city: ciudad, postalCode: cp,
        ...datosEnvioDeCliente(datosEnvioClienteRef.current, entregaTipo === "local" ? "" : domicilioEntrega),
        entregaTipo, contact: contacto, notes: "",
        items: orderItemsFromRemito(),
        subtotal: cleanSubtotal(),
        tierDiscAmt: Number(tierDiscAmt) || 0, tierName,
        couponCode: couponCode || null, couponDiscAmt: Number(couponDiscAmt) || 0,
        shippingCost: Number(shippingCost) || 0,
        total,
        creditApplied: creditUsed,
        status: "nuevo",
        origen: "manual",       // marca: este pedido nació de un remito manual
        consumoInterno,         // pedido de la casa: descuenta stock, no factura
        remito: rd,
      });
    }
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  // En solo lectura no se guarda nada: imprimir o descargar no debe reescribir
  // el pedido (un remito entregado o anulado queda tal cual está).
  const handlePrint = () => {
    if (!readOnly) handleSave();
    printRemitos([remitoData()]);
  };

  const handleExcel = () => {
    if (!readOnly) handleSave();
    const safeName = (cliente || "remito").replace(/[^a-z0-9]/gi, "_").toLowerCase();
    downloadRemitosAsExcel([remitoData()], `remito_${safeName}_${numero}.xls`);
  };

  return (
    <div className="modal-overlay">
      <div className="modal modal-remito">
        <div className="modal-head">
          <h3>{order ? `Remito — Pedido ${order.id}` : "Remito Manual"}</h3>
          <button className="icon-btn" onClick={onClose}><Icon.close width="18" height="18"/></button>
        </div>

        {readOnly && (
          <div style={{ padding: "10px 24px", background: "#fff4e6", borderBottom: "1px solid #f2d0a8", color: "#8a5a2b", fontSize: 12, fontWeight: 600, flexShrink: 0 }}>
            {order?.status === "entregado"
              ? "🔒 Este pedido ya fue entregado: el remito no se puede modificar. Podés verlo completo, imprimirlo o descargarlo."
              : order?.status === "anulado"
                ? "🔒 Este pedido está anulado: el remito no se puede modificar. Para volver a editarlo hay que quitarle la anulación desde la lista de pedidos."
                : "🔒 Tu usuario no tiene permiso para editar remitos. Podés verlo completo, imprimirlo o descargarlo."}
          </div>
        )}

        <div className="modal-body">
          {/* En solo lectura, el <fieldset disabled> deshabilita los campos PERO deja
              hacer scroll (a diferencia de pointer-events:none, que lo bloqueaba). */}
          <fieldset disabled={readOnly} style={{ border: 0, margin: 0, padding: 0, minWidth: 0, opacity: readOnly ? 0.9 : 1 }}>
          {/* Consumo interno: descuenta stock pero no es una venta */}
          <div style={{
            display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap",
            marginBottom: 14, padding: "10px 12px", borderRadius: 8,
            background: consumoInterno ? "#efe6f5" : "var(--bg-2)",
            border: "1px solid " + (consumoInterno ? "#c9b3d8" : "var(--line)"),
          }}>
            <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", fontSize: 12, fontWeight: 700 }}>
              <input
                type="checkbox"
                checked={consumoInterno}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setConsumoInterno(checked);
                  // Al tildarlo se ponen los precios en $0 automáticamente: es consumo
                  // de la casa, no se cobra. El botón queda para volver a forzarlo a mano
                  // si alguien cargó precios después.
                  if (checked) setItems((prev) => prev.map((i) => ({ ...i, unitario: 0 })));
                }}
                style={{ cursor: "pointer" }}
              />
              Consumo interno (no es una venta)
            </label>
            {consumoInterno ? (
              <React.Fragment>
                <span style={{ fontSize: 11.5, color: "#6a4f7a", flex: 1, minWidth: 200 }}>
                  No suma a facturación, ni a productos vendidos, ni al control de pagos. Al
                  pasarlo a En preparación descuenta stock igual que una venta.
                </span>
                <button
                  type="button"
                  onClick={() => setItems((prev) => prev.map((i) => ({ ...i, unitario: 0 })))}
                  style={{
                    padding: "6px 12px", fontSize: 11, fontWeight: 700, borderRadius: 6,
                    border: "1.5px solid #6a4f7a", background: "white", color: "#6a4f7a", cursor: "pointer",
                  }}
                >
                  Poner precios en $0
                </button>
              </React.Fragment>
            ) : (
              <span style={{ fontSize: 11.5, color: "var(--ink-3)" }}>
                Marcalo si el pedido es para uso de la casa y no se cobra.
              </span>
            )}
          </div>

          {/* Perfil del cliente (siempre) + lista de precios (solo remitos manuales) */}
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 14, padding: "10px 12px", background: "var(--primary-soft)", borderRadius: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <span style={rotuloRemito}>Perfil del cliente</span>
              <div style={{ display: "flex", gap: 6 }}>
                {CLIENT_TYPES.map((t) => (
                  <button key={t.id} type="button" onClick={() => cambiarTipoCliente(t.id)} style={chipRemito(tipoCliente === t.id)}>
                    {t.label}
                  </button>
                ))}
              </div>
              <span style={{ fontSize: 12, color: "var(--ink-3)" }}>
                {order
                  ? "Sale impreso en el remito. Los pedidos de la tienda ya lo traen elegido; acá se corrige."
                  : "Sale impreso en el remito. Mayorista y Distribuidor usan la lista mayorista."}
              </span>
            </div>
            {!order && (
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <span style={rotuloRemito}>Lista de precios</span>
                <div style={{ display: "flex", gap: 6 }}>
                  {LISTAS_PRECIO.map((l) => (
                    <button key={l.id} type="button" onClick={() => cambiarLista(l.id)} style={chipRemito(lista === l.id)}>
                      {l.label}
                    </button>
                  ))}
                </div>
                <span style={{ fontSize: 12, color: "var(--ink-3)" }}>
                  Se aplica a los productos que elijas del catálogo. Podés editar cualquier precio a mano.
                </span>
              </div>
            )}
          </div>

          {/* Encabezado del remito */}
          <div className="field-row" style={{ gap: 10, marginBottom: 12 }}>
            <div className="field" style={{ flex: 2 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span>Cliente</span>
                {clienteKey && (
                  <span style={{ padding: "1px 6px", borderRadius: 4, background: "var(--primary-soft)", color: "var(--primary)", fontSize: 9, fontWeight: 700, letterSpacing: "0.04em" }}>
                    HABITUAL
                  </span>
                )}
              </label>
              {/* Se puede elegir un cliente que ya compró (completa toda su ficha)
                  o escribir uno nuevo directamente. */}
              <ClienteSearchSelect
                customers={customers}
                value={cliente}
                onChangeText={(text) => { setCliente(text); setClienteKey(null); }}
                onSelect={pickCliente}
              />
            </div>
            <div className="field">
              <label>DNI</label>
              <input type="text" value={dni} onChange={(e) => setDni(e.target.value)} placeholder="Ej. 30.123.456"/>
            </div>
            <div className="field">
              <label>N° Remito</label>
              <input type="text" value={numero} onChange={(e) => setNumero(e.target.value)}/>
            </div>
            <div className="field">
              <label>Fecha</label>
              <input type="text" value={fecha} onChange={(e) => setFecha(e.target.value)}/>
            </div>
          </div>

          {/* Resto de la ficha del cliente */}
          <div className="field-row" style={{ gap: 10, marginBottom: 16 }}>
            <div className="field">
              <label>Email</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="cliente@email.com"/>
            </div>
            <div className="field">
              <label>Teléfono / contacto</label>
              <input type="text" value={contacto} onChange={(e) => setContacto(e.target.value)} placeholder="Ej. 261 555-1234"/>
            </div>
            <div className="field">
              <label>Localidad</label>
              <input type="text" value={ciudad} onChange={(e) => setCiudad(e.target.value)} placeholder="Ej. Godoy Cruz"/>
            </div>
            <div className="field" style={{ maxWidth: 120 }}>
              <label>CP</label>
              <input type="text" value={cp} onChange={(e) => setCp(e.target.value)} placeholder="5501"/>
            </div>
          </div>
          <div className="field-row" style={{ gap: 10, marginBottom: 16, alignItems: "flex-end" }}>
            <div className="field" style={{ maxWidth: 200 }}>
              <label>Tipo de descuento</label>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  onClick={() => setDescuentoMode("pct")}
                  style={{
                    flex: 1, padding: "8px 10px", fontSize: 12, fontWeight: 600,
                    border: "1.5px solid " + (descuentoMode === "pct" ? "var(--primary)" : "var(--line-2)"),
                    background: descuentoMode === "pct" ? "var(--primary-soft)" : "white",
                    color: descuentoMode === "pct" ? "var(--primary)" : "var(--ink-3)",
                    borderRadius: 6, cursor: "pointer",
                  }}
                >Porcentaje</button>
                <button
                  type="button"
                  onClick={() => setDescuentoMode("fijo")}
                  style={{
                    flex: 1, padding: "8px 10px", fontSize: 12, fontWeight: 600,
                    border: "1.5px solid " + (descuentoMode === "fijo" ? "var(--primary)" : "var(--line-2)"),
                    background: descuentoMode === "fijo" ? "var(--primary-soft)" : "white",
                    color: descuentoMode === "fijo" ? "var(--primary)" : "var(--ink-3)",
                    borderRadius: 6, cursor: "pointer",
                  }}
                >Monto fijo</button>
              </div>
            </div>
            {descuentoMode === "pct" ? (
              <div className="field" style={{ maxWidth: 140 }}>
                <label>Descuento %</label>
                <input type="number" value={descuentoPct} min="0" max="100" step="1" onChange={(e) => setDescuentoPct(e.target.value)}/>
              </div>
            ) : (
              <div className="field" style={{ maxWidth: 180 }}>
                <label>Descuento ($)</label>
                <input type="number" value={descuentoFijo} min="0" step="100" onChange={(e) => setDescuentoFijo(e.target.value)} placeholder="Ej. 5000"/>
              </div>
            )}
            <div className="field" style={{ maxWidth: 180 }}>
              <label>&nbsp;</label>
              <button
                type="button"
                onClick={() => {
                  setAppliedMode(descuentoMode);
                  setAppliedPct(Number(descuentoPct) || 0);
                  setAppliedFijo(Number(descuentoFijo) || 0);
                }}
                disabled={!isDescuentoPending}
                style={{
                  padding: "10px 14px",
                  fontSize: 12,
                  fontWeight: 700,
                  border: "1.5px solid " + (isDescuentoPending ? "var(--primary)" : "#c6e3cf"),
                  background: isDescuentoPending ? "var(--primary)" : "#e9f7ee",
                  color: isDescuentoPending ? "white" : "#2a7a47",
                  borderRadius: 6,
                  cursor: isDescuentoPending ? "pointer" : "default",
                  whiteSpace: "nowrap",
                  letterSpacing: "0.04em",
                  textTransform: "uppercase",
                }}
                title={isDescuentoPending ? "Aplicar al total" : "El descuento ya está aplicado"}
              >
                {isDescuentoPending ? "Aplicar descuento" : "✓ Aplicado"}
              </button>
            </div>
          </div>

          {/* Ítems */}
          <div className="remito-items-wrap">
            <div className="remito-items-head">
              <span style={{ flex: 3 }}>Producto</span>
              <span style={{ width: 64, textAlign: "center" }}>Cant.</span>
              <span style={{ width: 120, textAlign: "right" }}>Precio unit.</span>
              <span style={{ width: 120, textAlign: "right" }}>Total</span>
              <span style={{ width: 30 }}></span>
            </div>
            {items.map((item) => (
              <div key={item.id} className="remito-item-row">
                <div style={{ flex: 3 }}>
                  <ProductSearchSelect
                    products={store.products}
                    value={item.desc}
                    lista={lista}
                    onChangeText={(text) => updateItem(item.id, "desc", text)}
                    onSelect={(pid, prid) => quickFill(item.id, pid, prid)}
                  />
                  {item.productId && (() => {
                    const d = destinoStock(item);
                    if (d.estado === "desconocido") return null;
                    const ok = d.estado === "ok";
                    return (
                      <div style={{ marginTop: 4, display: "flex", alignItems: "center", gap: 8, fontSize: 11.5, fontWeight: 600, color: ok ? "#2a7a4b" : "#b45309" }}>
                        <span style={{ flex: 1, minWidth: 0 }}>
                          {ok
                            ? <>📦 Descuenta del stock: {d.nombre} <span style={{ color: "var(--ink-3)", fontWeight: 400 }}>({d.codigo})</span></>
                            : <>⚠️ Este producto no está vinculado con ningún ítem del stock: no va a descontar. Pedile al equipo de Stock que lo vincule.</>}
                        </span>
                        {!readOnly && (
                          <button type="button" onClick={() => desvincular(item.id)}
                            title="Soltar el producto del catálogo para cargar a mano qué se usó del stock"
                            style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: "var(--ink-3)", fontSize: 11, textDecoration: "underline", flexShrink: 0 }}>
                            Desvincular
                          </button>
                        )}
                      </div>
                    );
                  })()}
                  {/* Solo para líneas sin catálogo web: por defecto esas no       */}
                  {/* descuentan stock, salvo que se les cargue qué consumen acá.  */}
                  {!item.productId && item.sinStock && !(item.stockComponentes || []).length && (
                    <div style={{ marginTop: 6, display: "flex", alignItems: "center", gap: 8, fontSize: 11.5, color: "var(--ink-3)" }}>
                      <span style={{ flex: 1, minWidth: 0 }}>No sale del depósito: esta línea no descuenta stock.</span>
                      {!readOnly && (
                        <button type="button" onClick={() => marcarSinStock(item.id, false)}
                          style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: "var(--ink-3)", fontSize: 11, textDecoration: "underline", flexShrink: 0 }}>
                          Deshacer
                        </button>
                      )}
                    </div>
                  )}
                  {!item.productId && !(item.sinStock && !(item.stockComponentes || []).length) && (
                    <div style={{ marginTop: 6, padding: "7px 9px", background: "var(--primary-soft)", border: "1px dashed var(--line-2)", borderRadius: 8 }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: "var(--ink-3)", textTransform: "uppercase", letterSpacing: "0.03em", marginBottom: 5 }}>
                        No está en el catálogo — ¿qué salió del depósito?
                      </div>
                      {(item.stockComponentes || []).length === 0 && (item.desc || "").trim() !== "" && (() => {
                        const sugeridos = readOnly ? [] : sugerirStock(item.desc, stockItems);
                        return (
                          <div style={{ marginBottom: 6 }}>
                            <p style={{ margin: "0 0 6px", fontSize: 11.5, color: "#b45309", fontWeight: 600 }}>
                              ⚠️ Así como está, esta venta no descuenta stock.
                              {sugeridos.length > 0
                                ? " ¿Es alguno de estos?"
                                : /granel|ziploc/i.test(item.desc)
                                  ? " A granel: buscá abajo la materia prima y cargá cuántos gramos lleva cada unidad."
                                  : " Buscalo abajo; si no aparece, hay que darlo de alta en Stock."}
                            </p>
                            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                              {sugeridos.map((s) => (
                                <button key={s.categoria + "::" + s.codigo} type="button" onClick={() => addComponente(item.id, s)}
                                  title={"Descontar " + s.codigo + " del stock al confirmar"}
                                  style={{ padding: "6px 10px", fontSize: 11.5, fontWeight: 600, textAlign: "left", border: "1.5px solid var(--primary)", background: "white", color: "var(--primary)", borderRadius: 6, cursor: "pointer" }}>
                                  📦 {s.nombre}
                                  <span style={{ fontWeight: 400, color: "var(--ink-3)" }}>
                                    {" "}· {[(s.data || {}).tipo, (s.data || {}).presentacion, (s.data || {}).sinEtiquetar ? "sin etiqueta" : null].filter(Boolean).join(" · ")} · {s.codigo} · hay {Number(s.actual) || 0}
                                  </span>
                                </button>
                              ))}
                              {!readOnly && (
                                <button type="button" onClick={() => marcarSinStock(item.id, true)}
                                  title="Flete, redondeo, un servicio: algo que no es mercadería"
                                  style={{ padding: "6px 10px", fontSize: 11.5, fontWeight: 600, border: "1.5px solid var(--line-2)", background: "white", color: "var(--ink-3)", borderRadius: 6, cursor: "pointer" }}>
                                  No sale del depósito
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                      {(item.stockComponentes || []).map((c, idx) => (
                        <div key={c.categoria + "::" + c.codigo} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5, color: "var(--primary)", fontWeight: 600, marginBottom: 3 }}>
                          <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            📦 {c.nombre || c.codigo} <span style={{ color: "var(--ink-3)", fontWeight: 400 }}>({c.codigo})</span>
                          </span>
                          <span style={{ color: "var(--ink-3)", fontWeight: 400, flexShrink: 0 }}>×</span>
                          <input
                            type="number" min="0" step="any" value={c.cantidad}
                            onChange={(e) => setCantidadComponente(item.id, idx, e.target.value)}
                            title="Cantidad que consume por cada unidad vendida de esta línea"
                            style={{ width: 56, fontSize: 11.5, padding: "2px 4px", flexShrink: 0 }}
                          />
                          <span style={{ color: "var(--ink-3)", fontWeight: 400, flexShrink: 0, whiteSpace: "nowrap" }}>por unidad</span>
                          <button type="button" onClick={() => quitarComponente(item.id, idx)} title="Quitar"
                            style={{ background: "none", border: "none", cursor: "pointer", color: "var(--ink-3)", fontSize: 13, lineHeight: 1, flexShrink: 0 }}>×</button>
                        </div>
                      ))}
                      <StockItemSearchSelect stockItems={stockItems} onSelect={(it) => addComponente(item.id, it)} />
                      {(stockItemsError || sinAccesoStock) && (
                        <p style={{ margin: "6px 0 0", fontSize: 11, color: "#b91c1c" }}>
                          {stockItemsError
                            ? <>No se pudo cargar el inventario del stock ({stockItemsError}). </>
                            : <>Tu usuario no tiene acceso al inventario del stock. </>}
                          Avisale a Franco.
                        </p>
                      )}
                    </div>
                  )}
                </div>
                <input type="number" value={item.cant} min="1"
                  onChange={(e) => updateItem(item.id, "cant", e.target.value)}
                  style={{ width: 64, textAlign: "center" }}
                />
                <input type="number" value={item.unitario}
                  onChange={(e) => updateItem(item.id, "unitario", e.target.value)}
                  style={{ width: 120, textAlign: "right" }}
                />
                <span style={{ width: 120, textAlign: "right", fontFamily: "var(--mono)", fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "flex-end", flexShrink: 0 }}>
                  {fmtPrice(Number(item.cant) * Number(item.unitario))}
                </span>
                <button onClick={() => removeItem(item.id)} style={{ width: 30, background: "none", border: "none", cursor: "pointer", color: "var(--ink-3)", fontSize: 20, lineHeight: 1, flexShrink: 0 }}>×</button>
              </div>
            ))}
            <button className="btn-ghost" onClick={addItem} style={{ marginTop: 8, fontSize: 12 }}>+ Agregar ítem</button>
          </div>

          {/* Tipo de entrega + envío */}
          <div className="field-row" style={{ gap: 10, marginTop: 16, marginBottom: 16, alignItems: "flex-end" }}>
            <div className="field" style={{ maxWidth: 200 }}>
              <label>Tipo de entrega</label>
              <select value={entregaTipo} onChange={(e) => setEntregaTipo(e.target.value)}>
                <option value="sucursal">Sucursal Andreani</option>
                <option value="domicilio">A domicilio</option>
                <option value="local">Retiro en local</option>
                <option value="dietetica">Dietética</option>
              </select>
            </div>
            {!isFreeDelivery(entregaTipo) && (
              <div className="field" style={{ maxWidth: 200 }}>
                <label>Costo de envío ($)</label>
                <input type="number" value={shippingCost} min="0" step="100" onChange={(e) => setShippingCost(e.target.value)}/>
              </div>
            )}
            {entregaTipo === "local" && (
              <div className="field" style={{ maxWidth: 320 }}>
                <label>Punto de retiro</label>
                <select
                  defaultValue=""
                  onChange={(e) => { const p = PUNTOS_RETIRO.find((x) => x.id === e.target.value); if (p) setDomicilioEntrega(p.texto); }}
                >
                  <option value="" disabled>Elegí un punto de retiro…</option>
                  {PUNTOS_RETIRO.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                </select>
              </div>
            )}
          </div>

          {/* Datos de despacho y domicilio */}
          <div className="field-row" style={{ gap: 10, marginBottom: 16 }}>
            <div className="field">
              <label>Datos de despacho</label>
              <textarea rows="3" value={datosDespacho} onChange={(e) => setDatosDespacho(e.target.value)} placeholder="Transportista, número de seguimiento, fecha estimada, observaciones…" style={{ resize: "vertical" }}/>
            </div>
            <div className="field">
              <label>Domicilio de entrega</label>
              <textarea rows="3" value={domicilioEntrega} onChange={(e) => setDomicilioEntrega(e.target.value)} placeholder="Calle, número, piso, depto, localidad, CP…" style={{ resize: "vertical" }}/>
            </div>
          </div>

          {/* Crédito a favor del cliente */}
          {(creditPool > 0 || creditUsed > 0) && (
            <div className="field-row" style={{ gap: 10, marginBottom: 16, alignItems: "flex-end", background: "#eaf3fb", padding: "10px 12px", borderRadius: 8 }}>
              <div className="field" style={{ maxWidth: 240 }}>
                <label>Crédito a favor del cliente</label>
                <div style={{ fontSize: 14, fontWeight: 700, color: "#1c6cae", padding: "8px 0" }}>{fmtPrice(creditPool)} disponible</div>
              </div>
              <div className="field" style={{ maxWidth: 180 }}>
                <label>Aplicar al remito ($)</label>
                <input type="number" min="0" step="100" value={creditAplicado} onChange={(e) => setCreditAplicado(e.target.value)}/>
              </div>
              <div className="field" style={{ maxWidth: 140 }}>
                <label>&nbsp;</label>
                <button type="button" onClick={() => setCreditAplicado(creditMax)}
                  style={{ padding: "10px 14px", fontSize: 12, fontWeight: 700, border: "1.5px solid #1c6cae", background: "white", color: "#1c6cae", borderRadius: 6, cursor: "pointer", whiteSpace: "nowrap", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                  Usar todo
                </button>
              </div>
              <div className="field" style={{ maxWidth: 140 }}>
                <label>&nbsp;</label>
                <button type="button" onClick={() => setCreditAplicado(0)}
                  style={{ padding: "10px 14px", fontSize: 12, fontWeight: 700, border: "1.5px solid var(--line-2)", background: "white", color: "var(--ink-3)", borderRadius: 6, cursor: "pointer", whiteSpace: "nowrap", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                  Sin crédito
                </button>
              </div>
            </div>
          )}

          {/* Preview de totales */}
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16, gap: 20, alignItems: "flex-end" }}>
            {(discAmt > 0 || shippingAmt > 0 || isFreeDelivery(entregaTipo) || creditUsed > 0) && (
              <div style={{ textAlign: "right", fontSize: 13, color: "var(--ink-2)" }}>
                <div>Subtotal: {fmtPrice(subtotal)}</div>
                {Number(tierDiscAmt) > 0 && (
                  <div style={{ color: "#c0392b" }}>
                    Descuento {tierName || ""}{tierPct ? ` (${tierPct}%)` : ""}: − {fmtPrice(Number(tierDiscAmt))}
                  </div>
                )}
                {Number(couponDiscAmt) > 0 && (
                  <div style={{ color: "#c0392b" }}>
                    Cupón {couponCode}: − {fmtPrice(Number(couponDiscAmt))}
                  </div>
                )}
                {whatsappDescAmt > 0 && (
                  <div style={{ color: "#c0392b" }}>
                    Pedido por WhatsApp ({whatsappPct.toLocaleString("es-AR")}%): − {fmtPrice(whatsappDescAmt)}
                  </div>
                )}
                {manualDiscAmt > 0 && (
                  <div style={{ color: "#c0392b" }}>
                    Descuento {appliedMode === "pct" ? `(${appliedPct}%)` : "(monto fijo)"}: − {fmtPrice(manualDiscAmt)}
                  </div>
                )}
                {shippingAmt > 0 && (
                  <div style={{ color: "#1c6cae" }}>
                    {entregaTipo === "domicilio" ? "Envío a domicilio" : "Envío a sucursal"}: + {fmtPrice(shippingAmt)}
                  </div>
                )}
                {isFreeDelivery(entregaTipo) && (
                  <div style={{ color: "#2a9d5c" }}>
                    {entregaTipo === "dietetica" ? "Envío a dietética" : "Retiro en local"}: gratis
                  </div>
                )}
                {creditUsed > 0 && (
                  <div style={{ color: "#1c6cae" }}>
                    Nota de crédito a favor: − {fmtPrice(creditUsed)}
                  </div>
                )}
              </div>
            )}
            <div style={{ textAlign: "right" }}>
              <div style={{ fontSize: 11, color: "var(--ink-3)", textTransform: "uppercase", letterSpacing: "0.08em" }}>Total</div>
              <div style={{ fontSize: 24, fontWeight: 700, fontFamily: "var(--mono)" }}>{fmtPrice(total)}</div>
            </div>
          </div>
          </fieldset>
        </div>

        {!readOnly && lineasSinDescontar.length > 0 && (
          <div style={{ padding: "10px 24px", background: frenoStock ? "#ffe8cc" : "#fff4e6", borderTop: "1px solid #f2d0a8", color: "#8a5a2b", fontSize: 12, fontWeight: 600, flexShrink: 0 }}>
            ⚠️ {lineasSinDescontar.length === 1 ? "1 línea no va a descontar" : `${lineasSinDescontar.length} líneas no van a descontar`} stock al confirmar:{" "}
            <span style={{ fontWeight: 400 }}>{lineasSinDescontar.map((i) => i.desc.trim()).join(" · ")}</span>.
            {" "}Si salieron del depósito, elegilas del catálogo o cargá qué salió; si no son mercadería, marcalas “No sale del depósito”.
            {frenoStock && (
              <div style={{ marginTop: 8, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 13 }}>¿Guardás igual? El stock de esas líneas va a quedar sin descontar.</span>
                <button type="button" className="btn-ghost" onClick={() => setFrenoStock(null)}>Volver a revisar</button>
                <button type="button" className="btn-primary"
                  onClick={conFreno(frenoStock, frenoStock === "imprimir" ? handlePrint : frenoStock === "excel" ? handleExcel : handleSave)}>
                  Sí, {frenoStock === "imprimir" ? "imprimir" : frenoStock === "excel" ? "descargar" : "guardar"} igual
                </button>
              </div>
            )}
          </div>
        )}
        <div className="modal-foot">
          <button className="btn-ghost" onClick={onClose}>Cerrar</button>
          {!readOnly && <button className="btn-ghost" onClick={conFreno("guardar", handleSave)} style={{ minWidth: 90 }}>{saved ? "✓ Guardado" : "Guardar"}</button>}
          <button className="btn-ghost" onClick={conFreno("excel", handleExcel)}>Descargar Excel</button>
          <button className="btn-primary" onClick={conFreno("imprimir", handlePrint)}>Imprimir / PDF</button>
        </div>
      </div>
    </div>
  );
}

// =====================================================================
// AVISOS POR MAIL AL CLIENTE
// =====================================================================
// Los estados que le mandan mail al cliente. "nuevo" queda afuera a propósito:
// el pedido entra por WhatsApp, así que en ese momento la clienta ya está
// hablando con nosotros y un mail sería ruido. La lista tiene que coincidir con
// ESTADOS_CON_AVISO de supabase/functions/send-order-email/index.ts.
const ESTADOS_CON_AVISO = ["confirmado", "preparacion", "enviado", "entregado"];

const AVISO_COLOR = {
  enviado: { fg: "#2a7a47", bg: "#e9f7ee", label: "avisado" },
  error:   { fg: "#c0392b", bg: "#fdecea", label: "falló" },
  omitido: { fg: "#8a7a3a", bg: "#fdf6e3", label: "sin mail" },
};

const fechaAviso = (iso) =>
  iso ? new Date(iso).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";

// Marca en la fila del pedido si al cliente ya se le avisó del estado actual.
// Va en la fila y no escondida en un panel: mirando la lista tenés que poder
// contestar "¿le avisamos a esta clienta?" sin abrir nada.
function AvisoTag({ store, order }) {
  if (!ESTADOS_CON_AVISO.includes(order.status)) return null;
  const reg = store.emailDe(order.id, order.status);
  if (!reg) {
    return <span title="Todavía no se le avisó de este estado" style={{ fontSize: 10, color: "var(--ink-3)" }}>sin avisar</span>;
  }
  const c = AVISO_COLOR[reg.result] || AVISO_COLOR.omitido;
  return (
    <span
      title={`${reg.result === "enviado" ? "Avisado" : reg.error || reg.result} · ${reg.to_email || "sin mail"} · ${fechaAviso(reg.sent_at)}`}
      style={{ display: "inline-block", padding: "1px 6px", borderRadius: 4, background: c.bg, color: c.fg, fontSize: 9, fontWeight: 700, letterSpacing: "0.04em", textTransform: "uppercase" }}
    >
      {c.label}
    </span>
  );
}

// Pide el número de seguimiento antes de pasar un pedido a "enviado".
// Es opcional: hay envíos que no tienen número y el mail igual tiene que salir.
function SeguimientoModal({ store, order, onClose }) {
  const [tracking, setTracking] = useStateA("");
  const [enviando, setEnviando] = useStateA(false);

  if (!order) return null;

  const confirmar = () => {
    setEnviando(true);
    store.updateOrderStatus(order.id, "enviado", { tracking: tracking.trim() });
    onClose();
  };

  const destino = (order.email || "").trim();

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
        <div className="modal-head">
          <h3>Marcar como enviado</h3>
          <button className="icon-btn" onClick={onClose}>×</button>
        </div>
        <div className="modal-body">
          <p style={{ margin: "0 0 16px", fontSize: 13, color: "var(--ink-2)", lineHeight: 1.55 }}>
            {destino
              ? <>Le vamos a avisar a <strong>{order.name || "el cliente"}</strong> a <strong>{destino}</strong>.</>
              : <>Este pedido no tiene email cargado, así que no se le va a poder avisar. El estado igual se guarda.</>}
          </p>
          <div className="field">
            <label>Número de seguimiento <span style={{ color: "var(--ink-3)", fontWeight: 400 }}>(opcional)</span></label>
            <input
              type="text"
              value={tracking}
              onChange={(e) => setTracking(e.target.value)}
              placeholder="Ej. 360000123456789"
              autoFocus
              onKeyDown={(e) => { if (e.key === "Enter") confirmar(); }}
            />
          </div>
          <p style={{ margin: "10px 0 0", fontSize: 12, color: "var(--ink-3)", lineHeight: 1.5 }}>
            Si lo cargás, sale dentro del mail. Si no, el mail se manda igual sin esa línea.
          </p>
        </div>
        <div className="modal-foot">
          <button className="btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="btn-primary" onClick={confirmar} disabled={enviando}>
            {enviando ? "Enviando…" : "Marcar como enviado y avisar"}
          </button>
        </div>
      </div>
    </div>
  );
}

// Historial de avisos de un pedido, con la opción de reenviar cualquiera.
// El reenvío es el escape para el caso real: el mail rebotó, la clienta lo
// borró sin querer, o se corrigió el email después de que el aviso falló.
function AvisosModal({ store, order, onClose }) {
  const [ocupado, setOcupado] = useStateA("");
  const [resultado, setResultado] = useStateA(null);

  if (!order) return null;

  const destino = (order.email || "").trim();

  const reenviar = async (status) => {
    if (!confirm(`¿Reenviar el aviso de "${estadoLabel(status)}" a ${destino}?`)) return;
    setOcupado(status);
    setResultado(null);
    const out = await store.sendOrderEmail(order.id, status, { force: true });
    setOcupado("");
    setResultado(out.ok
      ? { ok: true, msg: out.skipped ? `No se envió (${out.skipped}).` : `Enviado a ${out.to}.` }
      : { ok: false, msg: out.error });
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
        <div className="modal-head">
          <h3>Avisos al cliente</h3>
          <button className="icon-btn" onClick={onClose}>×</button>
        </div>
        <div className="modal-body">
          <p style={{ margin: "0 0 18px", fontSize: 13, color: "var(--ink-2)" }}>
            {order.name || "Cliente"} · {destino
              ? <strong>{destino}</strong>
              : <span style={{ color: "#c0392b" }}>sin email cargado</span>}
          </p>

          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <tbody>
              {ESTADOS_CON_AVISO.map((s) => {
                const reg = store.emailDe(order.id, s);
                const c = reg ? (AVISO_COLOR[reg.result] || AVISO_COLOR.omitido) : null;
                return (
                  <tr key={s} style={{ borderBottom: "1px solid var(--line)" }}>
                    <td style={{ padding: "10px 0", fontSize: 13, textTransform: "capitalize" }}>{estadoLabel(s)}</td>
                    <td style={{ padding: "10px 0", fontSize: 12, color: "var(--ink-3)" }}>
                      {reg
                        ? <><span style={{ color: c.fg, fontWeight: 700 }}>{c.label}</span> · {fechaAviso(reg.sent_at)}{reg.error ? ` · ${reg.error}` : ""}</>
                        : "—"}
                    </td>
                    <td style={{ padding: "10px 0", textAlign: "right" }}>
                      <button
                        className="btn-ghost"
                        style={{ fontSize: 11, padding: "4px 10px" }}
                        disabled={!destino || ocupado === s}
                        onClick={() => reenviar(s)}
                        title={destino ? "Mandar este aviso ahora" : "El pedido no tiene email cargado"}
                      >
                        {ocupado === s ? "Enviando…" : reg ? "Reenviar" : "Enviar"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {resultado && (
            <p style={{ marginTop: 14, fontSize: 12, fontWeight: 600, color: resultado.ok ? "#2a7a47" : "#c0392b" }}>
              {resultado.msg}
            </p>
          )}
        </div>
        <div className="modal-foot">
          <button className="btn-ghost" onClick={onClose}>Cerrar</button>
        </div>
      </div>
    </div>
  );
}

// =====================================================================
// ORDERS
// =====================================================================
// Datos de envío de un cliente elegido en el remito manual. La calle y el número
// solo se copian si el domicilio de entrega sigue siendo el del cliente: si se
// escribió otro a mano, las partes ya no le corresponden.
function datosEnvioDeCliente(c, domicilioEntrega) {
  if (!c) return {};
  const out = { provincia: c.provincia || "", telefono: c.telefono || "" };
  if (domicilioEntrega && domicilioEntrega === c.dom) Object.assign(out, { calle: c.calle || "", numero: c.numero || "", pisoDepto: c.pisoDepto || "" });
  return out;
}

// Cómo va el cobro de un pedido que la clienta eligió pagar con Mercado Pago.
// Lo escribe mp-webhook en order.mp; el cobro en sí queda en order.payments.
const MP_ESTADOS = {
  approved:     { label: "MP: pagado",            bg: "#e9f7ee", fg: "#2a7a47" },
  pending:      { label: "MP: pago en proceso",   bg: "#fff4e0", fg: "#9a5a12" },
  in_process:   { label: "MP: pago en proceso",   bg: "#fff4e0", fg: "#9a5a12" },
  rejected:     { label: "MP: pago rechazado",    bg: "#fdecea", fg: "#B33A2C" },
  cancelled:    { label: "MP: pago cancelado",    bg: "#fdecea", fg: "#B33A2C" },
  refunded:     { label: "MP: pago devuelto",     bg: "#fdecea", fg: "#B33A2C" },
  charged_back: { label: "MP: contracargo",       bg: "#fdecea", fg: "#B33A2C" },
  pendiente:    { label: "MP: sin pagar todavía", bg: "var(--bg-2)", fg: "var(--ink-3)" },
};
function EstadoMercadoPago({ order }) {
  if (order.pagoMetodo === "transferencia") {
    if ((order.payments || []).length || order.status === "anulado") return null;
    return (
      <div title="La clienta eligió transferencia: el cobro se registra a mano cuando manda el comprobante"
        style={{ display: "inline-block", marginTop: 4, padding: "1px 7px", borderRadius: 4, background: "#fff4e0", color: "#9a5a12", fontSize: 10.5, fontWeight: 700 }}>
        Transferencia: esperando comprobante
      </div>
    );
  }
  if (!cobraPorMP(order.pagoMetodo)) return null;
  const mp = order.mp || {};
  let e = MP_ESTADOS[mp.estado] || MP_ESTADOS.pendiente;
  let title = `${medioLabel(order.pagoMetodo)} · ` + (mp.paymentId ? `Pago ${mp.paymentId}${mp.detalle ? " · " + mp.detalle : ""}` : "La clienta todavía no completó el pago");
  // Efectivo: el cupón de Rapipago/Pago Fácil queda pendiente hasta que lo paga.
  if (order.pagoMetodo === "efectivo" && (mp.estado === "pending" || mp.estado === "in_process")) {
    e = { label: "MP: cupón de efectivo sin pagar", bg: "#fff4e0", fg: "#9a5a12" };
  }
  if (mp.estado === "approved" && mp.montoOk === false) {
    e = { label: "MP: monto distinto, revisar", bg: "#fdecea", fg: "#B33A2C" };
    title = `Mercado Pago cobró ${fmtPrice(mp.monto || 0)} y el pedido es de ${fmtPrice(order.total || 0)}. No se confirmó solo.`;
  }
  return (
    <div title={title} style={{ display: "inline-block", marginTop: 4, padding: "1px 7px", borderRadius: 4, background: e.bg, color: e.fg, fontSize: 10.5, fontWeight: 700 }}>
      {e.label}
    </div>
  );
}

// Sucursal Andreani que eligió la clienta, en el formato del remito.
function entregaSucursalTexto(order) {
  const s = order && order.entregaTipo === "sucursal" && order.sucursalAndreani;
  if (!s) return "";
  return `Sucursal Andreani ${s.nombre} (N° ${s.numero}) — ${[s.calle, s.localidad, s.provincia].filter(Boolean).join(", ")}${s.cp ? ` (CP ${s.cp})` : ""}`;
}

// La sucursal se puede elegir o cambiar mientras el pedido no salió.
const puedeElegirSucursal = (o) => ["nuevo", "confirmado", "preparacion"].includes(o.status || "nuevo");

// Elegir o cambiar la sucursal Andreani de un pedido desde el panel: para los
// pedidos que entraron cuando Andreani no respondía, o cuando la clienta pide
// otra por WhatsApp. Usa el mismo selector que el checkout.
function SucursalModal({ store, order, onClose }) {
  const [cp, setCp] = useStateA(order?.postalCode || "");
  const [sucursal, setSucursal] = useStateA(order?.sucursalAndreani || null);
  if (!order) return null;
  const guardar = () => {
    store.patchOrder(order.id, { sucursalAndreani: window.AndreaniSucursales.paraPedido(sucursal) });
    onClose();
  };
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
        <div className="modal-head">
          <h3>Sucursal Andreani — {order.name || order.id}</h3>
          <button className="icon-btn" onClick={onClose}><Icon.close width="18" height="18"/></button>
        </div>
        <div className="modal-body">
          <div className="field" style={{ maxWidth: 200 }}>
            <label>Código postal</label>
            <input type="text" value={cp} onChange={(e) => setCp(e.target.value)} placeholder="Ej. 5500"/>
          </div>
          <div className="field">
            <label>Sucursal donde retira</label>
            <SelectorSucursal cp={cp} value={sucursal} onChange={setSucursal}/>
          </div>
          {order.remito && (
            <p style={{ fontSize: 12, color: "var(--ink-3)", margin: 0, lineHeight: 1.5 }}>
              Este pedido ya tiene remito: si cambiás la sucursal, corregí también el domicilio de entrega del remito.
            </p>
          )}
        </div>
        <div className="modal-foot">
          <button className="btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="btn-primary" onClick={guardar} disabled={!sucursal}>Guardar sucursal</button>
        </div>
      </div>
    </div>
  );
}

// Envío en Andreani desde la fila del pedido (solo superadmin): crea el envío con
// la cuenta PyME (función andreani) y después baja la etiqueta. Sale por Andreani
// la entrega en sucursal y el domicilio fuera de Gran Mendoza (zona "otra"); en
// Gran Mendoza el reparto a domicilio es propio.
const ANDREANI_PORTAL_ENVIOS = "https://pymes.andreani.com/ver-envios";
const saleConAndreani = (o) => o.entregaTipo === "sucursal" || (o.entregaTipo === "domicilio" && (!o.zonaId || o.zonaId === "otra"));
// Llama a la función andreani con el pedido como se ve (en el servidor de pruebas
// los pedidos nuevos no están en la base) y, si contestó con un error, muestra el suyo.
async function llamarAndreani(accion, order, datos) {
  const { data, error } = await window.sb.functions.invoke("andreani", { body: { accion, orderId: order.id, pedido: order, datos } });
  if (error) {
    let cuerpo = null;
    try { cuerpo = await error.context?.json(); } catch {}
    return { ok: false, error: cuerpo?.error || (error?.context?.status === 403 ? "Solo un superadmin." : "La función de Andreani no respondió.") };
  }
  return data || { ok: false, error: "Sin respuesta." };
}

function EnvioAndreani({ order, store }) {
  const [abierto, setAbierto] = useStateA(false);
  const [estado, setEstado] = useStateA(""); // "" | "etiqueta" | mensaje de error
  if (store.me?.rol !== "superadmin" || !saleConAndreani(order) || order.status === "anulado") return null;
  const a = order.andreani;
  const etiqueta = async () => {
    setEstado("etiqueta");
    const r = await llamarAndreani("etiqueta", order);
    if (!r.ok) { setEstado(r.error || "No se pudo bajar la etiqueta."); console.warn("Andreani:", r); return; }
    if (r.tracking && r.tracking !== a.tracking) store.setOrderLocal(order.id, { andreani: { ...a, tracking: r.tracking } });
    const bytes = Uint8Array.from(atob(r.pdf), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    const link = document.createElement("a");
    link.href = url; link.download = `etiqueta-andreani-${order.id}.pdf`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    setEstado("");
  };
  const boton = { marginLeft: 6, padding: 0, background: "none", border: 0, cursor: "pointer", color: "var(--primary)", fontSize: 11, fontWeight: 600, textDecoration: "underline" };
  const creado = !!a?.pedidoId;
  return (
    <div style={{ fontSize: 11, color: "var(--ink-2)", marginTop: 3 }}>
      {creado && a.tracking && <>Andreani seguimiento <span className="mono">{a.tracking}</span></>}
      {creado && !a.tracking && (
        // Cuenta PyME: el envío se paga en el portal; recién ahí hay seguimiento y etiqueta.
        <span style={{ display: "inline-block", padding: "1px 7px", borderRadius: 4, background: "#fdf1e3", color: "#9a5a12", fontWeight: 600 }}>
          Envío creado — falta pagarlo en{" "}
          <a href={ANDREANI_PORTAL_ENVIOS} target="_blank" rel="noopener noreferrer" style={{ color: "inherit" }}>Andreani</a>
        </span>
      )}
      {creado && <button type="button" style={boton} onClick={etiqueta} disabled={estado === "etiqueta"}>{estado === "etiqueta" ? "Bajando…" : "Etiqueta"}</button>}
      {!creado && a?.error && <div style={{ color: "#B33A2C", marginBottom: 2 }}>No se pudo crear solo: {a.error}</div>}
      {!creado && <button type="button" style={{ ...boton, marginLeft: 0 }} onClick={() => setAbierto(true)}>Crear envío en Andreani</button>}
      {estado && estado !== "etiqueta" && <div style={{ color: "#B33A2C", marginTop: 2 }}>{estado}</div>}
      {abierto && <EnvioAndreaniModal order={order} store={store} onClose={() => setAbierto(false)}/>}
    </div>
  );
}

// Datos que pide Andreani, precargados del pedido: se completan acá y el envío se
// crea en el momento. Lo cargado queda guardado en el pedido junto con el envío.
function EnvioAndreaniModal({ order, store, onClose }) {
  const esSucursal = order.entregaTipo === "sucursal";
  const [d, setD] = useStateA(() => ({
    name: order.name || "", telefono: order.telefono || "", dni: order.dni || "", email: order.email || "",
    calle: order.calle || "", numero: order.numero || "", pisoDepto: order.pisoDepto || "",
    city: order.city || "", provincia: order.provincia || "Mendoza", postalCode: order.postalCode || "",
  }));
  const [sucursal, setSucursal] = useStateA(order.sucursalAndreani || null);
  const [estado, setEstado] = useStateA(""); // "" | "creando" | mensaje de error
  const set = (k) => (e) => { const v = e.target.value; setD((x) => ({ ...x, [k]: v })); setEstado(""); };

  const faltan = [];
  if (d.name.trim().split(/\s+/).length < 2) faltan.push("nombre y apellido");
  if (!telefonoValido(d.telefono)) faltan.push("teléfono");
  if (!cpValido(d.postalCode)) faltan.push("código postal");
  if (esSucursal && !sucursal) faltan.push("sucursal");
  if (!esSucursal && (!d.calle.trim() || !d.numero.trim() || !d.city.trim())) faltan.push("calle, número y localidad");
  // A domicilio en Gran Mendoza reparten ellos: se avisa antes de mandarlo por Andreani.
  const granMendoza = !esSucursal && (zonasPorCP(d.postalCode, envioDe(store.config).zonas) || []).length > 0;

  const crear = async () => {
    setEstado("creando");
    const datos = { ...d, name: d.name.trim(), sucursalAndreani: esSucursal ? window.AndreaniSucursales.paraPedido(sucursal) : (order.sucursalAndreani || null) };
    const r = await llamarAndreani("crear-envio", order, datos);
    if (!r.ok) { setEstado(r.error || "No se pudo crear."); console.warn("Andreani:", r); return; }
    store.setOrderLocal(order.id, { ...datos, andreani: r.andreani });
    onClose();
  };

  const campo = (k, label, props = {}) => (
    <div className="field"><label>{label}</label><input type="text" value={d[k]} onChange={set(k)} {...props}/></div>
  );
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 600 }}>
        <div className="modal-head">
          <h3>Envío en Andreani — {order.name || order.id}</h3>
          <button className="icon-btn" onClick={onClose}><Icon.close width="18" height="18"/></button>
        </div>
        <div className="modal-body">
          <p style={{ fontSize: 13, color: "var(--ink-3)", margin: "0 0 14px", lineHeight: 1.5 }}>
            {esSucursal ? "Retiro en sucursal Andreani." : "Envío a domicilio."} Revisá los datos: el envío se crea de verdad en
            la cuenta de Andreani y lo que cargues queda guardado en el pedido.
          </p>
          <div className="field-row">
            {campo("name", "Nombre y apellido *")}
            {campo("telefono", "Teléfono *", { type: "tel", placeholder: "Ej. 261 555-0000" })}
          </div>
          <div className="field-row">
            {campo("dni", "DNI", { inputMode: "numeric" })}
            {campo("email", "Mail", { type: "email" })}
          </div>
          {esSucursal ? (
            <>
              <div style={{ maxWidth: 200 }}>{campo("postalCode", "Código postal *", { inputMode: "numeric", placeholder: "Ej. 5500" })}</div>
              <div className="field">
                <label>Sucursal donde retira *</label>
                <SelectorSucursal cp={d.postalCode} value={sucursal} onChange={setSucursal}/>
              </div>
            </>
          ) : (
            <>
              <div className="field-row-3 wa-dir">
                {campo("calle", "Calle *")}
                {campo("numero", "Número *", { inputMode: "numeric" })}
                {campo("pisoDepto", "Piso / depto", { placeholder: "Opcional" })}
              </div>
              <div className="field-row-3">
                {campo("city", "Localidad *")}
                <div className="field"><label>Provincia</label>
                  <select value={d.provincia} onChange={set("provincia")}>
                    {d.provincia && !PROVINCIAS_AR.includes(d.provincia) && <option value={d.provincia}>{d.provincia}</option>}
                    {PROVINCIAS_AR.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                {campo("postalCode", "Código postal *", { inputMode: "numeric" })}
              </div>
              {granMendoza && (
                <p style={{ fontSize: 12, color: "#9a5a12", background: "#fdf1e3", padding: "6px 10px", borderRadius: 6, margin: 0 }}>
                  Ese código postal es de Gran Mendoza, donde el reparto a domicilio lo hacen ustedes. Crealo en Andreani solo si de verdad sale por Andreani.
                </p>
              )}
            </>
          )}
        </div>
        <div className="modal-foot" style={{ alignItems: "center" }}>
          {estado && estado !== "creando" && <span style={{ fontSize: 12.5, color: "#B33A2C", marginRight: "auto" }}>{estado}</span>}
          {!estado && faltan.length > 0 && <span style={{ fontSize: 12.5, color: "var(--ink-3)", marginRight: "auto" }}>Falta: {faltan.join(", ")}</span>}
          <button className="btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="btn-primary" onClick={crear} disabled={faltan.length > 0 || estado === "creando"}>
            {estado === "creando" ? "Creando…" : "Crear envío en Andreani"}
          </button>
        </div>
      </div>
    </div>
  );
}

// Aviso en la fila de un pedido que sale por Andreani y todavía no tiene todo lo
// que Andreani pide para generar la etiqueta. Solo mientras no se despachó.
function FaltaParaEnvio({ order, products }) {
  if (!["nuevo", "confirmado", "preparacion"].includes(order.status || "nuevo")) return null;
  const faltan = faltantesEnvio(order, products);
  if (!faltan.length) return null;
  return (
    <div title={"Para despachar con Andreani falta: " + faltan.join(", ")}
      style={{ display: "inline-block", marginTop: 4, padding: "1px 7px", borderRadius: 4, background: "#fdf1e3", color: "#9a5a12", fontSize: 10.5, fontWeight: 600 }}>
      Falta para el envío: {faltan.join(", ")}
    </div>
  );
}

function AdminOrders({ store }) {
  const [filter, setFilter] = useStateA("todos");
  // Filtro de tiempo: el mismo del resto del panel. Acá arranca en "todo"
  // porque la lista de pedidos se usa para trabajar el día a día.
  const { periodo, setPeriodo, bounds: periodoBounds, activo: periodoActivo, limpiar: limpiarPeriodo } = usePeriodo("todo");
  const [tipoCliente, setTipoCliente] = useStateA("todos"); // todos | minorista | mayorista | distribuidor
  const [search, setSearch] = useStateA(""); // búsqueda por nombre, dni, etc.
  const [remitoOrderId, setRemitoOrderId] = useStateA(null); // id de pedido con remito abierto
  const [remitoManual, setRemitoManual] = useStateA(false);  // remito manual sin pedido
  const [selectedIds, setSelectedIds] = useStateA(() => new Set()); // ids de pedidos seleccionados
  // Pedido esperando que se cargue el seguimiento antes de pasar a "enviado",
  // y pedido con el panel de avisos por mail abierto.
  const [envioPendiente, setEnvioPendiente] = useStateA(null); // { id, status }
  const [avisosOrderId, setAvisosOrderId] = useStateA(null);
  const [sucursalOrderId, setSucursalOrderId] = useStateA(null);

  // Qué puede hacer este usuario con los pedidos (ver permissions.js).
  const canEstado    = store.can("pedidos.estado");
  // Volver el estado hacia atrás está reservado: cualquiera puede hacer avanzar
  // un pedido, pero deshacer un "confirmado" o un "entregado" reabre el remito
  // a edición y toca el stock, así que solo lo hace quien tiene acceso total.
  const canRetroceder = store.can("pedidos.retroceder");
  const canEditar    = store.can("pedidos.editar");
  const canAnular    = store.can("pedidos.anular");
  const canDesanular = store.can("pedidos.desanular"); // quitar el "anulado": solo acceso total
  const canDelete    = store.can("pedidos.eliminar");
  const canManual    = store.can("remitos.crear");

  // Los meses con pedidos, para los chips del filtro de período.
  const meses = useMemoA(() => mesesDePedidos(store.orders), [store.orders]);

  // Pedidos sin gestionar (estado "nuevo"): los que requieren atención.
  const nuevosCount = store.orders.filter((o) => (o.status || "nuevo") === "nuevo").length;

  const searchNorm = searchNormalize(search.trim()); // ignora tildes
  const filtered = store.orders.filter((o) => {
    // Filtro por estado
    if (filter !== "todos" && o.status !== filter) return false;
    // Filtro por tipo de cliente
    if (tipoCliente !== "todos" && tipoClienteDe(o) !== tipoCliente) return false;
    // Filtro por período
    if (!enPeriodo(o.ts, periodoBounds)) return false;
    // Búsqueda por texto libre (nombre, dni, email, contacto, ciudad, domicilio, remito, id)
    if (searchNorm) {
      const hay = searchNormalize([o.name, o.dni, o.email, o.contact, o.city, o.domicilio, o.remito?.numero, o.id]
        .filter(Boolean).join(" "));
      if (!hay.includes(searchNorm)) return false;
    }
    return true;
  });

  // Cambiar el estado. Retroceder (pasar a un estado anterior de ESTADOS_PEDIDO)
  // exige el permiso `pedidos.retroceder` y una confirmación: es lo que reabre
  // un remito ya cerrado. Se valida acá además de deshabilitar las opciones en
  // el select, para que no alcance con forzar el valor desde el navegador.
  const updateStatus = (id, status) => {
    const actual = store.orders.find((o) => o.id === id)?.status;
    const desde = ESTADOS_PEDIDO.indexOf(actual);
    const hasta = ESTADOS_PEDIDO.indexOf(status);
    if (desde >= 0 && hasta >= 0 && hasta < desde) {
      if (!canRetroceder) {
        alert(
          `El pedido está en "${estadoLabel(actual)}" y solo se puede avanzar.\n\n` +
          "Volver a un estado anterior lo puede hacer únicamente un usuario con acceso total."
        );
        return;
      }
      if (!confirm(`¿Volver el pedido de "${estadoLabel(actual)}" a "${estadoLabel(status)}"?`)) return;
      // Al retroceder no se re-avisa: el cliente ya recibió ese mail y volver a
      // mandárselo por una corrección interna nuestra es ruido para él.
      store.updateOrderStatus(id, status, { avisar: false });
      return;
    }
    // Pasar a "enviado" con envío a domicilio o a sucursal: primero se pide el
    // seguimiento, porque es EL dato que el cliente está esperando en ese mail.
    // El paso es salteable — hay envíos que no tienen número.
    const pedido = store.orders.find((o) => o.id === id);
    const necesitaSeguimiento = status === "enviado" &&
      pedido && pedido.entregaTipo !== "local" && pedido.entregaTipo !== "dietetica";
    if (necesitaSeguimiento) { setEnvioPendiente({ id, status }); return; }

    store.updateOrderStatus(id, status);
  };
  // Anular = marcar el pedido como anulado (soft): no se borra, no cuenta en facturación.
  // Anular y desanular NO le avisan al cliente: son decisiones internas nuestras.
  // Si hay que avisarle de una anulación, se le habla — no se le manda un automático.
  const anularOrder = (id) => { if (confirm("¿Anular este pedido? No se eliminará, pero dejará de contar en la facturación.")) store.updateOrderStatus(id, "anulado", { avisar: false }); };
  // Quitar la anulación: vuelve a "confirmado" para que el remito se pueda editar
  // de nuevo. Reservado a los usuarios con permiso de desanular.
  const reactivarOrder = (id) => {
    if (!confirm("¿Quitar la anulación de este pedido? Volverá a contar en la facturación y su remito se podrá editar.")) return;
    store.updateOrderStatus(id, "confirmado", { avisar: false });
  };
  // Eliminar definitivamente (solo con permiso explícito).
  const removeOrder = (id) => { if (confirm("¿ELIMINAR este pedido de forma definitiva? Esta acción no se puede deshacer.")) store.deleteOrder(id); };

  const remitoOrder = remitoOrderId ? store.orders.find((o) => o.id === remitoOrderId) : null;

  const toggleSelect = (id) => setSelectedIds((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  // De a 50; "seleccionar todos" marca los de la página que se está viendo.
  const pag = usePaginado(filtered, JSON.stringify([filter, periodo, tipoCliente, search]));
  const allVisibleSelected = pag.visibles.length > 0 && pag.visibles.every((o) => selectedIds.has(o.id));
  const toggleSelectAll = () => setSelectedIds((prev) => {
    if (allVisibleSelected) {
      const next = new Set(prev);
      pag.visibles.forEach((o) => next.delete(o.id));
      return next;
    }
    const next = new Set(prev);
    pag.visibles.forEach((o) => next.add(o.id));
    return next;
  });

  const downloadSelectedRemitos = () => {
    const orders = store.orders.filter((o) => selectedIds.has(o.id));
    if (!orders.length) return;
    // Ordenar por fecha ascendente para que salga en orden cronológico
    orders.sort((a, b) => a.ts - b.ts);
    const remitos = orders.map((o) => buildRemitoFromOrder(o, store.orders));
    const today = new Date();
    const stamp = `${today.getFullYear()}${String(today.getMonth()+1).padStart(2,"0")}${String(today.getDate()).padStart(2,"0")}`;
    downloadRemitosAsExcel(remitos, `remitos_${stamp}.xls`);
  };

  const printSelectedRemitos = () => {
    const orders = store.orders.filter((o) => selectedIds.has(o.id));
    if (!orders.length) return;
    orders.sort((a, b) => a.ts - b.ts);
    printRemitos(orders.map((o) => buildRemitoFromOrder(o, store.orders)));
  };

  return (
    <div>
      <div className="admin-head">
        <div>
          <h1>Pedidos</h1>
          <div className="sub">{store.orders.length} pedidos generados.</div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {selectedIds.size > 0 && (
            <React.Fragment>
              <button className="btn-ghost" onClick={printSelectedRemitos} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                Imprimir {selectedIds.size}
              </button>
              <button className="btn-primary" onClick={downloadSelectedRemitos} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                Excel ({selectedIds.size} {selectedIds.size === 1 ? "remito" : "remitos"})
              </button>
            </React.Fragment>
          )}
          {canManual && (
            <button className="btn-ghost" onClick={() => setRemitoManual(true)} style={{ display: "flex", alignItems: "center", gap: 6 }}>
              Remito manual
            </button>
          )}
        </div>
      </div>

      {nuevosCount > 0 && (
        <div
          onClick={() => setFilter("nuevo")}
          style={{
            display: "flex", alignItems: "center", gap: 12,
            background: "#fff4e6", border: "1.5px solid #ef7911", borderRadius: "var(--radius)",
            padding: "14px 18px", marginBottom: 16, cursor: "pointer",
          }}
        >
          <span style={{
            display: "inline-flex", alignItems: "center", justifyContent: "center",
            width: 28, height: 28, borderRadius: "50%", background: "#ef7911", color: "white",
            fontWeight: 700, fontSize: 14, flexShrink: 0,
          }}>{nuevosCount}</span>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700, color: "#b35500", fontSize: 14 }}>
              {nuevosCount === 1 ? "Tenés 1 pedido sin gestionar" : `Tenés ${nuevosCount} pedidos sin gestionar`}
            </div>
            <div style={{ fontSize: 12, color: "#8a5a2b" }}>
              Hacé clic para verlos. Cambiá su estado a “confirmado” a medida que los proceses.
            </div>
          </div>
          <span style={{ fontSize: 12, fontWeight: 700, color: "#ef7911", textTransform: "uppercase" }}>Ver →</span>
        </div>
      )}

      <div className="panel">
        <div className="panel-head" style={{ gap: 10 }}>
          <BarraFiltros
            search={search}
            setSearch={setSearch}
            placeholder="Buscar por nombre, DNI, email, teléfono, ciudad o N° de remito…"
            activos={[
              ...(filter !== "todos" ? [estadoLabel(filter)] : []),
              ...(periodoActivo ? [labelDePeriodo(periodo)] : []),
              ...(tipoCliente !== "todos" ? [TIPO_CLIENTE_LABEL[tipoCliente]] : []),
            ]}
            onLimpiar={() => { setFilter("todos"); limpiarPeriodo(); setTipoCliente("todos"); }}
          >
            <GrupoFiltro titulo="Estado del pedido">
              {["todos", ...ESTADOS_PEDIDO].map((s) => (
                <button key={s} className={"chip" + (filter === s ? " is-active" : "")} onClick={() => setFilter(s)}>
                  {estadoLabel(s)}{s === "nuevo" && nuevosCount > 0 ? ` (${nuevosCount})` : ""}
                </button>
              ))}
            </GrupoFiltro>

            <FiltroPeriodo periodo={periodo} onChange={setPeriodo} meses={meses} defecto="todo" />

            <GrupoFiltro titulo="Tipo de cliente">
              {["todos", "minorista", "mayorista", "distribuidor"].map((t) => (
                <button key={t} className={"chip" + (tipoCliente === t ? " is-active" : "")} onClick={() => setTipoCliente(t)}>
                  {t === "todos" ? "Todos" : TIPO_CLIENTE_LABEL[t]}
                </button>
              ))}
            </GrupoFiltro>
          </BarraFiltros>
          <div style={{ fontSize: 11, color: "var(--ink-3)", fontFamily: "var(--mono)" }}>
            {filtered.length} de {store.orders.length}
          </div>
        </div>
        {filtered.length === 0 ? (
          <div style={{ padding: 80, textAlign: "center", color: "var(--ink-3)" }}>
            <h4 className="display" style={{ fontSize: 28, color: "var(--ink)", margin: "0 0 8px" }}>Sin pedidos todavía</h4>
            <p>Los pedidos enviados por WhatsApp aparecerán acá automáticamente.</p>
          </div>
        ) : (
          <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th style={{ width: 32 }}>
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAll}
                    title={allVisibleSelected ? "Deseleccionar todos" : "Seleccionar todos los visibles"}
                    style={{ cursor: "pointer" }}
                  />
                </th>
                <th>N° Remito</th><th>Fecha</th><th>Cliente</th><th>Items</th><th>Total</th><th>Estado</th><th></th>
              </tr>
            </thead>
            <tbody>
              {pag.visibles.map((o) => {
                const esNuevo = (o.status || "nuevo") === "nuevo";
                const esAnulado = o.status === "anulado";
                const esConfirmado = o.status === "confirmado";
                const esEntregado = o.status === "entregado";
                const esPreparacion = o.status === "preparacion";
                // Regla de edición del remito:
                //   entregado → nunca editable (se ve completo, se imprime y se descarga)
                //   anulado   → tampoco; primero hay que quitarle la anulación
                //   el resto  → editable si el usuario tiene el permiso
                const remitoBloqueado = esEntregado || esAnulado || !canEditar;
                const rowStyle = selectedIds.has(o.id)
                  ? { background: "var(--primary-soft)" }
                  : esAnulado
                    ? { background: "#f6f6f6", opacity: 0.6 }
                    : esConfirmado
                      ? { background: "#f2fbf5", boxShadow: "inset 3px 0 0 #2a9d5c" }
                      : esPreparacion
                        ? { background: PREP_COLOR.soft, boxShadow: "inset 3px 0 0 " + PREP_COLOR.line }
                        : esNuevo
                          ? { background: "#fff8f0", boxShadow: "inset 3px 0 0 #ef7911" }
                          : undefined;
                return (
                <tr key={o.id} style={rowStyle}>
                  <td>
                    <input
                      type="checkbox"
                      checked={selectedIds.has(o.id)}
                      onChange={() => toggleSelect(o.id)}
                      style={{ cursor: "pointer" }}
                    />
                  </td>
                  <td className="mono" style={{ fontSize: 11 }}>
                    {esAnulado && <span style={{ display: "inline-block", marginRight: 6, padding: "1px 6px", borderRadius: 4, background: "#c0392b", color: "white", fontSize: 9, fontWeight: 700, letterSpacing: "0.04em", verticalAlign: "middle" }}>ANULADO</span>}
                    {esNuevo && <span style={{ display: "inline-block", marginRight: 6, padding: "1px 6px", borderRadius: 4, background: "#ef7911", color: "white", fontSize: 9, fontWeight: 700, letterSpacing: "0.04em", verticalAlign: "middle" }}>NUEVO</span>}
                    {o.origen === "manual" && <span style={{ display: "inline-block", marginRight: 6, padding: "1px 6px", borderRadius: 4, background: "#5b6b7a", color: "white", fontSize: 9, fontWeight: 700, letterSpacing: "0.04em", verticalAlign: "middle" }}>MANUAL</span>}
                    {o.consumoInterno && <span title="Consumo interno: descuenta stock pero no factura" style={{ display: "inline-block", marginRight: 6, padding: "1px 6px", borderRadius: 4, background: "#6a4f7a", color: "white", fontSize: 9, fontWeight: 700, letterSpacing: "0.04em", verticalAlign: "middle" }}>INTERNO</span>}
                    <span style={{ fontWeight: 700 }}>{o.remito?.numero || "—"}</span>
                    <div style={{ fontSize: 9, color: "var(--ink-3)" }}>{o.id}</div>
                  </td>
                  <td style={{ fontSize: 12 }}>{new Date(o.ts).toLocaleDateString("es-AR", { day: "2-digit", month: "short", year: "numeric" })}</td>
                  <td>
                    {o.name || "—"}<div style={{ fontSize: 11, color: "var(--ink-3)" }}>{o.city}{o.dni ? ` · DNI ${o.dni}` : ""}</div>
                    {o.entregaTipo === "sucursal" && (o.sucursalAndreani || puedeElegirSucursal(o)) && (
                      <div style={{ fontSize: 11, color: "var(--ink-2)", marginTop: 2 }} title={entregaSucursalTexto(o)}>
                        {o.sucursalAndreani ? `Retira en Andreani ${o.sucursalAndreani.nombre}` : "Sin sucursal elegida"}
                        {canEditar && puedeElegirSucursal(o) && (
                          <button type="button" onClick={() => setSucursalOrderId(o.id)}
                            style={{ marginLeft: 6, padding: 0, background: "none", border: 0, cursor: "pointer", color: "var(--primary)", fontSize: 11, fontWeight: 600, textDecoration: "underline" }}>
                            {o.sucursalAndreani ? "Cambiar" : "Elegir"}
                          </button>
                        )}
                      </div>
                    )}
                    <FaltaParaEnvio order={o} products={store.products}/>
                    <EnvioAndreani order={o} store={store}/>
                  </td>
                  <td>{o.items?.length || 0} líneas / {(o.items || []).reduce((s, i) => s + i.qty, 0)} u.</td>
                  <td className="mono">{fmtPrice(o.total)}</td>
                  <td>
                    {esAnulado ? (
                      <span style={{ fontSize: 11, fontWeight: 700, color: "#c0392b", textTransform: "uppercase" }}>anulado</span>
                    ) : !canEstado ? (
                      <span style={{ fontSize: 11, fontWeight: 700, color: esConfirmado ? "#2a7a47" : esNuevo ? NUEVO_COLOR.fg : esPreparacion ? PREP_COLOR.fg : "var(--ink-2)", textTransform: "uppercase" }}>{estadoLabel(o.status)}</span>
                    ) : (
                      <select value={o.status} onChange={(e) => updateStatus(o.id, e.target.value)} style={{
                        padding: "4px 8px", fontSize: 11, borderRadius: 4, fontWeight: esConfirmado || esPreparacion || esNuevo ? 700 : 400,
                        border: "1.5px solid " + (esConfirmado ? "#2a9d5c" : esNuevo ? NUEVO_COLOR.line : esPreparacion ? PREP_COLOR.line : "var(--line-2)"),
                        background: esConfirmado ? "#e9f7ee" : esNuevo ? NUEVO_COLOR.soft : esPreparacion ? PREP_COLOR.soft : "white",
                        color: esConfirmado ? "#2a7a47" : esNuevo ? NUEVO_COLOR.fg : esPreparacion ? PREP_COLOR.fg : "var(--ink-1)",
                      }}>
                        {ESTADOS_PEDIDO.map((s, idx) => (
                          <option
                            key={s}
                            value={s}
                            disabled={!canRetroceder && idx < ESTADOS_PEDIDO.indexOf(o.status)}
                          >
                            {estadoLabel(s)}
                          </option>
                        ))}
                      </select>
                    )}
                    {!esAnulado && (
                      <div style={{ marginTop: 4 }}><AvisoTag store={store} order={o} /></div>
                    )}
                    <EstadoMercadoPago order={o} />
                  </td>
                  <td>
                    <div className="tbl-actions">
                      <button
                        onClick={() => setAvisosOrderId(o.id)}
                        title={o.email ? `Ver y reenviar los avisos por mail a ${o.email}` : "El pedido no tiene email cargado"}
                        style={{ opacity: o.email ? 1 : 0.6 }}
                      >
                        Avisos
                      </button>
                      <button
                        onClick={() => setRemitoOrderId(o.id)}
                        style={{ background: o.remito ? "var(--primary-soft)" : undefined, color: o.remito ? "var(--primary)" : undefined }}
                        title={remitoBloqueado ? "Ver / imprimir remito (no editable)" : (o.remito ? "Ver / editar remito" : "Generar remito")}
                      >
                        {remitoBloqueado ? "Ver remito" : "Remito"}
                      </button>
                      {esAnulado ? (
                        canDesanular && (
                          <button onClick={() => reactivarOrder(o.id)} title="Quitar la anulación y volver a habilitar la edición del remito">
                            Quitar anulado
                          </button>
                        )
                      ) : (
                        canAnular && (
                          <button className="danger" onClick={() => anularOrder(o.id)} title="Anular pedido (no se borra)">Anular</button>
                        )
                      )}
                      {canDelete && (
                        <button className="danger" onClick={() => removeOrder(o.id)} title="Eliminar definitivamente" style={{ opacity: 0.75 }}>Eliminar</button>
                      )}
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        )}
        {filtered.length > 0 && <Paginador pag={pag}/>}
      </div>

      {/* Remito desde pedido. Entregado o anulado → solo lectura: se ve completo,
          se imprime y se descarga, pero no se modifica. */}
      {/* Seguimiento antes de marcar como enviado, e historial de avisos por pedido. */}
      {envioPendiente && (
        <SeguimientoModal
          store={store}
          order={store.orders.find((o) => o.id === envioPendiente.id)}
          onClose={() => setEnvioPendiente(null)}
        />
      )}
      {sucursalOrderId && (
        <SucursalModal
          store={store}
          order={store.orders.find((o) => o.id === sucursalOrderId)}
          onClose={() => setSucursalOrderId(null)}
        />
      )}
      {avisosOrderId && (
        <AvisosModal
          store={store}
          order={store.orders.find((o) => o.id === avisosOrderId)}
          onClose={() => setAvisosOrderId(null)}
        />
      )}

      {remitoOrderId && (
        <RemitoModal
          store={store}
          order={remitoOrder}
          readOnly={!!remitoOrder && (remitoOrder.status === "entregado" || remitoOrder.status === "anulado" || !canEditar)}
          onClose={() => setRemitoOrderId(null)}
        />
      )}
      {/* Remito manual */}
      {remitoManual && (
        <RemitoModal store={store} order={null} onClose={() => setRemitoManual(false)}/>
      )}
    </div>
  );
}

// =====================================================================
// CONFIG
// =====================================================================
// =====================================================================
// CONFIGURACIÓN → COBROS Y ENVÍOS
// =====================================================================
// Datos privados (tokens de Mercado Pago, Andreani y Brevo, remitente de los
// envíos): viven en ss_integraciones, que solo se lee y escribe con las RPC
// ss_integraciones_estado / ss_integraciones_guardar (superadmin). Los secretos
// nunca vuelven al navegador: se ve si están cargados y sus últimos 4 caracteres.
// Ver supabase/integraciones_schema.sql.
const INTEG_SECRETOS = ["mp_access_token", "mp_webhook_secret", "andreani_credencial", "andreani_password", "brevo_api_key"];
const INTEG_MP       = ["mp_access_token", "mp_public_key", "mp_webhook_secret", "mp_descriptor"];
const INTEG_ANDREANI = [
  "andreani_credencial", "andreani_auto", "andreani_despacho", "andreani_sucursal_origen",
  "rem_nombre", "rem_cuit", "rem_email", "rem_telefono", "rem_calle", "rem_numero", "rem_piso",
  "rem_localidad", "rem_provincia", "rem_cp",
  "caja_peso_g", "caja_alto_cm", "caja_ancho_cm", "caja_largo_cm",
];
const INTEG_MAILS = ["brevo_api_key", "mail_from", "mail_from_name", "mail_reply_to"];

const integMailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

// Qué se revisa antes de guardar cada dato. Devuelve el error o "".
function integValidar(k, v) {
  if (!v) return "";
  if (k === "mp_access_token" && !/^(APP_USR|TEST)-[\w-]{10,}$/.test(v)) return "El Access Token empieza con APP_USR- (o TEST- para pruebas).";
  if (k === "mp_public_key" && !/^(APP_USR|TEST)-[\w-]{10,}$/.test(v)) return "La Public Key empieza con APP_USR- (o TEST- para pruebas).";
  if (k === "rem_cuit" && !/^\d{11}$/.test(v.replace(/\D/g, ""))) return "El CUIT tiene 11 números.";
  if (k === "rem_cp" && !/^\d{4}$/.test(v)) return "El código postal tiene 4 números.";
  if (["rem_email", "mail_from", "mail_reply_to"].includes(k) && !integMailOk(v)) return "Revisá el mail.";
  if (k.startsWith("caja_") && !(Number(v) > 0)) return "Tiene que ser un número mayor a cero.";
  return "";
}

function CobrosYEnvios({ store, form, update, save, saved }) {
  const esSuper = store.me?.rol === "superadmin";
  const [estado, setEstado] = useStateA(null);      // lo que devuelve ss_integraciones_estado
  const [errBase, setErrBase] = useStateA("");      // "sin-sql" | mensaje
  const [valores, setValores] = useStateA({});      // lo que está escrito en los campos
  const [msg, setMsg] = useStateA({});              // grupo → "guardado" | error
  const [guardando, setGuardando] = useStateA("");
  const [funciones, setFunciones] = useStateA(null); // { mp, webhook, mails } → true/false/null
  const [andreani, setAndreani] = useStateA(null);   // resultado de "Probar conexión" (función andreani)
  const [probandoAndreani, setProbandoAndreani] = useStateA(false);
  const [cotiz, setCotiz] = useStateA({ cp: "", pesoG: "1000", res: null, cargando: false });

  const aValores = (est) => {
    const v = {};
    Object.keys(est || {}).forEach((k) => { if (!INTEG_SECRETOS.includes(k)) v[k] = est[k].valor || ""; });
    return v;
  };

  const cargar = async () => {
    const { data, error } = await window.sb.rpc("ss_integraciones_estado");
    if (error) {
      const sinSql = error.code === "PGRST202" || error.code === "42883" || /could not find|does not exist/i.test(error.message || "");
      setErrBase(sinSql ? "sin-sql" : (error.message || "No se pudieron leer los datos."));
      return;
    }
    setErrBase("");
    setEstado(data || {});
    setValores(aValores(data || {}));
  };

  // ¿Están deployadas las funciones? Una función que no existe responde 404;
  // cualquier otra respuesta (aunque sea un error de datos) quiere decir que está.
  const revisarFunciones = async () => {
    const probar = async (nombre, body) => {
      try {
        const { data, error } = await window.sb.functions.invoke(nombre, { body });
        const status = error?.context?.status;
        if (error && (status === 404 || status == null)) return { ok: false };
        return { ok: true, data: error ? null : data };
      } catch { return { ok: false }; }
    };
    // mp-webhook no se puede llamar desde el navegador: lo prueba mp-crear-pago.
    const [mp, mails] = await Promise.all([
      probar("mp-crear-pago", { accion: "estado" }),
      probar("send-order-email", {}),
    ]);
    setFunciones({ mp: mp.ok, mpEstado: mp.data, webhook: !!mp.data?.webhook, mails: mails.ok });
  };

  // Andreani: inicia sesión con la cuenta cargada y cotiza un envío de prueba
  // con cada contrato. Lo hace la función andreani; los datos no salen de ahí.
  const probarAndreani = async () => {
    setProbandoAndreani(true);
    try {
      const { data, error } = await window.sb.functions.invoke("andreani", { body: { accion: "estado" } });
      const status = error?.context?.status;
      if (error) setAndreani({ falla: status === 404 || status == null
        ? "La función andreani todavía no está deployada en Supabase."
        : status === 403 ? "Solo un superadmin puede probar la cuenta." : "La función respondió con un error." });
      else setAndreani(data);
    } catch { setAndreani({ falla: "No se pudo llamar a la función andreani." }); }
    setProbandoAndreani(false);
  };
  const cotizarAndreani = async () => {
    setCotiz((c) => ({ ...c, cargando: true, res: null }));
    let res;
    try {
      const { data, error } = await window.sb.functions.invoke("andreani", { body: { accion: "cotizar", cp: cotiz.cp, pesoG: Number(cotiz.pesoG) || 1000 } });
      res = error ? { ok: false, error: error?.context?.status === 404 ? "Función sin deployar." : "Error de la función." } : data;
    } catch { res = { ok: false, error: "No se pudo llamar a la función." }; }
    setCotiz((c) => ({ ...c, cargando: false, res }));
  };
  // Tarifas de Andreani (una por modo de entrega) en una fila de etiquetas.
  const tarifasAndreani = (titulo, r) => (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", fontSize: 12.5 }}>
      <span style={{ fontWeight: 700 }}>{titulo}:</span>
      {r?.ok
        ? r.tarifas.map((t) => <span key={t.modo} className="tag green">{t.modo}: {fmtPrice(t.total)}</span>)
        : <span className="tag amber">{r?.error || "sin respuesta"}</span>}
    </div>
  );

  useEffectA(() => { if (esSuper) { cargar(); revisarFunciones(); } }, [esSuper]);

  const val = (k) => valores[k] ?? "";
  const set = (k, v) => { setValores((x) => ({ ...x, [k]: v })); setMsg({}); };
  const cargado = (k) => !!estado?.[k];
  const original = (k) => INTEG_SECRETOS.includes(k) ? "" : (estado?.[k]?.valor || "");
  const cambiadas = (claves) => claves.filter((k) => (val(k).trim()) !== original(k) && !(INTEG_SECRETOS.includes(k) && !val(k).trim()));

  const guardar = async (grupo, claves, extra = {}) => {
    const cambios = { ...extra };
    for (const k of cambiadas(claves)) {
      let v = val(k).trim();
      if (k === "rem_cuit") v = v.replace(/\D/g, "");
      const err = integValidar(k, v);
      if (err) { setMsg({ [grupo]: err }); return; }
      cambios[k] = v;
    }
    if (!Object.keys(cambios).length) return;
    setGuardando(grupo);
    const { data, error } = await window.sb.rpc("ss_integraciones_guardar", { cambios });
    setGuardando("");
    if (error) { setMsg({ [grupo]: "No se guardó: " + (error.message || "error de la base") }); return; }
    setEstado(data || {});
    setValores(aValores(data || {}));
    setMsg({ [grupo]: "guardado" });
    if (grupo === "mp" || grupo === "mails") revisarFunciones();
  };
  const borrarSecreto = (grupo, k, nombre) => {
    if (!confirm(`¿Borrar ${nombre}? Lo que dependa de este dato deja de funcionar hasta que cargues otro.`)) return;
    guardar(grupo, [], { [k]: "" });
  };

  // ---- Piezas de formulario ----
  const fecha = (k) => {
    const e = estado?.[k];
    if (!e) return "";
    const d = new Date(e.actualizado);
    return `${d.toLocaleDateString("es-AR")}${e.actualizado_por ? " · " + e.actualizado_por : ""}`;
  };
  const campo = (k, label, { hint, ...props } = {}) => (
    <div className="field" key={k}>
      <label>{label}</label>
      <input type="text" value={val(k)} onChange={(e) => set(k, e.target.value)} autoComplete="off" {...props}/>
      {hint && <span className="field-hint">{hint}</span>}
    </div>
  );
  const secreto = (grupo, k, label, hint) => (
    <div className="field" key={k}>
      <label>{label}</label>
      <input type="password" value={val(k)} onChange={(e) => set(k, e.target.value)} autoComplete="new-password"
        placeholder={cargado(k) ? "Cargado — escribí uno nuevo para reemplazarlo" : "Sin cargar"}/>
      <span className="field-hint" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        {cargado(k)
          ? <><span className="tag green">Cargado{estado[k].fin ? " ···" + estado[k].fin : ""}</span><span>{fecha(k)}</span>
              <button type="button" className="link-btn" onClick={() => borrarSecreto(grupo, k, label)} style={{ background: "none", border: 0, padding: 0, color: "#B33A2C", cursor: "pointer", fontSize: 11.5 }}>Borrar</button></>
          : <span className="tag amber">Sin cargar</span>}
        {hint && <span>{hint}</span>}
      </span>
    </div>
  );
  const pieGuardar = (grupo, claves) => {
    const n = cambiadas(claves).length;
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <button className="btn-primary" disabled={!n || guardando === grupo} onClick={() => guardar(grupo, claves)}>
          {guardando === grupo ? "Guardando…" : msg[grupo] === "guardado" && !n ? "✓ Guardado" : "Guardar"}
        </button>
        {n > 0 && <button className="btn-ghost" onClick={() => { setValores(aValores(estado)); setMsg({}); }}>Descartar</button>}
        {msg[grupo] && msg[grupo] !== "guardado" && <span style={{ fontSize: 13, color: "#B33A2C" }}>{msg[grupo]}</span>}
      </div>
    );
  };
  const nota = (children) => <p style={{ fontSize: 13, color: "var(--ink-3)", margin: "0 0 16px", lineHeight: 1.55 }}>{children}</p>;
  const subtitulo = (t) => <label style={{ display: "block", fontSize: 12, fontWeight: 700, margin: "6px 0 12px" }}>{t}</label>;

  // ---- Qué falta ----
  const presentaciones = [];
  store.products.forEach((p) => (p.presentations || []).forEach((pr) => presentaciones.push(pr)));
  const conPeso = presentaciones.filter((pr) => Number(pr.pesoG) > 0).length;
  const mpEst = funciones?.mpEstado;
  const listo = (ok) => ok == null ? <span className="tag">Revisando…</span> : ok ? <span className="tag green">Listo</span> : <span className="tag amber">Falta</span>;
  const pasos = esSuper && estado ? [
    { grupo: "Mercado Pago", items: [
      { ok: cargado("mp_access_token"), t: "Access Token cargado", d: "Abajo, en Mercado Pago." },
      { ok: funciones ? funciones.mp && funciones.webhook : null, t: "Funciones mp-crear-pago y mp-webhook deployadas", d: "Se hace una vez desde la computadora (ver MERCADOPAGO.md). No se puede hacer desde el panel." },
      { ok: funciones ? !!(mpEst && mpEst.valido) : null, t: "Mercado Pago acepta el token",
        d: mpEst?.valido ? `Cuenta ${mpEst.cuenta || ""} · modo ${mpEst.modo === "prueba" ? "de prueba" : "producción"}` : "Se prueba solo cuando la función está deployada y el token cargado." },
      { ok: cargado("mp_public_key"), t: "Public Key cargada", d: "Para que la clienta pague con tarjeta ahí mismo en la tienda. Sin ella, la tarjeta se paga en la página de Mercado Pago." },
      { ok: !mediosElegidos(form).includes("transferencia") || !!(form.transferAlias || "").trim(), t: "Alias para transferencias", d: "Sin alias, la clienta que elige transferencia no sabe a dónde pagar." },
      { ok: !!form.mercadoPagoActivo, t: "Cobro con Mercado Pago encendido", d: "El último paso, después de probar con un pedido chico." },
    ]},
    { grupo: "Envíos con Andreani", items: [
      { ok: cargado("andreani_credencial"), t: "Credencial ID de la cuenta PyME", d: "pymes.andreani.com → Panel de integraciones → WooCommerce → Generar credencial." },
      { ok: ["rem_nombre", "rem_cuit", "rem_calle", "rem_numero", "rem_localidad", "rem_provincia", "rem_cp"].every(cargado), t: "Datos del remitente", d: "Van impresos en la etiqueta." },
      { ok: conPeso === presentaciones.length, t: "Peso de todas las presentaciones", d: `${conPeso} de ${presentaciones.length} con peso (Descuentos → Envíos). Hoy son pesos estimados, no de balanza.` },
      { ok: andreani && !andreani.falla ? andreani.login.ok && !!(andreani.mendoza?.ok || andreani.caba?.ok) : false, t: "Andreani acepta la cuenta",
        d: andreani ? (andreani.falla || (andreani.login.ok ? "Inicia sesión · " + (andreani.mendoza?.ok || andreani.caba?.ok ? "cotiza bien" : "no cotiza") : andreani.login.error))
          : "Con los datos cargados, usá “Probar conexión” en Envíos con Andreani." },
      { ok: val("andreani_auto") === "si" && cargado("andreani_auto"), t: "Envío automático al confirmar el pedido",
        d: "Con el interruptor de Envíos con Andreani: el envío se crea solo y queda para pagarlo en pymes.andreani.com → Ver mis envíos." },
    ]},
    { grupo: "Avisos por mail", items: [
      { ok: cargado("brevo_api_key") && cargado("mail_from"), t: "Clave de Brevo y mail remitente", d: "Abajo, en Avisos por mail." },
      { ok: funciones ? funciones.mails : null, t: "Función send-order-email deployada", d: "Más la tabla de supabase/emails_schema.sql y el dominio verificado en Brevo (ver MAILS-PEDIDOS.md)." },
    ]},
  ] : null;

  const panelMpInterruptor = (
    <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", fontSize: 13, fontWeight: 700 }}>
      <input
        type="checkbox"
        checked={!!form.mercadoPagoActivo}
        onChange={(e) => {
          const v = e.target.checked;
          if (v && esSuper && funciones && !(funciones.mp && funciones.webhook && mpEst?.valido)
              && !confirm("Mercado Pago todavía no está listo (falta el token o deployar las funciones). Si lo encendés, la clienta que elija pagar con Mercado Pago va a ver un error. ¿Encenderlo igual?")) return;
          update("mercadoPagoActivo", v); store.setConfig((prev) => ({ ...prev, mercadoPagoActivo: v }));
        }}
        style={{ cursor: "pointer", width: "auto" }}
      />
      {form.mercadoPagoActivo ? "Encendido: la tienda cobra con Mercado Pago" : "Apagado: los pedidos se coordinan solo por WhatsApp"}
    </label>
  );

  // Pedido por WhatsApp = sin comisión de Mercado Pago. El % se descuenta de los
  // productos solo en el pedido enviado por WhatsApp (ver pctWhatsapp en precios.js).
  // Se guarda al salir del campo; 0 lo apaga.
  const pctWaForm = form.descuentoWhatsappPct ?? WHATSAPP_PCT_DEFAULT;
  const guardarPctWa = () => {
    const n = Math.round(Number(String(pctWaForm).replace(",", ".")) * 100) / 100;
    const v = Number.isFinite(n) && n >= 0 && n < 50 ? n : WHATSAPP_PCT_DEFAULT;
    update("descuentoWhatsappPct", v);
    if (v !== store.config.descuentoWhatsappPct) store.setConfig((prev) => ({ ...prev, descuentoWhatsappPct: v }));
  };
  const panelWhatsapp = (
    <div>
      {nota(<>Lo que se ahorra la tienda en comisión cuando el pedido llega por WhatsApp. En la tienda aparece debajo de cada precio
        («Encargando a través de WhatsApp: $…») y se descuenta de los productos, no del envío. Pagar con Mercado Pago o transferencia sigue
        a precio de lista. Con el cobro por Mercado Pago apagado no se muestra. En 0 se apaga. El precio se redondea al número
        más redondo que haya cerca (para arriba o para abajo), sin alejarse más de {fmtPrice(WHATSAPP_REDONDEO_TOPE)} del porcentaje exacto.</>)}
      <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13 }}>
        <input type="number" min="0" max="49" step="0.01" value={pctWaForm}
          onChange={(e) => update("descuentoWhatsappPct", e.target.value)}
          onBlur={guardarPctWa} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
          style={{ width: 90 }} aria-label="Porcentaje de descuento por WhatsApp"/>
        % · ej.: un producto de {fmtPrice(10000)} queda en {fmtPrice(precioWhatsapp(10000, Number(String(pctWaForm).replace(",", ".")) || 0))}
      </label>
    </div>
  );

  const mediosOn = mediosElegidos(form);
  const panelMedios = (
    <div>
      {nota(<>Los que pasan por Mercado Pago solo se ven con el cobro encendido. «Mercado Pago» abre su página de pago, donde la clienta elige ahí cómo pagar.</>)}
      {MEDIOS_PAGO.map((m) => (
        <label key={m.id} style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", fontSize: 13, margin: "0 0 10px" }}>
          <input
            type="checkbox"
            checked={mediosOn.includes(m.id)}
            onChange={(e) => {
              const lista = MEDIOS_PAGO.map((x) => x.id)
                .filter((id) => (id === m.id ? e.target.checked : mediosOn.includes(id)));
              update("mediosPago", lista); store.setConfig((prev) => ({ ...prev, mediosPago: lista }));
            }}
            style={{ cursor: "pointer", width: "auto" }}
          />
          {m.label}{m.detalle ? ` (${m.detalle})` : ""}
        </label>
      ))}
    </div>
  );

  return (
    <div>
      {!esSuper && (
        <div className="panel"><div className="panel-body">
          {nota(<>Los tokens y datos privados de Mercado Pago, Andreani y Brevo solo los ve y edita un <strong>superadmin</strong>.</>)}
        </div></div>
      )}

      {esSuper && errBase === "sin-sql" && (
        <div className="panel" style={{ borderColor: "rgba(239,121,17,.5)" }}><div className="panel-body">
          {nota(<>Para guardar tokens y datos privados falta preparar la base: correr <strong>supabase/integraciones_schema.sql</strong> en
            el editor SQL de Supabase (una sola vez). Hasta entonces, el alias y el interruptor de abajo funcionan igual.</>)}
          <button className="btn-ghost" onClick={cargar}>Ya lo corrí, volver a revisar</button>
        </div></div>
      )}
      {esSuper && errBase && errBase !== "sin-sql" && (
        <div className="panel"><div className="panel-body">{nota(<span style={{ color: "#B33A2C" }}>{errBase}</span>)}</div></div>
      )}

      {pasos && (
        <div className="panel">
          <div className="panel-head" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
            <h3>Qué falta para cobrar y despachar solo</h3>
            <button className="btn-ghost" onClick={() => { setFunciones(null); revisarFunciones(); }}>Volver a revisar</button>
          </div>
          <div className="panel-body">
            {pasos.map((g) => (
              <div key={g.grupo} style={{ marginBottom: 18 }}>
                {subtitulo(g.grupo)}
                {g.items.map((it) => (
                  <div key={it.t} style={{ display: "flex", gap: 12, alignItems: "flex-start", padding: "8px 0", borderTop: "1px solid var(--line)" }}>
                    <div style={{ width: 70, flexShrink: 0 }}>{listo(it.ok)}</div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{it.t}</div>
                      <div style={{ fontSize: 12, color: "var(--ink-3)", lineHeight: 1.5 }}>{it.d}</div>
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="spacer-md"></div>

      {/* Datos que ve la clienta cuando elige pagar por transferencia */}
      <div className="panel">
        <div className="panel-head"><h3>Datos para transferencias</h3></div>
        <div className="panel-body">
          {nota(<>Se muestran al terminar un pedido con “Transferencia bancaria”, junto con el total a transferir.</>)}
          <div className="field-row">
            <div className="field">
              <label>Alias</label>
              <input type="text" value={form.transferAlias || ""} onChange={(e) => update("transferAlias", e.target.value)} placeholder="ECOANDINO"/>
            </div>
            <div className="field">
              <label>CBU / CVU</label>
              <input type="text" value={form.transferCbu || ""} onChange={(e) => update("transferCbu", e.target.value)} placeholder="22 dígitos (opcional)"/>
            </div>
          </div>
          <div className="field-row">
            <div className="field">
              <label>Titular</label>
              <input type="text" value={form.transferTitular || ""} onChange={(e) => update("transferTitular", e.target.value)} placeholder="Opcional"/>
            </div>
            <div className="field">
              <label>Banco</label>
              <input type="text" value={form.transferBanco || ""} onChange={(e) => update("transferBanco", e.target.value)} placeholder="Opcional"/>
            </div>
          </div>
          <button className="btn-primary" onClick={save}>{saved ? "✓ Guardado" : "Guardar datos"}</button>
        </div>
      </div>

      <div className="spacer-md"></div>

      <div className="panel">
        <div className="panel-head"><h3>Mercado Pago</h3></div>
        <div className="panel-body">
          {nota(<>Con el cobro encendido, el medio de pago ofrece <strong>tarjeta, efectivo (Rapipago / Pago Fácil),
            Mercado Pago y Cuotas sin Tarjeta</strong>, además de la transferencia. Cuando el pago se acredita, el cobro
            queda registrado solo en el pedido y el pedido pasa a <strong>confirmado</strong>. Somos Setas y Vcore usan la misma cuenta.</>)}
          {esSuper && estado && (
            <>
              {secreto("mp", "mp_access_token", "Access Token de producción",
                "En mercadopago.com.ar/developers → Tus integraciones → la aplicación → Credenciales de producción.")}
              {campo("mp_public_key", "Public Key de producción", { placeholder: "APP_USR-…",
                hint: "Está al lado del Access Token. Es pública: con ella la clienta carga la tarjeta y paga sin salir de la tienda." })}
              <div className="field-row">
                {secreto("mp", "mp_webhook_secret", "Clave secreta de webhooks (opcional)", "Si está, se valida la firma de cada aviso de pago.")}
                {campo("mp_descriptor", "Nombre en el resumen de la tarjeta", { placeholder: "SOMOS SETAS", maxLength: 22, hint: "Hasta 22 caracteres." })}
              </div>
              {pieGuardar("mp", INTEG_MP)}
              <div style={{ height: 22 }}></div>
            </>
          )}
          {subtitulo("Cobrar con Mercado Pago en la tienda")}
          {panelMpInterruptor}
          <div style={{ height: 18 }}></div>
          {subtitulo("Medios de pago que ve la clienta")}
          {panelMedios}
          <div style={{ height: 18 }}></div>
          {subtitulo("Descuento por encargar por WhatsApp")}
          {panelWhatsapp}
        </div>
      </div>

      {esSuper && <PedidosDePrueba store={store}/>}

      {esSuper && estado && (
        <>
          <div className="spacer-md"></div>
          <div className="panel">
            <div className="panel-head"><h3>Envíos con Andreani</h3></div>
            <div className="panel-body">
              {nota(<>Lo que hace falta para que, con el pago confirmado, el envío se cree solo en Andreani y quede la etiqueta
                lista para imprimir. Los costos que paga la clienta se siguen editando en Descuentos → Envíos.</>)}

              {subtitulo("Cuenta PyME")}
              {secreto("andreani", "andreani_credencial", "Credencial ID",
                "Se genera en pymes.andreani.com → Panel de integraciones → WooCommerce → Generar credencial. No hace falta instalar nada.")}
              <label style={{ display: "flex", alignItems: "flex-start", gap: 10, cursor: "pointer", fontSize: 13, margin: "4px 0 16px", lineHeight: 1.45 }}>
                <input type="checkbox" checked={val("andreani_auto") === "si"} onChange={(e) => set("andreani_auto", e.target.checked ? "si" : "")}
                  style={{ cursor: "pointer", width: "auto", marginTop: 2 }}/>
                <span><strong>Crear el envío solo cuando se confirma el pedido</strong>: al pagarse con Mercado Pago o al pasarlo a «Confirmado» desde Pedidos. Vale para retiro en sucursal y
                  domicilio fuera de Gran Mendoza. El envío queda creado y hay que pagarlo en{" "}
                  <a href={ANDREANI_PORTAL_ENVIOS} target="_blank" rel="noopener noreferrer">pymes.andreani.com → Ver mis envíos</a>;
                  pagado, aparece el seguimiento y se baja la etiqueta desde el pedido. Se guarda con “Guardar”.</span>
              </label>
              <div className="field-row">
                <div className="field">
                  <label>Cómo le llegan los paquetes a Andreani</label>
                  <select value={val("andreani_despacho") || "sucursal"} onChange={(e) => set("andreani_despacho", e.target.value)}>
                    <option value="sucursal">Los llevamos a una sucursal</option>
                    <option value="retiro">Andreani los retira</option>
                  </select>
                </div>
              </div>
              {(val("andreani_despacho") || "sucursal") === "sucursal" &&
                campo("andreani_sucursal_origen", "Código de la sucursal donde se despacha", { placeholder: "Opcional: si queda vacío la asigna Andreani" })}

              {subtitulo("Remitente (sale impreso en la etiqueta)")}
              <div className="field-row">
                {campo("rem_nombre", "Nombre o razón social", { placeholder: "Somos Setas" })}
                {campo("rem_cuit", "CUIT", { placeholder: "11 números", inputMode: "numeric" })}
              </div>
              <div className="field-row">
                {campo("rem_email", "Mail", { type: "email" })}
                {campo("rem_telefono", "Teléfono")}
              </div>
              <div className="field-row-3 wa-dir">
                {campo("rem_calle", "Calle")}
                {campo("rem_numero", "Número")}
                {campo("rem_piso", "Piso / depto", { placeholder: "Opcional" })}
              </div>
              <div className="field-row-3">
                {campo("rem_localidad", "Localidad")}
                {campo("rem_provincia", "Provincia", { placeholder: "Mendoza" })}
                {campo("rem_cp", "Código postal", { inputMode: "numeric", maxLength: 4, hint: "Andreani cotiza desde este CP." })}
              </div>

              {subtitulo("Caja estándar")}
              {nota(<>El peso de la caja y el relleno se suma al de los productos. Las medidas se usan para el peso
                volumétrico mientras las presentaciones no tengan las suyas.</>)}
              <div className="field-row">
                {campo("caja_peso_g", "Peso de la caja vacía (g)", { inputMode: "numeric", placeholder: "Ej. 150" })}
                <div className="field-row-3" style={{ gap: 10 }}>
                  {campo("caja_alto_cm", "Alto (cm)", { inputMode: "decimal" })}
                  {campo("caja_ancho_cm", "Ancho (cm)", { inputMode: "decimal" })}
                  {campo("caja_largo_cm", "Largo (cm)", { inputMode: "decimal" })}
                </div>
              </div>
              {pieGuardar("andreani", INTEG_ANDREANI)}

              <div className="spacer-md"></div>
              {subtitulo("Probar la cuenta")}
              {nota(<>Inicia sesión en Andreani con la credencial guardada, muestra los contratos de la cuenta y cotiza 1 kg a
                la Ciudad de Mendoza y a CABA. Guardá antes de probar.</>)}
              <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                <button className="btn-ghost" onClick={probarAndreani} disabled={probandoAndreani}>
                  {probandoAndreani ? "Probando…" : "Probar conexión"}
                </button>
                {andreani && (andreani.falla
                  ? <span style={{ fontSize: 13, color: "#B33A2C" }}>{andreani.falla}</span>
                  : <span style={{ display: "flex", gap: 8, flexWrap: "wrap", fontSize: 12.5 }}>
                      <span className={"tag " + (andreani.login.ok ? "green" : "amber")}>{andreani.login.ok ? "Inicia sesión" + (andreani.cuenta ? " · " + andreani.cuenta : "") : andreani.login.error}</span>
                      {andreani.login.ok && (andreani.contratos || []).length > 0 &&
                        <span className="tag">Contratos: {andreani.contratos.map((c) => c.modo || c.id).join(", ")}</span>}
                    </span>)}
              </div>
              {andreani && !andreani.falla && andreani.login.ok && (
                <div style={{ display: "grid", gap: 6, marginTop: 10 }}>
                  {tarifasAndreani("1 kg a Ciudad de Mendoza", andreani.mendoza)}
                  {tarifasAndreani("1 kg a CABA", andreani.caba)}
                </div>
              )}

              <div className="spacer-md"></div>
              {subtitulo("Cotizar un envío")}
              {nota(<>Lo que cobra Andreani por un paquete a ese código postal (con IVA, más la caja estándar). Sirve para comparar
                con los costos de Descuentos → Envíos; la tienda todavía no lo usa.</>)}
              <div style={{ display: "flex", alignItems: "flex-end", gap: 10, flexWrap: "wrap" }}>
                <div className="field" style={{ width: 120, marginBottom: 0 }}>
                  <label>Código postal</label>
                  <input type="text" inputMode="numeric" maxLength={8} value={cotiz.cp} placeholder="Ej. 1425"
                    onChange={(e) => setCotiz((c) => ({ ...c, cp: e.target.value, res: null }))}/>
                </div>
                <div className="field" style={{ width: 120, marginBottom: 0 }}>
                  <label>Peso (g)</label>
                  <input type="text" inputMode="numeric" value={cotiz.pesoG}
                    onChange={(e) => setCotiz((c) => ({ ...c, pesoG: e.target.value.replace(/\D/g, ""), res: null }))}/>
                </div>
                <button className="btn-ghost" onClick={cotizarAndreani} disabled={cotiz.cargando || !/^[a-z]?\d{4}/i.test(cotiz.cp.trim())}>
                  {cotiz.cargando ? "Cotizando…" : "Cotizar"}
                </button>
              </div>
              {cotiz.res && (
                <div style={{ marginTop: 10 }}>{tarifasAndreani("CP " + cotiz.cp.trim(), cotiz.res)}</div>
              )}
            </div>
          </div>

          <div className="spacer-md"></div>
          <div className="panel">
            <div className="panel-head"><h3>Avisos por mail</h3></div>
            <div className="panel-body">
              {nota(<>Los mails a la clienta cuando el pedido se confirma, se prepara, sale y se entrega. Se mandan con Brevo
                desde un mail del dominio, que tiene que estar verificado allá.</>)}
              {secreto("mails", "brevo_api_key", "Clave de API de Brevo", "En Brevo → SMTP y API → Claves de API.")}
              <div className="field-row">
                {campo("mail_from", "Mail remitente", { type: "email", placeholder: "pedidos@somossetas.com.ar" })}
                {campo("mail_from_name", "Nombre del remitente", { placeholder: "Somos Setas" })}
              </div>
              {campo("mail_reply_to", "Responder a (opcional)", { type: "email", placeholder: "Si se deja vacío, al mail remitente",
                hint: "Los mails invitan a responder: tiene que ser una casilla que alguien lea." })}
              {pieGuardar("mails", INTEG_MAILS)}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// Pedidos hechos desde el servidor de pruebas con Mercado Pago real (cuenta de
// prueba): data.prueba = true. El servidor nunca los confirma ni registra su
// cobro, así que no tocan stock ni Facturación; acá se ve cómo terminó cada
// pago y se borran. Ver modo-prueba.js.
const MP_ESTADO_TXT = {
  approved: "Aprobado", pending: "Pendiente (cupón sin pagar)", in_process: "En proceso", authorized: "Autorizado",
  rejected: "Rechazado", cancelled: "Cancelado", refunded: "Devuelto", charged_back: "Contracargo", pendiente: "Sin pagar todavía",
};

function PedidosDePrueba({ store }) {
  const lista = (store.orders || []).filter((o) => o.prueba);
  // El servidor de pruebas solo deja borrar pedidos que estén en esta lista.
  if (window.__idsPrueba) lista.forEach((o) => window.__idsPrueba.add(o.id));
  if (!lista.length && !window.__modoPrueba) return null;
  const borrar = (o) => { if (confirm(`¿Borrar el pedido de prueba ${o.id}?`)) store.deleteOrder(o.id); };
  const borrarTodos = () => { if (confirm(`¿Borrar los ${lista.length} pedidos de prueba?`)) lista.forEach((o) => store.deleteOrder(o.id)); };
  return (
    <>
      <div className="spacer-md"></div>
      <div className="panel">
        <div className="panel-head" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <h3>Pedidos de prueba</h3>
          {lista.length > 0 && <button className="btn-ghost btn-danger" onClick={borrarTodos}>Borrar todos</button>}
        </div>
        <div className="panel-body">
          <p style={{ fontSize: 13, color: "var(--ink-3)", margin: "0 0 14px", lineHeight: 1.55 }}>
            Los que se hacen desde el servidor de pruebas con Mercado Pago real (cuenta de prueba). Nunca se confirman
            ni registran el cobro: no descuentan stock ni suman en Facturación. Acá se ve cómo terminó cada pago.
          </p>
          {!lista.length ? (
            <p style={{ fontSize: 13, margin: 0 }}>Todavía no hay pedidos de prueba.</p>
          ) : (
            <div className="tbl-wrap">
              <table className="tbl">
                <thead><tr><th>Pedido</th><th>Fecha</th><th>Medio</th><th>Total</th><th>Mercado Pago</th><th style={{ width: 90 }}></th></tr></thead>
                <tbody>
                  {lista.map((o) => (
                    <tr key={o.id}>
                      <td className="mono" style={{ fontSize: 12 }}>{o.id}</td>
                      <td style={{ fontSize: 12 }}>{new Date(o.ts).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" })}</td>
                      <td style={{ fontSize: 12 }}>{medioLabel(o.pagoMetodo) || "—"}</td>
                      <td className="mono">{fmtPrice(o.total || 0)}</td>
                      <td style={{ fontSize: 12 }}>
                        {o.mp?.estado
                          ? <span className={"tag " + (o.mp.estado === "approved" ? "green" : o.mp.estado === "rejected" || o.mp.estado === "cancelled" ? "red" : "amber")}>{MP_ESTADO_TXT[o.mp.estado] || o.mp.estado}</span>
                          : <span className="tag">Sin respuesta</span>}
                        {o.mp?.detalle ? <div style={{ color: "var(--ink-3)", marginTop: 4 }}>{o.mp.detalle}{o.mp.monto ? ` · ${fmtPrice(o.mp.monto)}` : ""}</div> : null}
                        {o.mp?.revisar ? <div style={{ color: "#B33A2C", fontWeight: 700, marginTop: 4 }}>{o.mp.revisar}</div> : null}
                      </td>
                      <td><div className="tbl-actions"><button className="danger" onClick={() => borrar(o)}>Borrar</button></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function AdminConfig({ store }) {
  const [form, setForm] = useStateA(store.config);
  const [saved, setSaved] = useStateA(false);
  const [vista, setVista] = useStateA("general");
  const save = () => {
    // Los envíos se editan en Descuentos → Envíos: no pisarlos con la copia
    // que quedó en este formulario al abrirlo.
    const { envio, ...resto } = form;
    store.setConfig((prev) => ({ ...prev, ...resto }));
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };
  const update = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  return (
    <div>
      <div className="admin-head">
        <div>
          <h1>Configuración</h1>
          <div className="sub">{vista === "general" ? "Datos generales del sitio." : "Cómo cobra la tienda, cómo despacha con Andreani y cómo avisa por mail."}</div>
        </div>
      </div>
      <div className="chip-row" style={{ marginBottom: 18 }}>
        <button className={"chip" + (vista === "general" ? " is-active" : "")} onClick={() => setVista("general")}>General</button>
        <button className={"chip" + (vista === "cobros" ? " is-active" : "")} onClick={() => setVista("cobros")}>Cobros y envíos</button>
      </div>
      {vista === "cobros" ? <CobrosYEnvios store={store} form={form} update={update} save={save} saved={saved}/> : <>
      <div className="panel">
        <div className="panel-body">
          <div className="field">
            <label>Número de WhatsApp (formato internacional, sin +)</label>
            <input type="text" value={form.whatsapp} onChange={(e) => update("whatsapp", e.target.value)} placeholder="5492615509004"/>
          </div>
          <div className="field">
            <label>WhatsApp para mostrar al público</label>
            <input type="text" value={form.whatsappDisplay} onChange={(e) => update("whatsappDisplay", e.target.value)}/>
          </div>
          <div className="field">
            <label>Dirección</label>
            <input type="text" value={form.address} onChange={(e) => update("address", e.target.value)}/>
          </div>
          <div className="field-row">
            <div className="field">
              <label>Instagram (usuario, sin @)</label>
              <input type="text" value={form.instagram} onChange={(e) => update("instagram", e.target.value)}/>
            </div>
            <div className="field">
              <label>Sitio web</label>
              <input type="text" value={form.website} onChange={(e) => update("website", e.target.value)}/>
            </div>
          </div>
          <button className="btn-primary" onClick={save}>{saved ? "✓ Guardado" : "Guardar cambios"}</button>
        </div>
      </div>

      <div className="spacer-md"></div>

      {/* Disponibilidad en la web — apagado hasta que el inventario esté al día */}
      <div className="panel">
        <div className="panel-head"><h3>Mostrar disponibilidad en la web</h3></div>
        <div className="panel-body">
          <p style={{fontSize: 13, color: "var(--ink-3)", margin: "0 0 14px"}}>
            Con esto encendido, la web avisa <strong>“últimas N unidades”</strong> cuando quedan
            pocas y muestra <strong>“sin stock”</strong> (sin poder comprar) cuando el sistema de
            stock marca cero. Los números salen de la plataforma de stock.
            <br/><br/>
            <strong>Encendelo sólo cuando el inventario esté al día:</strong> si un producto figura
            en cero por falta de carga, la web lo va a mostrar agotado y se pierde la venta.
            Mientras está apagado, la tienda funciona como siempre y se puede comprar todo.
          </p>
          <label style={{display: "flex", alignItems: "center", gap: 10, cursor: "pointer", fontSize: 13, fontWeight: 700}}>
            <input
              type="checkbox"
              checked={!!form.mostrarStockWeb}
              onChange={(e) => { const v = e.target.checked; update("mostrarStockWeb", v); store.setConfig((prev) => ({ ...prev, mostrarStockWeb: v })); }}
              style={{cursor: "pointer"}}
            />
            {form.mostrarStockWeb ? "Encendido: la web muestra la disponibilidad" : "Apagado: la web no muestra disponibilidad"}
          </label>
        </div>
      </div>

      <div className="spacer-md"></div>

      <div className="panel">
        <div className="panel-head"><h3>Restablecer datos</h3></div>
        <div className="panel-body">
          <p style={{fontSize: 13, color: "var(--ink-3)", margin: "0 0 14px"}}>Volver a los datos originales del catálogo y banners (no afecta pedidos). <strong>Descarta TODOS los precios, textos y productos cargados desde entonces</strong>, en la tienda y en todas las sesiones abiertas.</p>
          <button className="btn-ghost btn-danger" onClick={() => {
            const r = prompt("Esto reemplaza el catálogo entero por el de fábrica y no se puede deshacer.\nEscribí RESTABLECER para confirmar:");
            if ((r || "").trim().toUpperCase() === "RESTABLECER") {
              store.setProducts(() => window.SS_PRODUCTS);
              store.setBanners(() => window.SS_DEFAULT_BANNERS);
              store.setConfig(() => window.SS_DEFAULT_CONFIG);
              alert("Datos restablecidos.");
            } else if (r !== null) {
              alert("Cancelado: no se escribió RESTABLECER.");
            }
          }}>Restablecer catálogo y banners</button>
        </div>
      </div>
      </>}
    </div>
  );
}

// =====================================================================
// DESCUENTOS = códigos + envíos
// =====================================================================
function AdminDescuentos({ store }) {
  const [vista, setVista] = useStateA("codigos");
  return (
    <div>
      <div className="chip-row" style={{ marginBottom: 18 }}>
        <button className={"chip" + (vista === "codigos" ? " is-active" : "")} onClick={() => setVista("codigos")}>Códigos de descuento</button>
        <button className={"chip" + (vista === "envios" ? " is-active" : "")} onClick={() => setVista("envios")}>Envíos</button>
      </div>
      {vista === "codigos" ? <AdminDiscountCodes store={store}/> : <AdminEnvios store={store}/>}
    </div>
  );
}

// Montos de envío gratis y costos de envío de la tienda. Se guardan en
// ss_store.config.envio; la tienda y los remitos los leen con envioDe().
// Peso (g) y medidas (cm) de cada presentación, para despachar con Andreani.
const CAMPOS_BULTO = ["pesoG", "altoCm", "anchoCm", "largoCm"];

function AdminEnvios({ store }) {
  const puedeEditar = store.can("descuentos.editar");
  const actual = envioDe(store.config);
  const aForm = (e) => ({
    gratisSucursalDesde:  String(e.gratisSucursalDesde),
    gratisDomicilioDesde: String(e.gratisDomicilioDesde),
    costoSucursal:        String(e.costoSucursal),
    zonas: e.zonas.map((z) => ({ ...z, costo: String(z.costo), cps: (z.cps || []).join(", ") })),
  });
  const [form, setForm] = useStateA(() => aForm(actual));
  const [estado, setEstado] = useStateA(""); // "" | "guardado" | mensaje de error
  const original = JSON.stringify(aForm(actual));
  const cambiado = JSON.stringify(form) !== original;

  const update = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setEstado(""); };
  const updateZona = (i, k, v) => {
    setForm((f) => ({ ...f, zonas: f.zonas.map((z, j) => j === i ? { ...z, [k]: v } : z) }));
    setEstado("");
  };
  const quitarZona = (i) => {
    const z = form.zonas[i];
    if (!confirm(`¿Quitar la zona "${z.label || "sin nombre"}"?`)) return;
    setForm((f) => ({ ...f, zonas: f.zonas.filter((_, j) => j !== i) }));
    setEstado("");
  };
  const agregarZona = () => {
    // La nueva va antes de "Resto de la provincia / país", que queda siempre al final.
    setForm((f) => {
      const nueva = { id: "z-" + Date.now().toString(36), label: "", costo: "", cps: "" };
      const iOtra = f.zonas.findIndex((z) => z.id === "otra");
      const zonas = [...f.zonas];
      zonas.splice(iOtra >= 0 ? iOtra : zonas.length, 0, nueva);
      return { ...f, zonas };
    });
    setEstado("");
  };

  const monto = (v) => { const n = Number(String(v).replace(/[^\d]/g, "")); return String(v).trim() !== "" && Number.isFinite(n) ? n : null; };
  const guardar = () => {
    const gs = monto(form.gratisSucursalDesde), gd = monto(form.gratisDomicilioDesde), cs = monto(form.costoSucursal);
    if (gs == null || gd == null || cs == null) { setEstado("Completá los tres montos generales."); return; }
    const zonas = [];
    for (const z of form.zonas) {
      const label = (z.label || "").trim(), costo = monto(z.costo);
      if (!label) { setEstado("Hay una zona sin nombre."); return; }
      if (costo == null) { setEstado(`Falta el costo de "${label}".`); return; }
      // Los CP se escriben separados por coma o espacio; quedan los de 4 números, sin repetir.
      const cps = z.id === "otra" ? [] : [...new Set(String(z.cps || "").match(/\d{4}/g) || [])];
      zonas.push({ id: z.id, label, costo, cps });
    }
    const envio = { gratisSucursalDesde: gs, gratisDomicilioDesde: gd, costoSucursal: cs, zonas };
    store.setConfig((prev) => ({ ...prev, envio }));
    setForm(aForm(envio));
    setEstado("guardado");
  };
  const descartar = () => { setForm(aForm(actual)); setEstado(""); };

  const inputMonto = (valor, onChange) => (
    <div style={{ position: "relative" }}>
      <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--ink-3)", fontSize: 13, pointerEvents: "none" }}>$</span>
      <input type="text" inputMode="numeric" value={valor === "" ? "" : Number(valor).toLocaleString("es-AR")} disabled={!puedeEditar}
        onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, ""))}
        style={{ paddingLeft: 24 }} className="mono"/>
    </div>
  );

  return (
    <div>
      <div className="admin-head">
        <div>
          <h1>Envíos</h1>
          <div className="sub">Desde qué monto el envío es gratis y cuánto cuesta cada tipo de envío. Los cambios se ven en la tienda apenas se guardan.</div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head"><h3>Envío gratis</h3></div>
        <div className="panel-body">
          <div className="field-row">
            <div className="field">
              <label>Sucursal Andreani gratis desde</label>
              {inputMonto(form.gratisSucursalDesde, (v) => update("gratisSucursalDesde", v))}
            </div>
            <div className="field">
              <label>A domicilio gratis desde</label>
              {inputMonto(form.gratisDomicilioDesde, (v) => update("gratisDomicilioDesde", v))}
            </div>
          </div>
          <p style={{ fontSize: 12, color: "var(--ink-3)", margin: 0, lineHeight: 1.5 }}>
            Se compara con el subtotal del carrito. Los perfiles Mayorista y Distribuidor siguen con envío gratis
            a sucursal siempre, y los códigos de descuento marcados con “Envío” lo siguen haciendo gratis a cualquier monto.
          </p>
        </div>
      </div>

      <div className="spacer-md"></div>

      <div className="panel">
        <div className="panel-head"><h3>Costos de envío</h3></div>
        <div className="panel-body">
          <div className="field" style={{ maxWidth: 280 }}>
            <label>Sucursal Andreani (todo el país)</label>
            {inputMonto(form.costoSucursal, (v) => update("costoSucursal", v))}
          </div>
          <label style={{ display: "block", fontSize: 12, fontWeight: 700, margin: "18px 0 8px" }}>A domicilio, por zona</label>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr><th>Zona</th><th style={{ width: 210 }}>Códigos postales</th><th style={{ width: 160 }}>Costo</th>{puedeEditar && <th style={{ width: 90 }}></th>}</tr>
              </thead>
              <tbody>
                {form.zonas.map((z, i) => (
                  <tr key={z.id}>
                    <td>
                      <input type="text" value={z.label} disabled={!puedeEditar} placeholder="Nombre de la zona"
                        onChange={(e) => updateZona(i, "label", e.target.value)} style={{ width: "100%" }}/>
                    </td>
                    <td>
                      {z.id === "otra"
                        ? <span style={{ fontSize: 12, color: "var(--ink-3)" }}>Los que no están en otra zona</span>
                        : <input type="text" inputMode="numeric" value={z.cps} disabled={!puedeEditar} placeholder="Ej. 5500, 5502"
                            onChange={(e) => updateZona(i, "cps", e.target.value)} style={{ width: "100%" }} className="mono"/>}
                    </td>
                    <td>{inputMonto(z.costo, (v) => updateZona(i, "costo", v))}</td>
                    {puedeEditar && (
                      <td>
                        <div className="tbl-actions">
                          {z.id === "otra"
                            ? <span style={{ fontSize: 11, color: "var(--ink-3)" }}>Fija</span>
                            : <button className="danger" onClick={() => quitarZona(i)}>Quitar</button>}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {puedeEditar && (
            <button className="btn-ghost" onClick={agregarZona} style={{ marginTop: 12 }}>
              <Icon.plus width="12" height="12"/> Agregar zona
            </button>
          )}
          <p style={{ fontSize: 12, color: "var(--ink-3)", margin: "12px 0 0", lineHeight: 1.5 }}>
            Con el código postal que escribe la clienta, la tienda elige la zona sola. Si un CP está en varias zonas
            (por ejemplo 5505, Carrodilla y Chacras), le deja elegir entre esas.
            “Resto de la provincia / país” no se puede quitar: es la que se usa cuando el CP no está en ninguna zona,
            y la que precarga el remito para envíos a domicilio.
          </p>
        </div>
      </div>

      {puedeEditar && (
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 18, flexWrap: "wrap" }}>
          <button className="btn-primary" onClick={guardar} disabled={!cambiado}>
            {estado === "guardado" && !cambiado ? "✓ Guardado" : "Guardar cambios"}
          </button>
          {cambiado && <button className="btn-ghost" onClick={descartar}>Descartar</button>}
          {estado && estado !== "guardado" && <span style={{ fontSize: 13, color: "#c0392b" }}>{estado}</span>}
        </div>
      )}

      <div className="spacer-md"></div>
      <PesosYMedidas store={store}/>
    </div>
  );
}

// Peso y medidas de todo el catálogo en una sola tabla, para no tener que abrir
// producto por producto. Guarda solo las celdas que cambiaron, sobre el catálogo
// fresco del servidor (setProducts con updater), así no pisa otra edición.
function PesosYMedidas({ store }) {
  const puedeEditar = store.can("productos.editar");
  const [cambios, setCambios] = useStateA({}); // "productId|presId" → { pesoG: "..." }
  const [soloFaltantes, setSoloFaltantes] = useStateA(false);
  const [estado, setEstado] = useStateA("");
  const filas = [];
  store.products.forEach((p) => (p.presentations || []).forEach((pr) => filas.push({ p, pr, key: p.id + "|" + pr.id })));
  const valor = (f, k) => { const c = cambios[f.key]; return c && k in c ? c[k] : (f.pr[k] ?? ""); };
  const faltan = filas.filter((f) => !(Number(valor(f, "pesoG")) > 0)).length;
  const visibles = soloFaltantes ? filas.filter((f) => !(Number(f.pr.pesoG) > 0) || cambios[f.key]) : filas;
  const hayCambios = Object.keys(cambios).length > 0;

  const editar = (key, k, v) => {
    setCambios((c) => ({ ...c, [key]: { ...(c[key] || {}), [k]: v.replace(/[^\d.,]/g, "").replace(",", ".") } }));
    setEstado("");
  };
  const guardar = () => {
    const aplicar = cambios;
    store.setProducts((prev) => prev.map((p) => {
      if (!(p.presentations || []).some((pr) => aplicar[p.id + "|" + pr.id])) return p;
      return { ...p, presentations: p.presentations.map((pr) => {
        const c = aplicar[p.id + "|" + pr.id];
        if (!c) return pr;
        const out = { ...pr };
        CAMPOS_BULTO.forEach((k) => { if (k in c) out[k] = c[k] === "" ? null : Number(c[k]); });
        return out;
      }) };
    }));
    setCambios({});
    setEstado("guardado");
  };

  return (
    <div className="panel">
      <div className="panel-head" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <h3>Peso y medidas de los productos</h3>
        <span style={{ fontSize: 12, color: faltan ? "#9a5a12" : "#2a7a47", fontWeight: 600 }}>
          {faltan ? `${faltan} de ${filas.length} presentaciones sin peso` : "Todas las presentaciones tienen peso"}
        </span>
      </div>
      <div className="panel-body">
        <p style={{ fontSize: 12, color: "var(--ink-3)", margin: "0 0 12px", lineHeight: 1.5 }}>
          Andreani los pide para cotizar y generar la etiqueta. Cargalos con el envase puesto, tal como se despacha:
          peso en gramos y medidas en centímetros. Las medidas son opcionales; el peso no.
        </p>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer", marginBottom: 12 }}>
          <input type="checkbox" checked={soloFaltantes} onChange={(e) => setSoloFaltantes(e.target.checked)} style={{ width: "auto" }}/>
          Mostrar solo las que no tienen peso
        </label>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr><th>Producto</th><th>Presentación</th><th style={{ width: 100 }}>Peso (g)</th><th style={{ width: 90 }}>Alto (cm)</th><th style={{ width: 90 }}>Ancho (cm)</th><th style={{ width: 90 }}>Largo (cm)</th></tr>
            </thead>
            <tbody>
              {visibles.map((f) => (
                <tr key={f.key}>
                  <td>{f.p.name}</td>
                  <td style={{ fontSize: 12, color: "var(--ink-2)" }}>{f.pr.label}</td>
                  {CAMPOS_BULTO.map((k) => (
                    <td key={k}>
                      <input type="text" inputMode="decimal" className="mono" value={valor(f, k)} disabled={!puedeEditar}
                        onChange={(e) => editar(f.key, k, e.target.value)}
                        style={{ width: "100%", borderColor: k === "pesoG" && !(Number(valor(f, k)) > 0) ? "#e8b77a" : undefined }}/>
                    </td>
                  ))}
                </tr>
              ))}
              {!visibles.length && (
                <tr><td colSpan="6" style={{ textAlign: "center", color: "var(--ink-3)", padding: 20 }}>No hay presentaciones sin peso.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {puedeEditar && (
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 14, flexWrap: "wrap" }}>
            <button className="btn-primary" onClick={guardar} disabled={!hayCambios}>
              {estado === "guardado" && !hayCambios ? "✓ Guardado" : "Guardar pesos y medidas"}
            </button>
            {hayCambios && <button className="btn-ghost" onClick={() => setCambios({})}>Descartar</button>}
          </div>
        )}
      </div>
    </div>
  );
}

// =====================================================================
// DISCOUNT CODES
// =====================================================================
function AdminDiscountCodes({ store }) {
  const [editing, setEditing] = useStateA(null);
  const puedeEditar = store.can("descuentos.editar"); // sin esto, solo consulta

  // Acá el tiempo no son eventos sino la vigencia de cada código: el período
  // deja los que estuvieron (o van a estar) vigentes en ese tramo. Un código
  // que arranca después, o que venció antes, no aparece. Los que no tienen
  // fechas valen siempre, así que entran en cualquier período.
  const { periodo, setPeriodo, bounds: periodoBounds, activo: periodoActivo, limpiar: limpiarPeriodo } = usePeriodo("todo");
  const periodoLabel = () => labelDePeriodo(periodo);
  const meses = useMemoA(() => mesesDePedidos(store.orders), [store.orders]);

  const codigos = useMemoA(() => {
    const list = store.discountCodes || [];
    if (!periodoBounds) return list;
    return list.filter((c) => {
      const desde = c.startsAt ? new Date(c.startsAt).getTime() : -Infinity;
      const hasta = c.expiresAt ? new Date(c.expiresAt).getTime() : Infinity;
      return desde <= periodoBounds.to && hasta >= periodoBounds.from;
    });
  }, [store.discountCodes, periodoBounds]);

  const toggleActive = (id) => {
    store.setDiscountCodes((prev) => prev.map((c) => c.id === id ? { ...c, active: !c.active } : c));
  };
  const remove = (id) => {
    if (confirm("¿Eliminar este código?")) store.setDiscountCodes((prev) => prev.filter((c) => c.id !== id));
  };

  const fmtDate = (d) => d ? new Date(d).toLocaleDateString("es-AR", { day: "2-digit", month: "short", year: "numeric" }) : "—";

  return (
    <div>
      <div className="admin-head">
        <div>
          <h1>Códigos de descuento</h1>
          <div className="sub">
            {store.discountCodes.length} código{store.discountCodes.length !== 1 ? "s" : ""} creado{store.discountCodes.length !== 1 ? "s" : ""}.
            {periodoActivo && <> Vigentes en {periodoLabel().toLowerCase()}: <strong>{codigos.length}</strong>.</>}
          </div>
        </div>
        {puedeEditar && (
          <button className="btn-primary" onClick={() => setEditing("__new")}><Icon.plus width="12" height="12"/> Nuevo código</button>
        )}
      </div>

      {store.discountCodes.length > 0 && (
        <div className="panel" style={{ marginBottom: 16 }}>
          <div className="panel-head" style={{ gap: 10 }}>
            <BarraFiltros
              activos={periodoActivo ? [periodoLabel()] : []}
              onLimpiar={limpiarPeriodo}
            >
              <FiltroPeriodo periodo={periodo} onChange={setPeriodo} meses={meses} defecto="todo" />
            </BarraFiltros>
            <span className="mono" style={{ fontSize: 12, color: "var(--ink-3)" }}>
              {periodoActivo ? `Vigentes en ${periodoLabel().toLowerCase()}` : "Todos los códigos"}
            </span>
          </div>
        </div>
      )}

      {codigos.length === 0 ? (
        <div className="panel" style={{padding: "60px 40px", textAlign: "center", color: "var(--ink-3)"}}>
          <p style={{margin: 0}}>{store.discountCodes.length === 0
            ? "Todavía no hay códigos de descuento. Creá el primero."
            : `Ningún código estuvo vigente en ${periodoLabel().toLowerCase()}.`}</p>
        </div>
      ) : (
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Código</th>
                <th>Descuento</th>
                <th>Envío</th>
                <th>Mín.</th>
                <th>Usos</th>
                <th>Vigencia</th>
                <th>Estado</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {codigos.map((c) => {
                const now = new Date();
                const expired = c.expiresAt && new Date(c.expiresAt) < now;
                const notStarted = c.startsAt && new Date(c.startsAt) > now;
                return (
                  <tr key={c.id}>
                    <td>
                      <span className="mono" style={{fontWeight: 700, letterSpacing: "0.08em"}}>{c.code}</span>
                      {c.description && <div style={{fontSize: 11, color: "var(--ink-3)"}}>{c.description}</div>}
                      {c.soloMinorista && <div style={{fontSize: 11, color: "var(--ink-3)"}}>Solo minorista · no acumulable</div>}
                    </td>
                    <td className="mono">
                      {c.type === "fixed" ? fmtPrice(c.value) : `${c.value}%`}
                    </td>
                    <td>{c.appliesToShipping ? <span style={{color:"#2a9d5c", fontWeight:600}}>✓ Sí</span> : "No"}</td>
                    <td className="mono" style={{fontSize:12}}>{c.minSubtotal ? fmtPrice(c.minSubtotal) : "—"}</td>
                    <td style={{fontSize:12}}>{c.usedCount || 0}{c.maxUses ? ` / ${c.maxUses}` : ""}</td>
                    <td style={{fontSize:11}}>
                      {c.startsAt ? <div>Desde: {fmtDate(c.startsAt)}</div> : null}
                      {c.expiresAt ? <div style={{color: expired ? "#c0392b" : "inherit"}}>Hasta: {fmtDate(c.expiresAt)}</div> : <div>Sin vencimiento</div>}
                      {notStarted && <div style={{color:"var(--primary)", fontSize:10, fontWeight:700}}>NO INICIADO</div>}
                      {expired && <div style={{color:"#c0392b", fontSize:10, fontWeight:700}}>VENCIDO</div>}
                    </td>
                    <td>
                      <div className={"switch" + (c.active ? " is-on" : "")} onClick={() => puedeEditar && toggleActive(c.id)}
                        style={puedeEditar ? undefined : { opacity: 0.5, cursor: "not-allowed" }}></div>
                    </td>
                    <td>
                      <div className="tbl-actions">
                        <button onClick={() => setEditing(c.id)}>{puedeEditar ? "Editar" : "Ver"}</button>
                        {puedeEditar && <button className="danger" onClick={() => remove(c.id)}>Eliminar</button>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <DiscountCodeEditor
          store={store}
          codeId={editing === "__new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function DiscountCodeEditor({ store, codeId, onClose }) {
  const existing = codeId ? store.discountCodes.find((c) => c.id === codeId) : null;
  const [form, setForm] = useStateA(() => existing ? {
    ...existing,
    maxUses: existing.maxUses != null ? String(existing.maxUses) : "",
    minSubtotal: existing.minSubtotal ?? 0,
    startsAt: existing.startsAt || "",
    expiresAt: existing.expiresAt || "",
  } : {
    id: "dc_" + Date.now().toString(36),
    code: "",
    description: "",
    type: "percentage",
    value: 10,
    appliesToShipping: false,
    soloMinorista: true,
    minSubtotal: 0,
    maxUses: "",
    usedCount: 0,
    active: true,
    startsAt: "",
    expiresAt: "",
  });
  const update = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const save = () => {
    if (!form.code.trim()) { alert("El código no puede estar vacío"); return; }
    const cleaned = {
      ...form,
      code: form.code.trim().toUpperCase(),
      value: Number(form.value) || 0,
      minSubtotal: Number(form.minSubtotal) || 0,
      maxUses: form.maxUses === "" || form.maxUses == null ? null : Number(form.maxUses),
    };
    if (existing) {
      // Los usos los cuenta la base al guardarse cada pedido: se conserva el
      // valor del servidor, no el que había cuando se abrió este formulario.
      store.setDiscountCodes((prev) => prev.map((c) => c.id === codeId ? { ...cleaned, usedCount: c.usedCount || 0 } : c));
    } else {
      store.setDiscountCodes((prev) => [...prev, cleaned]);
    }
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" style={{maxWidth: 560}} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{existing ? "Editar código" : "Nuevo código de descuento"}</h3>
          <button className="icon-btn" onClick={onClose}><Icon.close width="18" height="18"/></button>
        </div>
        <div className="modal-body">
          <div className="field-row">
            <div className="field">
              <label>Código</label>
              <input type="text" value={form.code} onChange={(e) => update("code", e.target.value.toUpperCase())}
                placeholder="Ej. SETAS20" style={{fontFamily: "var(--mono)", fontWeight: 700, letterSpacing: "0.08em"}}/>
            </div>
            <div className="field">
              <label>Descripción interna</label>
              <input type="text" value={form.description} onChange={(e) => update("description", e.target.value)}
                placeholder="Ej. Promo Mayo 2026"/>
            </div>
          </div>

          <div className="field-row">
            <div className="field">
              <label>Tipo de descuento</label>
              <div className="toggle-row">
                <button className={"toggle-opt" + (form.type === "percentage" ? " is-active" : "")} onClick={() => update("type", "percentage")}>Porcentaje (%)</button>
                <button className={"toggle-opt" + (form.type === "fixed" ? " is-active" : "")} onClick={() => update("type", "fixed")}>Monto fijo ($)</button>
              </div>
            </div>
            <div className="field">
              <label>{form.type === "percentage" ? "Porcentaje de descuento" : "Monto de descuento (ARS)"}</label>
              <input type="number" value={form.value} onChange={(e) => update("value", e.target.value)}
                min="0" max={form.type === "percentage" ? "100" : undefined} placeholder={form.type === "percentage" ? "Ej. 20" : "Ej. 5000"}/>
            </div>
          </div>

          <div className="field-row">
            <div className="field">
              <label>Subtotal mínimo para aplicar (ARS)</label>
              <input type="number" value={form.minSubtotal} onChange={(e) => update("minSubtotal", e.target.value)}
                min="0" placeholder="0 = sin mínimo"/>
            </div>
            <div className="field">
              <label>Máximo de usos (vacío = ilimitado)</label>
              <input type="number" value={form.maxUses} onChange={(e) => update("maxUses", e.target.value)}
                min="1" placeholder="Ilimitado"/>
            </div>
          </div>

          <div className="field-row">
            <div className="field">
              <label>Fecha de inicio (opcional)</label>
              <input type="date" value={form.startsAt} onChange={(e) => update("startsAt", e.target.value)}/>
            </div>
            <div className="field">
              <label>Fecha de vencimiento (opcional)</label>
              <input type="date" value={form.expiresAt} onChange={(e) => update("expiresAt", e.target.value)}/>
            </div>
          </div>

          <div className="field" style={{display:"flex", alignItems:"center", gap: 12}}>
            <div className={"switch" + (form.appliesToShipping ? " is-on" : "")} onClick={() => update("appliesToShipping", !form.appliesToShipping)}></div>
            <label style={{margin:0}}>También descuenta / libera el costo de envío</label>
          </div>

          <div className="field" style={{display:"flex", alignItems:"flex-start", gap: 12}}>
            <div className={"switch" + (form.soloMinorista ? " is-on" : "")} onClick={() => update("soloMinorista", !form.soloMinorista)} style={{flex:"none"}}></div>
            <label style={{margin:0}}>
              Solo precio minorista, no acumulable con otras promociones
              <span style={{display:"block", fontSize:12, fontWeight:400, color:"var(--ink-3)"}}>
                No vale con perfil mayorista o distribuidor, ni cuando el pedido ya tiene descuento por monto. Anula el descuento por pedir por WhatsApp.
              </span>
            </label>
          </div>

          <div className="field" style={{display:"flex", alignItems:"center", gap: 12}}>
            <div className={"switch" + (form.active ? " is-on" : "")} onClick={() => update("active", !form.active)}></div>
            <label style={{margin:0}}>Código activo</label>
          </div>

          {existing && (
            <div style={{padding: "10px 14px", background: "var(--bg-2)", borderRadius: "var(--radius)", fontSize: 12, color: "var(--ink-3)"}}>
              Usos registrados: <strong>{form.usedCount || 0}</strong>
              {form.maxUses ? ` de ${form.maxUses} máximos` : ""}
            </div>
          )}
        </div>
        <div className="modal-foot">
          <button className="btn-ghost" onClick={onClose}>{store.can("descuentos.editar") ? "Cancelar" : "Cerrar"}</button>
          {store.can("descuentos.editar") && <button className="btn-primary" onClick={save}>Guardar código</button>}
        </div>
      </div>
    </div>
  );
}

// =====================================================================
// ADMIN SHELL / ROUTER
// =====================================================================
// =====================================================================
// CUSTOMERS — helpers
// =====================================================================
// Normalizadores para deduplicar clientes cuyos datos se repiten con formato distinto:
// DNI → solo dígitos (ignora puntos/espacios); email → minúsculas sin espacios;
// nombre → sin tildes, minúsculas y espacios colapsados.
function normDni(s)   { return String(s == null ? "" : s).replace(/\D/g, ""); }
function normEmail(s) { return String(s == null ? "" : s).trim().toLowerCase(); }
function normName(s)  { return searchNormalize(String(s == null ? "" : s).trim().replace(/\s+/g, " ")); }

// Clave estable de un cliente: DNI si lo tiene, si no email, si no el nombre.
function customerKeyOf({ dni, email, name }) {
  const dniN = normDni(dni), emailN = normEmail(email);
  return dniN ? ("d:" + dniN) : emailN ? ("e:" + emailN) : ("n:" + normName(name));
}

// =====================================================================
// CRM — ficha ampliada del cliente
// Los clientes no viven en una tabla propia: cada dato de la ficha se replica en
// TODOS los pedidos del cliente (ver store.updateCustomerInfo). Agregar un campo
// acá lo hace visible en la ficha, el editor, los filtros y el export.
// =====================================================================
const CONDICIONES_IVA = ["Consumidor final", "Responsable inscripto", "Monotributista", "Exento", "IVA no alcanzado"];
const CATEGORIAS_CLIENTE = [
  { id: "",             label: "Sin clasificar" },
  { id: "minorista",    label: "Minorista" },
  { id: "mayorista",    label: "Mayorista" },
  { id: "distribuidor", label: "Distribuidor / Dietética" },
  { id: "revendedor",   label: "Revendedor" },
];
const categoriaLabel = (id) => (CATEGORIAS_CLIENTE.find((c) => c.id === id) || CATEGORIAS_CLIENTE[0]).label;
const SALDO_CLIENTE_LABEL = { todos: "Cualquier saldo", "con-saldo": "Con saldo pendiente", "sin-saldo": "Sin deuda", "con-credito": "Con crédito a favor" };
const ESTADO_CLIENTE_LABEL = { activos: "Activos", inactivos: "Inactivos", todos: "Activos e inactivos" };
const ETIQUETAS_SUGERIDAS = ["VIP", "Frecuente", "Moroso", "Mayorista", "Instagram", "Mercado Libre", "Recomendado", "No contactar"];
const CANALES_CLIENTE = ["", "Instagram", "WhatsApp", "Local", "Recomendado", "Mercado Libre", "Web", "Feria / evento"];

const normTags     = (v) => (Array.isArray(v) ? v.map((t) => String(t).trim()).filter(Boolean) : []);
const normNotasLog = (v) => (Array.isArray(v) ? v.filter((n) => n && n.texto) : []);
// Los campos de la ficha que NO viajan en el pedido original: se completan a mano
// desde el editor y quedan replicados en cada pedido del cliente.
const CRM_TEXT_FIELDS = ["razonSocial", "condIva", "provincia", "instagram", "cumple", "categoria", "canal"];

// Días transcurridos desde un timestamp (para "hace X días sin comprar").
const diasDesde = (ts) => Math.max(0, Math.floor((Date.now() - ts) / 86400000));
// Antigüedad de una deuda, contada desde la fecha del remito. Hasta 30 días se
// lee normal; de 31 a 60 en ámbar; más de 60 en rojo.
const colorDiasDeuda = (dias) => dias > 60 ? "#c0392b" : dias > 30 ? "#e8a317" : "var(--ink-2)";
const labelDias = (dias) => `${dias} día${dias !== 1 ? "s" : ""}`;
// El remito impago más viejo del cliente (null si no debe nada).
function deudaMasVieja(orders) {
  let ts = null;
  (orders || []).forEach((o) => {
    if (o.status === "anulado" || o.paymentStatus === "anulado") return;
    const paid = (o.payments || []).reduce((s, p) => s + (Number(p.monto) || 0), 0);
    if ((Number(o.total) || 0) - paid > 0.5 && (ts == null || o.ts < ts)) ts = o.ts;
  });
  return ts == null ? null : diasDesde(ts);
}
// Teléfono → número para el link de wa.me. Los contactos se cargan de mil formas
// ("261 555-1234", "+54 9 261…"): dejamos solo dígitos y anteponemos 549 si hace falta.
function waNumber(contacto) {
  const d = String(contacto || "").replace(/\D/g, "");
  if (d.length < 8) return "";
  if (d.startsWith("54")) return d;
  return "549" + d.replace(/^0/, "").replace(/^9/, "");
}
// Cumpleaños en formato YYYY-MM-DD → "12 de marzo" + si cae dentro de los próximos 30 días.
function cumpleInfo(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  const fecha = new Date(y, m - 1, d);
  if (isNaN(fecha)) return null;
  const hoy = new Date();
  let prox = new Date(hoy.getFullYear(), m - 1, d);
  if (prox < new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())) prox = new Date(hoy.getFullYear() + 1, m - 1, d);
  const faltan = Math.round((prox - new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())) / 86400000);
  return {
    label: fecha.toLocaleDateString("es-AR", { day: "numeric", month: "long" }),
    faltan, esHoy: faltan === 0, proximo: faltan <= 30, edad: hoy.getFullYear() - y,
  };
}

// Agrupa los pedidos por CLIENTE real con union-find: dos pedidos son del mismo cliente
// si comparten DNI, email o nombre (normalizados). El DNI une siempre; el email y el
// nombre unen salvo que los dos grupos ya tengan DNIs distintos (dos personas que
// comparten nombre/mail pero son distintas). Así, aunque un pedido traiga el DNI con
// puntos y otro solo el nombre, todos caen en el MISMO control de pagos.
function direccionEnPartes(pedidosRecientesPrimero) {
  const o = pedidosRecientesPrimero.find((x) => String(x.domicilio || "").trim() || String(x.calle || "").trim());
  return { calle: o?.calle || "", numero: o?.numero || "", pisoDepto: o?.pisoDepto || "" };
}

function groupCustomersFromOrders(orders) {
  // Solo pedidos vigentes y con al menos un dato identificatorio (los anulados y los
  // pedidos sin nombre/DNI/email no entran al control de pagos).
  // El consumo interno tampoco: no se le cobra a nadie, así que no genera saldo.
  const active = (orders || []).filter((o) => {
    if (o.status === "anulado" || o.paymentStatus === "anulado") return false;
    if (o.consumoInterno) return false;
    return normDni(o.dni) || normEmail(o.email) || normName(o.name);
  });

  const parent = active.map((_, i) => i);
  const dsets  = new Map(); // raíz → Set de DNIs normalizados presentes en el grupo
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  const union = (a, b) => {
    const ra = find(a), rb = find(b);
    if (ra === rb) return;
    parent[ra] = rb;
    const sa = dsets.get(ra), sb = dsets.get(rb);
    if (sa) { if (sb) { sa.forEach((d) => sb.add(d)); } else { dsets.set(rb, sa); } dsets.delete(ra); }
  };
  // ¿Unir a y b sin fusionar dos personas con DNIs distintos?
  const noDniConflict = (a, b) => {
    const sa = dsets.get(find(a)), sb = dsets.get(find(b));
    if (!sa || !sb || sa.size === 0 || sb.size === 0) return true;
    for (const d of sa) if (sb.has(d)) return true;
    return false;
  };

  const info = active.map((o) => ({ dni: normDni(o.dni), email: normEmail(o.email), name: normName(o.name) }));
  active.forEach((o, i) => { if (info[i].dni) dsets.set(i, new Set([info[i].dni])); });

  const indexBy = (getter) => {
    const m = new Map();
    active.forEach((o, i) => { const v = getter(i); if (v) { if (!m.has(v)) m.set(v, []); m.get(v).push(i); } });
    return m;
  };
  const byDni   = indexBy((i) => info[i].dni);
  const byEmail = indexBy((i) => info[i].email);
  const byName  = indexBy((i) => info[i].name);

  for (const arr of byDni.values())   for (let k = 1; k < arr.length; k++) union(arr[0], arr[k]);
  for (const arr of byEmail.values()) for (let k = 1; k < arr.length; k++) if (noDniConflict(arr[0], arr[k])) union(arr[0], arr[k]);
  for (const arr of byName.values())  for (let k = 1; k < arr.length; k++) if (noDniConflict(arr[0], arr[k])) union(arr[0], arr[k]);

  const groupsMap = new Map();
  active.forEach((o, i) => { const r = find(i); if (!groupsMap.has(r)) groupsMap.set(r, []); groupsMap.get(r).push(o); });

  const customers = [];
  for (const groupOrders of groupsMap.values()) {
    const sorted = [...groupOrders].sort((a, b) => b.ts - a.ts); // más reciente primero
    // Toma el dato más reciente NO vacío para cada campo (aunque el último pedido lo omita).
    const pick = (f) => { for (const o of sorted) { const v = o[f]; if (v != null && String(v).trim() !== "") return v; } return ""; };
    let totalSpent = 0, totalPaid = 0, totalPending = 0, totalSobrepago = 0, creditEarned = 0, creditSpent = 0;
    let firstOrder = groupOrders[0].ts, lastOrder = groupOrders[0].ts;
    for (const o of groupOrders) {
      const total = Number(o.total) || 0;
      const paid = (o.payments || []).reduce((s, p) => s + (Number(p.monto) || 0), 0);
      totalSpent += total; totalPaid += paid;
      // Deuda bruta = solo los pedidos que deben (sin compensar con los pagados
      // de más). El sobrepago se junta aparte, en totalSobrepago.
      totalPending += Math.max(total - paid, 0);
      totalSobrepago += Math.max(paid - total, 0);
      creditEarned += (o.creditNotes || []).reduce((s, nn) => s + (Number(nn.monto) || 0), 0);
      creditSpent  += (o.payments || []).reduce((s, p) => s + (p.esCredito ? (Number(p.monto) || 0) : 0), 0);
      creditSpent  += Number(o.creditApplied) || 0; // crédito descontado en remitos
      if (o.ts < firstOrder) firstOrder = o.ts;
      if (o.ts > lastOrder)  lastOrder = o.ts;
    }
    // El "Saldo pendiente" que se muestra es la deuda YA descontado lo pagado de
    // más: si un pedido quedó sobrepagado, ese excedente reduce lo que el
    // cliente debe en total. totalSobrepago se conserva aparte solo para
    // aclarar que ese descuento existió (se ve como "Pagado de más").
    totalPending = Math.max(totalPending - totalSobrepago, 0);
    const dni = pick("dni"), email = pick("email"), name = pick("name");
    const key = customerKeyOf({ dni, email, name });
    const ficha = {};
    CRM_TEXT_FIELDS.forEach((f) => { ficha[f] = pick(f); });
    customers.push({
      key, name, dni, email, ...ficha,
      contact: pick("contact"), domicilio: pick("domicilio"), city: pick("city"), postalCode: pick("postalCode"),
      // La dirección en partes viaja junta, del mismo pedido que dio el domicilio:
      // mezclar la calle de un pedido con el número de otro armaría una dirección falsa.
      ...direccionEnPartes(sorted),
      telefono: pick("telefono"),
      notasCliente: pick("notasCliente"),
      tags: normTags(pick("tags")),
      notasLog: normNotasLog(pick("notasLog")),
      // Un cliente sin el campo cargado se considera activo (retrocompatibilidad).
      activo: pick("clienteActivo") !== false,
      orderCount: groupOrders.length, totalSpent, totalPaid, totalPending, totalSobrepago,
      ticketPromedio: groupOrders.length ? totalSpent / groupOrders.length : 0,
      diasSinComprar: diasDesde(lastOrder),
      creditEarned, creditSpent, creditAvailable: Math.max(creditEarned - creditSpent, 0),
      firstOrder, lastOrder, orders: groupOrders,
    });
  }
  return customers.sort((a, b) => b.lastOrder - a.lastOrder);
}

/**
 * Los mismos clientes, recortados a un período: se quedan solo con los pedidos
 * que caen adentro y los totales (pedidos, comprado, pagado, saldo, ticket) se
 * recalculan con esos. Un cliente sin pedidos en el período no aparece.
 *
 * La ficha de un cliente NO usa esto: el saldo de una persona es su cuenta
 * entera, no la del recorte. Esto es para las listas y sus totales.
 */
function clientesEnPeriodo(customers, bounds) {
  if (!bounds) return customers || [];
  const out = [];
  (customers || []).forEach((c) => {
    const enRango = (c.orders || []).filter((o) => enPeriodo(o.ts, bounds));
    if (!enRango.length) return;
    let totalSpent = 0, totalPaid = 0, totalPending = 0, totalSobrepago = 0;
    let firstOrder = enRango[0].ts, lastOrder = enRango[0].ts;
    enRango.forEach((o) => {
      const total = Number(o.total) || 0;
      const paid = (o.payments || []).reduce((s, p) => s + (Number(p.monto) || 0), 0);
      totalSpent += total;
      totalPaid += paid;
      totalPending += Math.max(total - paid, 0);
      totalSobrepago += Math.max(paid - total, 0);
      if (o.ts < firstOrder) firstOrder = o.ts;
      if (o.ts > lastOrder) lastOrder = o.ts;
    });
    // Mismo criterio que groupCustomersFromOrders: lo pagado de más descuenta
    // la deuda total y se aclara aparte en totalSobrepago.
    totalPending = Math.max(totalPending - totalSobrepago, 0);
    out.push({
      ...c, orders: enRango, orderCount: enRango.length,
      totalSpent, totalPaid, totalPending, totalSobrepago,
      ticketPromedio: totalSpent / enRango.length,
      firstOrder, lastOrder, diasSinComprar: diasDesde(lastOrder),
    });
  });
  return out.sort((a, b) => b.lastOrder - a.lastOrder);
}

function exportCustomersAsExcel(customers, filename = "clientes.xls") {
  const esc = (v) => String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const fecha = (ts) => new Date(ts).toLocaleDateString("es-AR");
  // [título, valor, alineación]. Toda la ficha viaja al Excel: así el listado sirve
  // para etiquetas de envío, campañas de WhatsApp y control de cuenta corriente.
  const cols = [
    ["Nombre",          (c) => c.name || "—"],
    ["DNI / CUIT",      (c) => c.dni],
    ["Razón social",    (c) => c.razonSocial],
    ["Cond. IVA",       (c) => c.condIva],
    ["Categoría",       (c) => (c.categoria ? categoriaLabel(c.categoria) : "")],
    ["Etiquetas",       (c) => (c.tags || []).join(", ")],
    ["Estado",          (c) => (c.activo ? "Activo" : "Inactivo")],
    ["Email",           (c) => c.email],
    ["Contacto",        (c) => c.contact],
    ["Teléfono",        (c) => c.telefono],
    ["Instagram",       (c) => c.instagram],
    ["Cómo nos conoció",(c) => c.canal],
    ["Cumpleaños",      (c) => (cumpleInfo(c.cumple) ? cumpleInfo(c.cumple).label : "")],
    ["Domicilio",       (c) => c.domicilio],
    ["Localidad",       (c) => c.city],
    ["Provincia",       (c) => c.provincia],
    ["CP",              (c) => c.postalCode],
    ["Pedidos",         (c) => c.orderCount, "center"],
    ["Total comprado",  (c) => "$" + Math.round(c.totalSpent).toLocaleString("es-AR"), "right"],
    ["Ticket promedio", (c) => "$" + Math.round(c.ticketPromedio).toLocaleString("es-AR"), "right"],
    ["Pagado",          (c) => "$" + Math.round(c.totalPaid).toLocaleString("es-AR"), "right"],
    ["Saldo pendiente", (c) => "$" + Math.round(c.totalPending).toLocaleString("es-AR"), "right"],
    ["Crédito a favor", (c) => "$" + Math.round(c.creditAvailable).toLocaleString("es-AR"), "right"],
    ["Primera compra",  (c) => fecha(c.firstOrder)],
    ["Última compra",   (c) => fecha(c.lastOrder)],
    ["Días sin comprar",(c) => c.diasSinComprar, "center"],
    ["Observaciones",   (c) => c.notasCliente],
    ["Últimas notas",   (c) => [...(c.notasLog || [])].sort((a, b) => b.ts - a.ts).slice(0, 5)
                                 .map((n) => `[${fecha(n.ts)}] ${n.texto}`).join(" · ")],
  ];
  const headers = `<tr style="background:#ef7911;color:#fff;font-weight:700">${
    cols.map(([h]) => `<th style="border:1px solid #888;padding:6px 10px">${h}</th>`).join("")}</tr>`;
  const rows = customers.map((c) => `<tr>${
    cols.map(([, get, align]) =>
      `<td style="border:1px solid #bbb;padding:5px 10px${align ? ";text-align:" + align : ""}">${esc(get(c))}</td>`
    ).join("")}</tr>`).join("");

  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="UTF-8"/>
<!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet>
<x:Name>Clientes</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions>
</x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
</head><body><table style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:12px">
${headers}${rows}</table></body></html>`;
  const blob = new Blob(["﻿" + html], { type: "application/vnd.ms-excel" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// =====================================================================
// CLIENTES
// =====================================================================

// Separador de secciones dentro del editor, para que el formulario largo se lea.
function ClienteEditorSep({ children }) {
  return (
    <div style={{
      display: "flex", alignItems: "center", gap: 10, margin: "4px 0 16px",
      fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--ink-3)",
    }}>
      {children}
      <span style={{ flex: 1, height: 1, background: "var(--line-2)" }}/>
    </div>
  );
}

// Editor de la ficha de un cliente.
// Los clientes no son una tabla: se derivan de los pedidos. Por eso guardar acá
// reescribe los datos en TODOS los pedidos del cliente (ver store.updateCustomerInfo).
function ClienteEditor({ customer, store, onClose, onSaved }) {
  const [form, setForm] = useStateA({
    name: customer.name || "",
    dni: customer.dni || "",
    email: customer.email || "",
    contact: customer.contact || "",
    telefono: customer.telefono || "",
    // Un cliente cargado antes de separar la dirección tiene todo en `domicilio`:
    // arranca en "Calle" para que no se pierda y se pueda partir a mano.
    calle: customer.calle || (customer.numero ? "" : customer.domicilio || ""),
    numero: customer.numero || "",
    pisoDepto: customer.pisoDepto || "",
    city: customer.city || "",
    postalCode: customer.postalCode || "",
    notasCliente: customer.notasCliente || "",
    razonSocial: customer.razonSocial || "",
    condIva: customer.condIva || "",
    provincia: customer.provincia || "",
    instagram: customer.instagram || "",
    cumple: customer.cumple || "",
    categoria: customer.categoria || "",
    canal: customer.canal || "",
    activo: customer.activo !== false,
  });
  const [tags, setTags] = useStateA(() => normTags(customer.tags));
  const [tagInput, setTagInput] = useStateA("");
  const [saving, setSaving] = useStateA(false);
  const upd = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const addTag = (raw) => {
    const t = String(raw || "").trim().replace(/,+$/, "");
    if (!t) return;
    setTags((prev) => (prev.some((x) => x.toLowerCase() === t.toLowerCase()) ? prev : [...prev, t]));
    setTagInput("");
  };
  const removeTag = (t) => setTags((prev) => prev.filter((x) => x !== t));

  useEffectA(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  const cantidad = (customer.orders || []).length;

  const guardar = () => {
    if (!form.name.trim()) { alert("El nombre del cliente no puede quedar vacío."); return; }
    setSaving(true);
    const datos = {
      name: form.name.trim(),
      dni: form.dni.trim(),
      email: form.email.trim(),
      contact: form.contact.trim(),
      telefono: form.telefono.trim(),
      calle: form.calle.trim(),
      numero: form.numero.trim(),
      pisoDepto: form.pisoDepto.trim(),
      domicilio: armarDomicilio(form),
      city: form.city.trim(),
      postalCode: form.postalCode.trim(),
      notasCliente: form.notasCliente.trim(),
      razonSocial: form.razonSocial.trim(),
      condIva: form.condIva,
      provincia: form.provincia.trim(),
      // Guardamos el usuario de Instagram sin el arroba para poder armar el link.
      instagram: form.instagram.trim().replace(/^@+/, ""),
      cumple: form.cumple,
      categoria: form.categoria,
      canal: form.canal,
      tags,
      clienteActivo: !!form.activo,
    };
    store.updateCustomerInfo((customer.orders || []).map((o) => o.id), datos);
    setSaving(false);
    // Cambiar el DNI o el email cambia la clave con la que se agrupa al cliente:
    // avisamos hacia arriba para que la ficha abierta siga siendo la misma.
    onSaved && onSaved(customerKeyOf(datos));
    onClose();
  };

  return (
    <div className="modal-overlay">
      <div className="modal">
        <div className="modal-head">
          <h3>Editar cliente — {customer.name || "sin nombre"}</h3>
          <button className="icon-btn" onClick={onClose}><Icon.close width="18" height="18"/></button>
        </div>
        <div className="modal-body">
          <div style={{ marginBottom: 14, padding: "10px 12px", background: "var(--bg-2)", border: "1px solid var(--line-2)", borderRadius: 6, fontSize: 12, color: "var(--ink-3)", lineHeight: 1.5 }}>
            Los datos del cliente se guardan en sus pedidos. Al confirmar, se actualizan
            en <strong>{cantidad} pedido{cantidad !== 1 ? "s" : ""}</strong> y en sus remitos futuros.
          </div>

          <div className="field-row" style={{ gap: 10 }}>
            <div className="field" style={{ flex: 2 }}>
              <label>Nombre y apellido</label>
              <input type="text" value={form.name} onChange={(e) => upd("name", e.target.value)} placeholder="Nombre del cliente"/>
            </div>
            <div className="field">
              <label>DNI / CUIT</label>
              <input type="text" value={form.dni} onChange={(e) => upd("dni", e.target.value)} placeholder="Ej. 30.123.456"/>
            </div>
          </div>

          <div className="field-row" style={{ gap: 10 }}>
            <div className="field">
              <label>Email</label>
              <input type="email" value={form.email} onChange={(e) => upd("email", e.target.value)} placeholder="cliente@email.com"/>
            </div>
            <div className="field">
              <label>Teléfono / contacto</label>
              <input type="text" value={form.contact} onChange={(e) => upd("contact", e.target.value)} placeholder="Ej. 261 555-1234"/>
            </div>
          </div>

          <div className="field" style={{ maxWidth: "calc(50% - 5px)" }}>
            <label>Teléfono para envíos</label>
            <input type="tel" value={form.telefono} onChange={(e) => upd("telefono", e.target.value)} placeholder="Ej. 261 555-1234"/>
            {form.telefono.trim() && !telefonoValido(form.telefono) && (
              <div style={{ fontSize: 11, color: "#B33A2C", marginTop: 6 }}>Revisá el número: tiene que tener la característica.</div>
            )}
          </div>

          <div className="field-row-3" style={{ gap: 10, gridTemplateColumns: "2fr 1fr 1fr" }}>
            <div className="field">
              <label>Calle</label>
              <input type="text" value={form.calle} onChange={(e) => upd("calle", e.target.value)} placeholder="Ej. San Martín"/>
            </div>
            <div className="field">
              <label>Número</label>
              <input type="text" value={form.numero} onChange={(e) => upd("numero", e.target.value)} placeholder="1234"/>
            </div>
            <div className="field">
              <label>Piso / depto</label>
              <input type="text" value={form.pisoDepto} onChange={(e) => upd("pisoDepto", e.target.value)} placeholder="2° B"/>
            </div>
          </div>
          {!customer.calle && !customer.numero && customer.domicilio && (
            <div style={{ margin: "-8px 0 14px", fontSize: 11, color: "var(--ink-3)", lineHeight: 1.5 }}>
              El domicilio se había cargado en una sola línea ({customer.domicilio}). Separá calle y número para poder despachar con Andreani.
            </div>
          )}

          <div className="field-row-3" style={{ gap: 10 }}>
            <div className="field">
              <label>Localidad</label>
              <input type="text" value={form.city} onChange={(e) => upd("city", e.target.value)} placeholder="Ej. Godoy Cruz"/>
            </div>
            <div className="field">
              <label>Provincia</label>
              <select value={form.provincia} onChange={(e) => upd("provincia", e.target.value)}>
                <option value="">Sin especificar</option>
                {/* Una provincia cargada a mano antes de la lista se conserva como opción. */}
                {form.provincia && !PROVINCIAS_AR.includes(form.provincia) && <option value={form.provincia}>{form.provincia}</option>}
                {PROVINCIAS_AR.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Código postal</label>
              <input type="text" value={form.postalCode} onChange={(e) => upd("postalCode", e.target.value)} placeholder="5501"/>
            </div>
          </div>

          <ClienteEditorSep>Facturación</ClienteEditorSep>

          <div className="field-row" style={{ gap: 10 }}>
            <div className="field">
              <label>Razón social</label>
              <input type="text" value={form.razonSocial} onChange={(e) => upd("razonSocial", e.target.value)}
                placeholder="Si factura a nombre de una empresa"/>
            </div>
            <div className="field">
              <label>Condición frente al IVA</label>
              <select value={form.condIva} onChange={(e) => upd("condIva", e.target.value)}>
                <option value="">Sin especificar</option>
                {CONDICIONES_IVA.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>

          <ClienteEditorSep>Clasificación y seguimiento</ClienteEditorSep>

          <div className="field-row-3" style={{ gap: 10 }}>
            <div className="field">
              <label>Categoría</label>
              <select value={form.categoria} onChange={(e) => upd("categoria", e.target.value)}>
                {CATEGORIAS_CLIENTE.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Cómo nos conoció</label>
              <select value={form.canal} onChange={(e) => upd("canal", e.target.value)}>
                {CANALES_CLIENTE.map((c) => <option key={c} value={c}>{c || "Sin especificar"}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Cumpleaños</label>
              <input type="date" value={form.cumple} onChange={(e) => upd("cumple", e.target.value)}/>
            </div>
          </div>

          <div className="field-row" style={{ gap: 10 }}>
            <div className="field">
              <label>Instagram</label>
              <input type="text" value={form.instagram} onChange={(e) => upd("instagram", e.target.value)} placeholder="@usuario"/>
            </div>
            <div className="field">
              <label>Estado del cliente</label>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, textTransform: "none", letterSpacing: 0, cursor: "pointer", padding: "10px 0" }}>
                <input type="checkbox" checked={form.activo} onChange={(e) => upd("activo", e.target.checked)} style={{ width: "auto", cursor: "pointer" }}/>
                Activo (destildar para archivarlo sin borrar su historial)
              </label>
            </div>
          </div>

          <div className="field">
            <label>Etiquetas</label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8, minHeight: 24 }}>
              {tags.length === 0 && <span style={{ fontSize: 12, color: "var(--ink-3)" }}>Sin etiquetas.</span>}
              {tags.map((t) => (
                <span key={t} className="tag" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  {t}
                  <button type="button" onClick={() => removeTag(t)} title="Quitar etiqueta"
                    style={{ background: "none", border: 0, cursor: "pointer", color: "inherit", fontSize: 14, lineHeight: 1, padding: 0 }}>×</button>
                </span>
              ))}
            </div>
            <input type="text" value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addTag(tagInput); } }}
              onBlur={() => addTag(tagInput)}
              placeholder="Escribí una etiqueta y presioná Enter"/>
            <div className="chip-row" style={{ marginTop: 8 }}>
              {ETIQUETAS_SUGERIDAS.filter((s) => !tags.some((t) => t.toLowerCase() === s.toLowerCase())).map((s) => (
                <button key={s} type="button" className="chip" onClick={() => addTag(s)}>+ {s}</button>
              ))}
            </div>
          </div>

          <div className="field">
            <label>Observaciones fijas</label>
            <textarea rows="3" value={form.notasCliente} onChange={(e) => upd("notasCliente", e.target.value)}
              placeholder="Preferencias, condiciones de pago acordadas, cómo llegar, lo que necesites recordar…"
              style={{ resize: "vertical" }}/>
            <div style={{ fontSize: 11, color: "var(--ink-3)", marginTop: 6 }}>
              Se muestran siempre arriba de la ficha. Para el seguimiento del día a día usá la bitácora de notas.
            </div>
          </div>
        </div>
        <div className="modal-foot">
          <button className="btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="btn-primary" onClick={guardar} disabled={saving}>{saving ? "Guardando…" : "Guardar cambios"}</button>
        </div>
      </div>
    </div>
  );
}

// Bitácora de notas del cliente: cada nota queda fechada y firmada por quien la
// escribió. Se guarda al instante (sin pasar por el editor) porque es lo que más
// se usa en el mostrador: "avisar cuando llegue melena", "paga los viernes", etc.
function ClienteNotas({ customer, store }) {
  const [texto, setTexto] = useStateA("");
  const [guardando, setGuardando] = useStateA(false);
  const puedeEditar = store.can("clientes.editar");

  const notas = useMemoA(
    () => [...(customer.notasLog || [])].sort((a, b) => b.ts - a.ts),
    [customer.notasLog]
  );
  const persistir = (lista) => {
    setGuardando(true);
    store.updateCustomerInfo((customer.orders || []).map((o) => o.id), { notasLog: lista });
    setGuardando(false);
  };
  const agregar = () => {
    const t = texto.trim();
    if (!t) return;
    persistir([...(customer.notasLog || []), {
      id: "n" + Date.now() + Math.random().toString(36).slice(2, 6),
      ts: Date.now(), texto: t, autor: store.userEmail || "admin",
    }]);
    setTexto("");
  };
  const borrar = (id) => {
    if (!confirm("¿Eliminar esta nota?")) return;
    persistir((customer.notasLog || []).filter((n) => n.id !== id));
  };

  const fechaHora = (ts) => new Date(ts).toLocaleString("es-AR", {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  });

  return (
    <div style={{ marginBottom: 22 }}>
      <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--ink-3)", marginBottom: 8 }}>
        Bitácora de notas {notas.length > 0 && <span style={{ color: "var(--primary)" }}>({notas.length})</span>}
      </div>

      {puedeEditar && (
        <div style={{ display: "flex", gap: 8, alignItems: "flex-start", marginBottom: 10 }}>
          <textarea
            rows="2" value={texto} onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); agregar(); } }}
            placeholder="Agregar una nota: acuerdos, reclamos, preferencias, seguimiento…"
            style={{
              flex: 1, resize: "vertical", padding: "9px 12px", fontSize: 13, fontFamily: "inherit",
              border: "1px solid var(--line-2)", borderRadius: 6, background: "var(--bg-1)", color: "var(--ink-1)",
            }}/>
          <button className="btn-primary" style={{ fontSize: 12, padding: "10px 16px", flexShrink: 0 }}
            onClick={agregar} disabled={!texto.trim() || guardando}>
            Agregar nota
          </button>
        </div>
      )}

      {notas.length === 0 ? (
        <div style={{ fontSize: 12, color: "var(--ink-3)", padding: "6px 0" }}>
          Todavía no hay notas para este cliente.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {notas.map((n) => (
            <div key={n.id} style={{
              display: "flex", gap: 12, alignItems: "flex-start", padding: "9px 12px",
              background: "var(--bg-2)", border: "1px solid var(--line-2)", borderRadius: 6,
            }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, color: "var(--ink-1)", whiteSpace: "pre-wrap", lineHeight: 1.5 }}>{n.texto}</div>
                <div style={{ fontSize: 11, color: "var(--ink-3)", marginTop: 4 }}>
                  {fechaHora(n.ts)}{n.autor ? " · " + n.autor : ""}
                </div>
              </div>
              {puedeEditar && (
                <button onClick={() => borrar(n.id)} title="Eliminar nota"
                  style={{ background: "none", border: 0, cursor: "pointer", color: "var(--ink-3)", fontSize: 16, lineHeight: 1, padding: 2, flexShrink: 0 }}>×</button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Ficha completa de un cliente: datos, resumen de su estado de cuenta e historial
// de pedidos con el detalle de cada remito.
function ClienteDetail({ customer, store, onClose, onKeyChange }) {
  const [editing, setEditing] = useStateA(false);
  const [remitoOrderId, setRemitoOrderId] = useStateA(null);

  const puedeEditar   = store.can("clientes.editar");
  const puedeVerRemito = store.can("pedidos.ver");
  const puedeEditarRemito = store.can("pedidos.editar");

  const orders = useMemoA(() => [...(customer.orders || [])].sort((a, b) => b.ts - a.ts), [customer.orders]);
  const pagFicha = usePaginado(orders, customer.key || "");
  const remitoOrder = remitoOrderId ? store.orders.find((o) => o.id === remitoOrderId) : null;

  // Qué compra este cliente: top 5 productos por unidades, sumando todos sus pedidos.
  const topProductos = useMemoA(() => {
    const acc = new Map();
    (customer.orders || []).forEach((o) => (o.items || []).forEach((i) => {
      const nombre = [i.productName || i.name || i.title, i.presLabel].filter(Boolean).join(" · ") || "Sin nombre";
      const prev = acc.get(nombre) || { nombre, qty: 0, monto: 0 };
      prev.qty += Number(i.qty) || 0;
      prev.monto += (Number(i.price) || 0) * (Number(i.qty) || 0);
      acc.set(nombre, prev);
    }));
    return [...acc.values()].sort((a, b) => b.qty - a.qty).slice(0, 5);
  }, [customer.orders]);

  const cumple = cumpleInfo(customer.cumple);
  const statusColorMap = { pagado: "#2a9d5c", parcial: "#e8a317", pendiente: "#c0392b", "cuenta-corriente": "#1c6cae", anulado: "var(--ink-3)" };
  const fechaCorta = (ts) => new Date(ts).toLocaleDateString("es-AR", { day: "2-digit", month: "short", year: "numeric" });

  return (
    <div className="panel" style={{ marginTop: 16 }}>
      <div style={{ padding: 24 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, marginBottom: 18 }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <h3 style={{ fontFamily: "var(--display)", fontSize: 24, fontWeight: 500, margin: 0 }}>{customer.name || "Sin nombre"}</h3>
              {customer.categoria && <span className="tag green">{categoriaLabel(customer.categoria)}</span>}
              {!customer.activo && <span className="tag red">Inactivo</span>}
              {customer.totalPending > 0 && <span className="tag amber">Debe {fmtPrice(customer.totalPending)}</span>}
            </div>
            {customer.tags.length > 0 && (
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                {customer.tags.map((t) => <span key={t} className="tag">{t}</span>)}
              </div>
            )}
            <div style={{ fontSize: 12, color: "var(--ink-3)", marginTop: 8, lineHeight: 1.6 }}>
              {customer.dni && <span>DNI {customer.dni} · </span>}
              {customer.email && <span>{customer.email} · </span>}
              {customer.contact && <span>{customer.contact}</span>}
              {customer.instagram && (
                <span> · <a href={`https://instagram.com/${customer.instagram}`} target="_blank" rel="noreferrer"
                  style={{ color: "var(--primary)" }}>@{customer.instagram}</a></span>
              )}
              {(customer.razonSocial || customer.condIva) && (
                <div>🧾 {[customer.razonSocial, customer.condIva].filter(Boolean).join(" · ")}</div>
              )}
              {(customer.domicilio || customer.city || customer.provincia) && (
                <div>📍 {unirDomicilio(customer.domicilio, customer.city, customer.provincia, customer.postalCode)}</div>
              )}
              {cumple && (
                <div>
                  🎂 {cumple.label} ({cumple.edad} años)
                  {cumple.esHoy
                    ? <strong style={{ color: "var(--primary)" }}> — ¡es hoy!</strong>
                    : cumple.proximo ? <span style={{ color: "var(--primary)" }}> — en {cumple.faltan} días</span> : null}
                </div>
              )}
              <div>
                Cliente desde {fechaCorta(customer.firstOrder)} · última compra {fechaCorta(customer.lastOrder)}
                {" "}({customer.diasSinComprar === 0 ? "hoy" : `hace ${customer.diasSinComprar} días`})
                {customer.canal && <span> · llegó por {customer.canal}</span>}
              </div>
            </div>
            {customer.notasCliente && (
              <div style={{ marginTop: 10, padding: "8px 12px", background: "var(--bg-2)", borderLeft: "3px solid var(--primary)", borderRadius: 4, fontSize: 12, color: "var(--ink-2)", maxWidth: 560, whiteSpace: "pre-wrap" }}>
                {customer.notasCliente}
              </div>
            )}
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexShrink: 0 }}>
            {waNumber(customer.contact) && (
              <a className="btn-ghost" style={{ fontSize: 12, padding: "8px 14px" }} title="Escribirle por WhatsApp"
                href={`https://wa.me/${waNumber(customer.contact)}`} target="_blank" rel="noreferrer">WhatsApp</a>
            )}
            {customer.email && (
              <a className="btn-ghost" style={{ fontSize: 12, padding: "8px 14px" }} title="Enviarle un mail"
                href={`mailto:${customer.email}`}>Email</a>
            )}
            {puedeEditar && (
              <button className="btn-primary" style={{ fontSize: 12, padding: "8px 14px" }} onClick={() => setEditing(true)}>
                Editar datos
              </button>
            )}
            <button className="icon-btn" onClick={onClose} title="Cerrar ficha"><Icon.close width="16" height="16"/></button>
          </div>
        </div>

        {/* Resumen del estado de cuenta */}
        <div style={{
          display: "grid",
          gridTemplateColumns: `repeat(${5 + (customer.creditAvailable > 0 ? 1 : 0)}, minmax(0, 1fr))`,
          gap: 12, padding: "14px 16px", background: "var(--bg-2)", borderRadius: 8, marginBottom: 18,
        }}>
          <CCStat label="Pedidos" value={String(customer.orderCount)}/>
          <CCStat label="Total comprado" value={fmtPrice(customer.totalSpent)}/>
          <CCStat label="Ticket promedio" value={fmtPrice(customer.ticketPromedio)}/>
          <CCStat label="Total pagado" value={fmtPrice(customer.totalPaid)} color="#2a9d5c"/>
          <CCStat label="Saldo pendiente" value={fmtPrice(customer.totalPending)} color={customer.totalPending > 0 ? "#c0392b" : "#2a9d5c"}/>
          {customer.creditAvailable > 0 && <CCStat label="Crédito a favor" value={fmtPrice(customer.creditAvailable)} color="#1c6cae"/>}
        </div>

        {/* Bitácora de notas */}
        <ClienteNotas customer={customer} store={store}/>

        {/* Qué compra habitualmente */}
        {topProductos.length > 0 && (
          <div style={{ marginBottom: 22 }}>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--ink-3)", marginBottom: 8 }}>
              Lo que más compra
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {topProductos.map((p) => (
                <div key={p.nombre} style={{
                  padding: "7px 12px", background: "var(--bg-2)", border: "1px solid var(--line-2)",
                  borderRadius: 6, fontSize: 12, color: "var(--ink-2)",
                }}>
                  <strong>{p.nombre}</strong>
                  <span style={{ color: "var(--ink-3)" }}> · {p.qty} u. · {fmtPrice(p.monto)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Historial de pedidos */}
        <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--ink-3)", marginBottom: 8 }}>
          Historial de compras
        </div>
        {orders.length === 0 ? (
          <div style={{ padding: 30, textAlign: "center", color: "var(--ink-3)", fontSize: 13 }}>Este cliente no tiene pedidos.</div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Fecha</th><th>Remito</th><th>Items</th>
                  <th style={{ textAlign: "right" }}>Total</th>
                  <th style={{ textAlign: "right" }}>Pagado</th>
                  <th style={{ textAlign: "right" }}>Saldo</th>
                  <th>Pedido</th><th>Pago</th><th></th>
                </tr>
              </thead>
              <tbody>
                {pagFicha.visibles.map((o) => {
                  const total = Number(o.total) || 0;
                  const paid = (o.payments || []).reduce((s, p) => s + (Number(p.monto) || 0), 0);
                  const saldo = total - paid;
                  const pago = o.paymentStatus || (saldo <= 0 ? "pagado" : paid > 0 ? "parcial" : "pendiente");
                  return (
                    <tr key={o.id}>
                      <td style={{ fontSize: 12 }}>{fechaCorta(o.ts)}</td>
                      <td className="mono" style={{ fontSize: 11 }}>{o.remito?.numero || o.id}</td>
                      <td style={{ fontSize: 12 }}>
                        {(o.items || []).length} línea{(o.items || []).length !== 1 ? "s" : ""} / {(o.items || []).reduce((s, i) => s + (Number(i.qty) || 0), 0)} u.
                      </td>
                      <td className="mono" style={{ textAlign: "right" }}>{fmtPrice(total)}</td>
                      <td className="mono" style={{ textAlign: "right", color: "#2a9d5c" }}>{fmtPrice(paid)}</td>
                      <td className="mono" style={{ textAlign: "right", fontWeight: saldo > 0 ? 700 : 400, color: saldo > 0 ? "#c0392b" : "var(--ink-3)" }}>{fmtPrice(saldo)}</td>
                      <td><span style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: o.status === "anulado" ? "#c0392b" : o.status === "entregado" ? "#2a7a47" : o.status === "preparacion" ? PREP_COLOR.fg : "var(--ink-2)" }}>{estadoLabel(o.status)}</span></td>
                      <td><span style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: statusColorMap[pago] || "var(--ink-3)" }}>{pago === "cuenta-corriente" ? "cta. corriente" : pago}</span></td>
                      <td>
                        {puedeVerRemito && (
                          <div className="tbl-actions">
                            <button onClick={() => setRemitoOrderId(o.id)}>Ver remito</button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
              <Paginador pag={pagFicha}/>
          </div>
        )}
      </div>

      {editing && <ClienteEditor customer={customer} store={store} onSaved={onKeyChange} onClose={() => setEditing(false)}/>}
      {remitoOrder && (
        <RemitoModal
          store={store}
          order={remitoOrder}
          readOnly={remitoOrder.status === "entregado" || remitoOrder.status === "anulado" || !puedeEditarRemito}
          onClose={() => setRemitoOrderId(null)}
        />
      )}
    </div>
  );
}

function AdminClientes({ store }) {
  const [search, setSearch] = useStateA("");
  const [selectedKeys, setSelectedKeys] = useStateA(() => new Set());
  const [detailKey, setDetailKey] = useStateA(null); // cliente con la ficha abierta
  const [editKey, setEditKey] = useStateA(null);     // cliente con el editor abierto
  const puedeEditar = store.can("clientes.editar");

  const [fCategoria, setFCategoria] = useStateA("todas");
  const [fTag, setFTag] = useStateA("todas");
  const [fSaldo, setFSaldo] = useStateA("todos");   // todos | con-saldo | sin-saldo | con-credito
  const [fEstado, setFEstado] = useStateA("activos"); // activos | inactivos | todos
  const [orden, setOrden] = useStateA({ campo: "lastOrder", dir: "desc" });

  // Filtro de tiempo, el mismo del resto del panel. Arranca en "todo" porque
  // esta lista es el padrón entero, no el corte de un mes: al elegir un
  // período, cada fila muestra lo que ese cliente compró, pagó y debe ADENTRO
  // del período, y los que no compraron nada no aparecen.
  const { periodo, setPeriodo, bounds: periodoBounds, activo: periodoActivo, limpiar: limpiarPeriodo } = usePeriodo("todo");
  const periodoLabel = () => labelDePeriodo(periodo);

  const customers = useMemoA(() => groupCustomersFromOrders(store.orders), [store.orders]);
  const meses = useMemoA(() => mesesDePedidos(store.orders), [store.orders]);
  // Lo que se lista y se exporta sale del recorte. La ficha de un cliente, en
  // cambio, se sigue leyendo de `customers`: su cuenta es entera.
  const enRango = useMemoA(() => clientesEnPeriodo(customers, periodoBounds), [customers, periodoBounds]);

  // Todas las etiquetas en uso, para el desplegable de filtro.
  const tagsEnUso = useMemoA(() => {
    const set = new Set();
    customers.forEach((c) => c.tags.forEach((t) => set.add(t)));
    return [...set].sort((a, b) => a.localeCompare(b, "es"));
  }, [customers]);

  const filtered = useMemoA(() => {
    const q = searchNormalize(search.trim()); // ignora tildes
    let list = enRango.filter((c) => {
      if (fEstado === "activos"   && !c.activo) return false;
      if (fEstado === "inactivos" &&  c.activo) return false;
      if (fCategoria !== "todas" && (c.categoria || "") !== fCategoria) return false;
      if (fTag !== "todas" && !c.tags.some((t) => t === fTag)) return false;
      if (fSaldo === "con-saldo"   && !(c.totalPending > 0)) return false;
      if (fSaldo === "sin-saldo"   && c.totalPending > 0) return false;
      if (fSaldo === "con-credito" && !(c.creditAvailable > 0)) return false;
      if (!q) return true;
      // La búsqueda alcanza también a las etiquetas y a las notas: así se puede
      // encontrar "el que pidió reishi" sin acordarse del nombre.
      return [
        c.name, c.dni, c.email, c.contact, c.city, c.provincia, c.razonSocial,
        c.instagram, c.notasCliente, c.tags.join(" "),
        (c.notasLog || []).map((n) => n.texto).join(" "),
      ].some((v) => searchNormalize(v).includes(q));
    });
    const dir = orden.dir === "asc" ? 1 : -1;
    const val = (c) => {
      const v = c[orden.campo];
      return typeof v === "string" ? v.toLowerCase() : (Number(v) || 0);
    };
    return list.sort((a, b) => {
      const va = val(a), vb = val(b);
      if (va < vb) return -1 * dir;
      if (va > vb) return 1 * dir;
      return 0;
    });
  }, [enRango, search, fCategoria, fTag, fSaldo, fEstado, orden]);

  // Clic en un encabezado: ordena por esa columna, y alterna la dirección si ya estaba.
  const ordenarPor = (campo) => setOrden((o) =>
    o.campo === campo ? { campo, dir: o.dir === "asc" ? "desc" : "asc" } : { campo, dir: campo === "name" ? "asc" : "desc" });
  const ThOrden = ({ campo, children, align }) => (
    <th onClick={() => ordenarPor(campo)} style={{ cursor: "pointer", userSelect: "none", textAlign: align || "left" }}
      title="Ordenar por esta columna">
      {children}{orden.campo === campo ? (orden.dir === "asc" ? " ▲" : " ▼") : ""}
    </th>
  );

  const conSaldo = useMemoA(() => enRango.filter((c) => c.totalPending > 0).length, [enRango]);
  const inactivos = useMemoA(() => enRango.filter((c) => !c.activo).length, [enRango]);

  // Cliente cuya ficha está abierta. Se relee de `customers` en cada render para
  // que la ficha se actualice sola al editar los datos o registrar un pago.
  const detalle = detailKey ? customers.find(c => c.key === detailKey) : null;
  // Cliente que se está editando desde el botón de la fila (sin pasar por la ficha).
  const editando = editKey ? customers.find(c => c.key === editKey) : null;

  // La ficha se abre DEBAJO de la tabla: con cientos de clientes queda fuera de la
  // pantalla y parece que el clic no hizo nada. La traemos a la vista.
  const detalleRef = React.useRef(null);
  useEffectA(() => {
    if (detalle && detalleRef.current) {
      detalleRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [detailKey]);

  const toggle = (key) => setSelectedKeys(prev => {
    const next = new Set(prev);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });
  // De a 50; "seleccionar todos" marca los de la página que se está viendo.
  const pag = usePaginado(filtered, JSON.stringify([search, fCategoria, fTag, fSaldo, fEstado, orden, periodo]));
  const allVisibleSelected = pag.visibles.length > 0 && pag.visibles.every(c => selectedKeys.has(c.key));
  const toggleAll = () => setSelectedKeys(prev => {
    if (allVisibleSelected) { const n = new Set(prev); pag.visibles.forEach(c => n.delete(c.key)); return n; }
    const n = new Set(prev); pag.visibles.forEach(c => n.add(c.key)); return n;
  });

  const exportSelected = () => {
    const selected = enRango.filter(c => selectedKeys.has(c.key));
    if (!selected.length) return;
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    exportCustomersAsExcel(selected, `clientes_${stamp}.xls`);
  };
  // "Exportar todos" respeta los filtros: si filtraste por etiqueta o saldo, es eso
  // lo que se baja (para armar la campaña o la lista de cobranza del día).
  const exportAll = () => {
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    exportCustomersAsExcel(filtered, `clientes_todos_${stamp}.xls`);
  };

  return (
    <div>
      <div className="admin-head">
        <div>
          <h1>Clientes</h1>
          <div className="sub">
            {enRango.length} clientes únicos derivados de los pedidos
            {periodoActivo && <> · {periodoLabel()}</>}
            {conSaldo > 0 && <> · <strong style={{ color: "#c0392b" }}>{conSaldo} con saldo pendiente</strong></>}
            {inactivos > 0 && <> · {inactivos} inactivos</>}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {selectedKeys.size > 0 && (
            <button className="btn-primary" onClick={exportSelected}>
              Exportar {selectedKeys.size} seleccionados
            </button>
          )}
          <button className="btn-ghost" onClick={exportAll}>Exportar {filtered.length === enRango.length ? "todos" : "los filtrados"}</button>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head" style={{ flexWrap: "wrap", gap: 10 }}>
          <BarraFiltros
            search={search}
            setSearch={setSearch}
            placeholder="Buscar por nombre, DNI, email, contacto, etiqueta o nota…"
            activos={[
              ...(periodoActivo ? [periodoLabel()] : []),
              ...(fCategoria !== "todas" ? [categoriaLabel(fCategoria)] : []),
              ...(fTag !== "todas" ? [fTag] : []),
              ...(fSaldo !== "todos" ? [SALDO_CLIENTE_LABEL[fSaldo]] : []),
              ...(fEstado !== "activos" ? [ESTADO_CLIENTE_LABEL[fEstado]] : []),
            ]}
            onLimpiar={() => { limpiarPeriodo(); setFCategoria("todas"); setFTag("todas"); setFSaldo("todos"); setFEstado("activos"); }}
          >
            <FiltroPeriodo periodo={periodo} onChange={setPeriodo} meses={meses} defecto="todo" />

            <GrupoFiltro titulo="Categoría">
              <button className={"chip" + (fCategoria === "todas" ? " is-active" : "")} onClick={() => setFCategoria("todas")}>Todas</button>
              {CATEGORIAS_CLIENTE.filter((c) => c.id).map((c) => (
                <button key={c.id} className={"chip" + (fCategoria === c.id ? " is-active" : "")} onClick={() => setFCategoria(c.id)}>{c.label}</button>
              ))}
              <button className={"chip" + (fCategoria === "" ? " is-active" : "")} onClick={() => setFCategoria("")}>Sin clasificar</button>
            </GrupoFiltro>

            {tagsEnUso.length > 0 && (
              <GrupoFiltro titulo="Etiqueta">
                <button className={"chip" + (fTag === "todas" ? " is-active" : "")} onClick={() => setFTag("todas")}>Todas</button>
                {tagsEnUso.map((t) => (
                  <button key={t} className={"chip" + (fTag === t ? " is-active" : "")} onClick={() => setFTag(t)}>{t}</button>
                ))}
              </GrupoFiltro>
            )}

            <GrupoFiltro titulo="Estado de cuenta">
              {Object.keys(SALDO_CLIENTE_LABEL).map((v) => (
                <button key={v} className={"chip" + (fSaldo === v ? " is-active" : "")} onClick={() => setFSaldo(v)}>{SALDO_CLIENTE_LABEL[v]}</button>
              ))}
            </GrupoFiltro>

            <GrupoFiltro titulo="Activos o archivados">
              {Object.keys(ESTADO_CLIENTE_LABEL).map((v) => (
                <button key={v} className={"chip" + (fEstado === v ? " is-active" : "")} onClick={() => setFEstado(v)}>{ESTADO_CLIENTE_LABEL[v]}</button>
              ))}
            </GrupoFiltro>
          </BarraFiltros>
          <span style={{ fontSize: 11, color: "var(--ink-3)", fontFamily: "var(--mono)" }}>
            {filtered.length} de {enRango.length}
          </span>
        </div>
        {enRango.length === 0 ? (
          <div style={{ padding: 60, textAlign: "center", color: "var(--ink-3)" }}>
            <p>{customers.length === 0
              ? "No hay clientes todavía. Los pedidos generarán clientes automáticamente."
              : `Ningún cliente compró en ${periodoLabel().toLowerCase()}.`}</p>
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th style={{ width: 32 }}>
                    <input type="checkbox" checked={allVisibleSelected} onChange={toggleAll} style={{ cursor: "pointer" }}/>
                  </th>
                  <ThOrden campo="name">Cliente</ThOrden>
                  <th>DNI</th>
                  <th>Contacto</th>
                  <th>Etiquetas</th>
                  <ThOrden campo="orderCount" align="right">Pedidos</ThOrden>
                  <ThOrden campo="totalSpent" align="right">Total</ThOrden>
                  <ThOrden campo="ticketPromedio" align="right">Ticket prom.</ThOrden>
                  <ThOrden campo="totalPending" align="right">Saldo</ThOrden>
                  <ThOrden campo="lastOrder">Última compra</ThOrden>
                  <th style={{ textAlign: "right" }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {pag.visibles.map(c => (
                  <tr
                    key={c.key}
                    onClick={() => setDetailKey(detailKey === c.key ? null : c.key)}
                    title="Ver ficha, historial y estado de cuenta"
                    style={{
                      cursor: "pointer",
                      background: detailKey === c.key
                        ? "var(--primary-soft)"
                        : selectedKeys.has(c.key) ? "var(--primary-soft)" : undefined,
                      boxShadow: detailKey === c.key ? "inset 3px 0 0 var(--primary)" : undefined,
                    }}
                  >
                    {/* El check de exportación no debe abrir la ficha */}
                    <td onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" checked={selectedKeys.has(c.key)} onChange={() => toggle(c.key)} style={{ cursor: "pointer" }}/>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                        {c.name || "—"}
                        {!c.activo && <span style={{ fontSize: 10, color: "var(--ink-3)", fontWeight: 400 }}>(inactivo)</span>}
                        {c.notasLog.length > 0 && (
                          <span title={`${c.notasLog.length} nota${c.notasLog.length !== 1 ? "s" : ""} en la bitácora`}
                            style={{ fontSize: 10, color: "var(--primary)" }}>📝 {c.notasLog.length}</span>
                        )}
                      </div>
                      <div style={{ fontSize: 11, color: "var(--ink-3)" }}>
                        {[c.categoria ? categoriaLabel(c.categoria) : "", c.city].filter(Boolean).join(" · ")}
                      </div>
                    </td>
                    <td className="mono" style={{ fontSize: 11 }}>{c.dni || "—"}</td>
                    <td style={{ fontSize: 12 }}>
                      <div>{c.contact || "—"}</div>
                      {c.email && <div style={{ fontSize: 11, color: "var(--ink-3)" }}>{c.email}</div>}
                    </td>
                    <td>
                      {c.tags.length === 0 ? <span style={{ color: "var(--ink-3)", fontSize: 12 }}>—</span> : (
                        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                          {c.tags.slice(0, 3).map((t) => <span key={t} className="tag">{t}</span>)}
                          {c.tags.length > 3 && <span style={{ fontSize: 11, color: "var(--ink-3)" }}>+{c.tags.length - 3}</span>}
                        </div>
                      )}
                    </td>
                    <td style={{ textAlign: "right" }} className="mono">{c.orderCount}</td>
                    <td style={{ textAlign: "right" }} className="mono">{fmtPrice(c.totalSpent)}</td>
                    <td style={{ textAlign: "right" }} className="mono">{fmtPrice(c.ticketPromedio)}</td>
                    <td style={{ textAlign: "right", color: c.totalPending > 0 ? "#c0392b" : "var(--ink-3)", fontWeight: c.totalPending > 0 ? 700 : 400 }} className="mono">
                      {fmtPrice(c.totalPending)}
                    </td>
                    <td style={{ fontSize: 12 }}>
                      <div>{new Date(c.lastOrder).toLocaleDateString("es-AR", { day: "2-digit", month: "short", year: "numeric" })}</div>
                      <div style={{ fontSize: 11, color: "var(--ink-3)" }}>
                        {c.diasSinComprar === 0 ? "hoy" : `hace ${c.diasSinComprar} d.`}
                      </div>
                    </td>
                    {/* Editar sin pasar por la ficha: abre el formulario directo. */}
                    <td onClick={(e) => e.stopPropagation()} style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      <div className="tbl-actions" style={{ justifyContent: "flex-end" }}>
                        <button onClick={() => setDetailKey(detailKey === c.key ? null : c.key)} title="Ver ficha, historial y estado de cuenta">Ficha</button>
                        {puedeEditar && (
                          <button onClick={() => setEditKey(c.key)} title="Editar los datos de este cliente">Editar</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={11} style={{ padding: 40, textAlign: "center", color: "var(--ink-3)", fontSize: 13 }}>
                      Ningún cliente coincide con la búsqueda y los filtros aplicados.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Paginador pag={pag}/>
      </div>

      {/* Ficha del cliente seleccionado: datos, estado de cuenta e historial */}
      {detalle && (
        <div ref={detalleRef} style={{ scrollMarginTop: 16 }}>
          <ClienteDetail
            customer={detalle}
            store={store}
            onKeyChange={setDetailKey}
            onClose={() => setDetailKey(null)}
          />
        </div>
      )}

      {/* Editor abierto desde el botón de la fila */}
      {editando && (
        <ClienteEditor
          customer={editando}
          store={store}
          onSaved={(k) => { if (detailKey) setDetailKey(k); }}
          onClose={() => setEditKey(null)}
        />
      )}
    </div>
  );
}

// =====================================================================
// CUENTA CORRIENTE
// =====================================================================
const SALDO_LABEL = { todos: "Todos", "con-saldo": "Con deuda", "sin-saldo": "Saldadas", "cuenta-corriente": "Cuenta corriente" };

function AdminCuentaCorriente({ store }) {
  const [selectedCustomerKey, setSelectedCustomerKey] = useStateA(null);
  // Filtro de tiempo, el mismo del resto del panel. Arranca en "todo": el
  // control de pagos se mira entero y recién después se corta.
  const { periodo, setPeriodo, bounds: periodoBounds, activo: periodoActivo, limpiar: limpiarPeriodo } = usePeriodo("todo");
  const periodoLabel = () => labelDePeriodo(periodo);
  const [filterSaldo, setFilterSaldo] = useStateA("todos"); // "todos" | "con-saldo" | "sin-saldo"
  const [search, setSearch] = useStateA(""); // busca por nombre, DNI o N° de remito

  const customers = useMemoA(() => groupCustomersFromOrders(store.orders), [store.orders]);

  // Los meses con pedidos, para los chips del filtro de período.
  const meses = useMemoA(() => mesesDePedidos(store.orders), [store.orders]);

  const filteredCustomers = useMemoA(() => {
    // Con un período elegido, cada cliente queda con sus pedidos de ese tramo y
    // los totales recalculados; el que no compró nada adentro no aparece.
    const list = clientesEnPeriodo(customers, periodoBounds);
    const q = searchNormalize(search.trim());
    return list.filter(c => {
      if (filterSaldo === "con-saldo" && c.totalPending <= 0) return false;
      if (filterSaldo === "sin-saldo" && c.totalPending > 0) return false;
      // "Cuenta corriente": clientes con al menos un pedido marcado en cuenta corriente.
      if (filterSaldo === "cuenta-corriente" && !(c.orders || []).some(o => o.paymentStatus === "cuenta-corriente")) return false;
      // Búsqueda por nombre, DNI o N° de remito (ignora tildes).
      if (q) {
        const hay = searchNormalize([c.name, c.dni, c.email, ...(c.orders || []).map(o => o.remito?.numero)].filter(Boolean).join(" "));
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [customers, filterSaldo, periodoBounds, search]);
  const pagCC = usePaginado(filteredCustomers, JSON.stringify([filterSaldo, periodo, search]));

  const selectedCustomer = customers.find(c => c.key === selectedCustomerKey);

  // Totales del período (con "todo", los de siempre).
  const totales = useMemoA(() => {
    const pedidos = store.orders.filter(o => {
      if (o.consumoInterno) return false;   // no se cobra: no entra al control de pagos
      return enPeriodo(o.ts, periodoBounds);
    });
    let ventas = 0, cobrado = 0, pendiente = 0, efectivo = 0, transferencia = 0, anulado = 0;
    pedidos.forEach(o => {
      if (o.status === "anulado" || o.paymentStatus === "anulado") { anulado++; return; }
      const total = Number(o.total) || 0;
      ventas += total;
      const paid = (o.payments || []).reduce((s, p) => s + (Number(p.monto)||0), 0);
      cobrado += paid;
      pendiente += (total - paid);
      (o.payments || []).forEach(p => {
        if (p.metodo === "Efectivo") efectivo += Number(p.monto)||0;
        else if (p.metodo === "Transferencia") transferencia += Number(p.monto)||0;
      });
    });
    return { ventas, cobrado, pendiente, efectivo, transferencia, anulado, count: pedidos.length };
  }, [store.orders, periodoBounds]);

  return (
    <div>
      <div className="admin-head">
        <div>
          <h1>Control de pagos</h1>
          <div className="sub">Saldos pendientes por cliente — ventas y pagos por período.</div>
        </div>
      </div>

      {/* Filtros y resumen mensual */}
      <div className="panel">
        <div className="panel-head" style={{ gap: 10 }}>
          <BarraFiltros
            search={search}
            setSearch={setSearch}
            placeholder="Buscar por nombre, DNI o N° de remito…"
            activos={[
              ...(periodoActivo ? [periodoLabel()] : []),
              ...(filterSaldo !== "todos" ? [SALDO_LABEL[filterSaldo]] : []),
            ]}
            onLimpiar={() => { limpiarPeriodo(); setFilterSaldo("todos"); }}
          >
            <FiltroPeriodo periodo={periodo} onChange={setPeriodo} meses={meses} defecto="todo" />

            <GrupoFiltro titulo="Saldo">
              {["todos", "con-saldo", "sin-saldo", "cuenta-corriente"].map(v => (
                <button key={v} className={"chip" + (filterSaldo === v ? " is-active" : "")} onClick={() => setFilterSaldo(v)}>{SALDO_LABEL[v]}</button>
              ))}
            </GrupoFiltro>
          </BarraFiltros>
          <span className="mono" style={{ fontSize: 12, color: "var(--ink-3)" }}>{periodoLabel()}</span>
        </div>
        <div style={{ padding: "16px 24px", borderBottom: "1px solid var(--line)", display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 12, background: "var(--bg-2)" }}>
          {/* Ojo: acá la plata es la de ESTOS remitos, se haya cobrado cuando se
              haya cobrado. Lo que entró en caja mes a mes se mira en Facturación. */}
          <CCStat label="Ventas"     value={fmtPrice(totales.ventas)}/>
          <CCStat label="Cobrado"    value={fmtPrice(totales.cobrado)} color="#2a9d5c" sub="de estos remitos"/>
          <CCStat label="Pendiente"  value={fmtPrice(totales.pendiente)} color="#c0392b"/>
          <CCStat label="Efectivo"   value={fmtPrice(totales.efectivo)} sub="de estos remitos"/>
          <CCStat label="Transfer."  value={fmtPrice(totales.transferencia)} sub="de estos remitos"/>
          <CCStat label="Anulados"   value={String(totales.anulado)}/>
        </div>

        {/* Layout: lista de clientes + detalle */}
        <div style={{ display: "grid", gridTemplateColumns: selectedCustomer ? "320px 1fr" : "1fr", minHeight: 400 }}>
          <div style={{ borderRight: selectedCustomer ? "1px solid var(--line)" : "none", overflowY: "auto", maxHeight: 600 }}>
            {filteredCustomers.length === 0 ? (
              <div style={{ padding: 40, textAlign: "center", color: "var(--ink-3)", fontSize: 13 }}>Sin clientes para mostrar.</div>
            ) : pagCC.visibles.map(c => (
              <button
                key={c.key}
                onClick={() => setSelectedCustomerKey(c.key)}
                style={{
                  display: "block", width: "100%", textAlign: "left",
                  padding: "12px 16px", border: "none", borderBottom: "1px solid var(--line)",
                  background: selectedCustomerKey === c.key ? "var(--primary-soft)" : "white",
                  cursor: "pointer", fontFamily: "inherit",
                }}
              >
                <div style={{ fontWeight: 600, fontSize: 13 }}>{c.name || "—"}</div>
                <div style={{ fontSize: 11, color: "var(--ink-3)", marginTop: 2 }}>{c.dni && `DNI ${c.dni} · `}{c.orderCount} pedido{c.orderCount !== 1 ? "s" : ""}</div>
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6 }}>
                  <span style={{ fontSize: 11, color: "var(--ink-3)" }}>Saldo</span>
                  <span className="mono" style={{ fontSize: 12, fontWeight: 700, color: c.totalPending > 0 ? "#c0392b" : "#2a9d5c" }}>
                    {fmtPrice(c.totalPending)}
                  </span>
                </div>
                {c.totalPending > 0 && deudaMasVieja(c.orders) != null && (
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: 2 }}>
                    <span style={{ fontSize: 11, color: "var(--ink-3)" }}>Deuda más vieja</span>
                    <span className="mono" style={{ fontSize: 12, fontWeight: 700, color: colorDiasDeuda(deudaMasVieja(c.orders)) }}>
                      {labelDias(deudaMasVieja(c.orders))}
                    </span>
                  </div>
                )}
                {c.creditAvailable > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: 2 }}>
                    <span style={{ fontSize: 11, color: "#1c6cae" }}>Crédito a favor</span>
                    <span className="mono" style={{ fontSize: 12, fontWeight: 700, color: "#1c6cae" }}>{fmtPrice(c.creditAvailable)}</span>
                  </div>
                )}
              </button>
            ))}
            <Paginador pag={pagCC} style={{ padding: "12px 14px" }}/>
          </div>

          {selectedCustomer && (
            <CustomerAccountDetail
              customer={selectedCustomer}
              periodoBounds={periodoBounds}
              store={store}
              onClose={() => setSelectedCustomerKey(null)}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function CCStat({ label, value, color, sub }) {
  return (
    <div>
      <div style={{ fontSize: 10, color: "var(--ink-3)", textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 700 }}>{label}</div>
      <div className="mono" style={{ fontSize: 16, fontWeight: 700, color: color || "var(--ink)", marginTop: 2 }}>{value}</div>
      {sub && <div style={{ fontSize: 10.5, color: "var(--ink-3)", marginTop: 1 }}>{sub}</div>}
    </div>
  );
}

// Estado de cobro que queda un pedido después de tocarle los pagos. "anulado" y
// "cuenta-corriente" son marcas manuales: no se pisan al recalcular.
function statusTrasPagos(o, payments) {
  if (o.paymentStatus === "anulado") return "anulado";
  const total = Number(o.total) || 0;
  const paid = payments.reduce((s, p) => s + (Number(p.monto) || 0), 0);
  if (paid <= 0) return o.paymentStatus === "cuenta-corriente" ? "cuenta-corriente" : "pendiente";
  return paid >= total ? "pagado" : "parcial";
}

// Los movimientos guardan la fecha dos veces: `ts` (ordena el historial) y
// `fecha`, el string dd/mm/aaaa que sale impreso en los comprobantes. Al
// corregir un día hay que mover los dos, conservando la hora original para que
// no se reordenen los movimientos del mismo día.
const tsAYmd = (ts) => {
  const d = new Date(ts || Date.now());
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const ymdATs = (ymd, tsOriginal) => {
  const [a, m, d] = String(ymd).split("-").map(Number);
  const base = new Date(tsOriginal || Date.now());
  return new Date(a, m - 1, d, base.getHours(), base.getMinutes(), base.getSeconds(), base.getMilliseconds()).getTime();
};
const ymdAFechaAR = (ymd) => { const [a, m, d] = String(ymd).split("-"); return `${d}/${m}/${a}`; };

// Reconoce los pagos "esCredito" que generó una nota de crédito. Los nuevos
// llevan el ncId; las notas viejas, anteriores a ese campo, se reconocen por el
// número escrito en las notas del pago.
const pagoDeLaNota = (p, ncId, ncNumero) => !!p && p.esCredito && (
  (!!ncId && p.ncId === ncId) ||
  (!p.ncId && !!ncNumero && typeof p.notas === "string" && p.notas.includes(ncNumero))
);

// ---------------------------------------------------------------------------
// Registro de cambios sobre notas de crédito
// ---------------------------------------------------------------------------
// El historial de la cuenta se arma leyendo los pedidos: editar o borrar una
// nota (o el crédito aplicado que generó) reescribe el dato y no deja rastro.
// Así se perdió de vista que el crédito de la NC-0019 había pasado de $273.000
// a $53.190 (06/11/2026). Cada edición y cada borrado deja ahora un renglón en
// `order.cambios` del pedido donde se hizo, con el antes, el después y quién,
// y se guarda en la MISMA escritura que el cambio. Solo se agrega, nunca se
// edita ni se borra desde el panel.
const quienCambia = (store) => store.me?.nombre || store.userEmail || "";
const nuevoCambio = (store, datos) => ({
  id: "CB-" + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase(),
  ts: Date.now(),
  por: quienCambia(store),
  ...datos,
});
const conCambio = (order, cambio) => [...(order?.cambios || []), cambio];

// Número de la nota a la que pertenece un crédito aplicado: por ncId en los
// pedidos del cliente o, en los pagos viejos, leído del texto de las notas.
const numeroNotaDelPago = (p, orders) => {
  if (!p) return "";
  if (p.ncId) {
    for (const o of orders || []) {
      const n = (o.creditNotes || []).find(nn => nn.id === p.ncId);
      if (n) return n.numero || n.id;
    }
  }
  const m = typeof p.notas === "string" ? p.notas.match(/NC-\d+/) : null;
  return m ? m[0] : "";
};

// Campos que se comparan entre el antes y el después, en el orden en que se leen.
const CAMPOS_CAMBIO = [
  { k: "monto", label: "Importe", fmt: (v) => fmtPrice(Number(v) || 0) },
  { k: "aplicado", label: "Aplicado al saldo", fmt: (v) => fmtPrice(Number(v) || 0) },
  { k: "fecha", label: "Fecha", fmt: (v) => v || "—" },
  { k: "motivo", label: "Motivo", fmt: (v) => (v && String(v).trim()) || "(sin motivo)" },
  { k: "notas", label: "Notas", fmt: (v) => (v && String(v).trim()) || "(sin notas)" },
];
const difCambio = (antes = {}, despues = {}) => CAMPOS_CAMBIO
  .filter(c => c.k in antes && c.k in despues && String(antes[c.k] ?? "") !== String(despues[c.k] ?? ""));
const describirCambio = (c) => {
  if (c.accion === "eliminado") {
    return CAMPOS_CAMBIO.filter(f => c.antes && c.antes[f.k] != null && c.antes[f.k] !== "")
      .map(f => `${f.label}: ${f.fmt(c.antes[f.k])}`).join(" · ");
  }
  const partes = difCambio(c.antes, c.despues).map(f => `${f.label}: ${f.fmt(c.antes[f.k])} → ${f.fmt(c.despues[f.k])}`);
  if (c.itemsCambiados) partes.push("se corrigió el detalle de ítems");
  return partes.join(" · ");
};

/**
 * Editor de un movimiento del historial de cuenta (solo acceso total).
 *
 * Es el hermano del borrado y sale de la misma idea: el historial no es una
 * tabla propia, se arma leyendo los pedidos, así que editar un evento reescribe
 * el pedido del que salió. Cada tipo tiene sus campos:
 *
 *   pago / crédito aplicado → fecha, importe, método y notas
 *   nota de crédito         → fecha, motivo y el detalle de ítems, que es de
 *                             donde sale el importe (y con él lo aplicado al
 *                             saldo y el remanente a favor)
 *   nota interna            → el texto
 *   pedido                  → la fecha, que no se corrige en ningún otro lado;
 *                             los ítems y los precios siguen siendo del remito
 */
function EditarMovimientoModal({ item, customer, store, onClose, onEditarRemito }) {
  const order = store.orders.find(o => o.id === item.orderId);
  const esPago = item.type === "pago" || item.type === "credito-aplicado";
  const pago = esPago && order ? (order.payments || [])[item.payIdx] : null;
  const nota = item.type === "nota-credito" && order
    ? (order.creditNotes || []).find(n => (item.ncId ? n.id === item.ncId : n.numero === item.ncNumero))
    : null;
  // Una nota general repartió su descuento entre varios pedidos del cliente: ese
  // reparto no se puede recalcular mirando un solo pedido.
  const esNotaGeneral = !!nota && (nota.alcance === "general" || (nota.reparto || []).length > 0);

  const fechaBase = esPago ? (pago?.ts || order?.ts) : item.type === "nota-credito" ? nota?.ts : order?.ts;
  const [fechaYmd, setFechaYmd] = useStateA(() => tsAYmd(fechaBase));
  const [monto, setMonto] = useStateA(() => String(Number(pago?.monto) || 0));
  const [metodo, setMetodo] = useStateA(() => pago?.metodo || "Transferencia");
  const [notasPago, setNotasPago] = useStateA(() => pago?.notas || "");
  const [motivo, setMotivo] = useStateA(() => nota?.motivo || "");
  const [lineas, setLineas] = useStateA(() => (nota?.lineas || []).map((l, i) => ({
    key: "l" + i, productName: l.productName || "", presLabel: l.presLabel || "",
    qty: String(Number(l.qty) || 0), unit: String(Number(l.unit) || 0),
  })));
  const [texto, setTexto] = useStateA(() => order?.adminNotes || "");

  // El movimiento pudo haber cambiado desde otra pestaña mientras la ficha estaba abierta.
  const yaNoEsta = !order || (esPago && !pago) || (item.type === "nota-credito" && !nota);

  const totalLineas = lineas.reduce((s, l) => s + Math.max(0, (Number(l.qty) || 0) * (Number(l.unit) || 0)), 0);
  const setLinea = (key, patch) => setLineas(prev => prev.map(l => l.key === key ? { ...l, ...patch } : l));
  const addLinea = () => setLineas(prev => [...prev, { key: "l" + Date.now(), productName: "", presLabel: "", qty: "1", unit: "0" }]);
  const delLinea = (key) => setLineas(prev => prev.length > 1 ? prev.filter(l => l.key !== key) : prev);

  // Techo de crédito de este movimiento: lo que al cliente le queda a favor más
  // lo que ya consume este mismo pago. Pasarse no rompe nada (el crédito queda
  // en cero), pero conviene avisarlo antes de guardar.
  const techoCredito = (customer.creditAvailable || 0) + (Number(pago?.monto) || 0);
  const excedeCredito = item.type === "credito-aplicado" && (Number(monto) || 0) > techoCredito + 0.001;

  const guardar = () => {
    if (yaNoEsta) return;

    if (item.type === "nota-interna") {
      store.updateOrderPayments(order.id, {
        payments: order.payments || [],
        paymentStatus: order.paymentStatus,
        adminNotes: texto,
      });
      onClose();
      return;
    }

    if (item.type === "pedido") {
      const patch = { ts: ymdATs(fechaYmd, order.ts) };
      // El remito imprime su propia fecha: si el pedido se mueve de día, el
      // comprobante tiene que decir lo mismo.
      if (order.remito) patch.remito = { ...order.remito, fecha: ymdAFechaAR(fechaYmd) };
      store.patchOrder(order.id, patch);
      onClose();
      return;
    }

    if (esPago) {
      const importe = Number(monto) || 0;
      if (importe <= 0) { alert("El importe tiene que ser mayor que cero. Si el movimiento no va, eliminalo."); return; }
      const nuevos = (order.payments || []).map((p, i) => i !== item.payIdx ? p : {
        ...p,
        ts: ymdATs(fechaYmd, p.ts || order.ts),
        fecha: ymdAFechaAR(fechaYmd),
        monto: importe,
        // El método de un crédito aplicado no se elige: lo define la nota.
        metodo: item.type === "credito-aplicado" ? (p.metodo || "Nota de crédito") : metodo,
        notas: notasPago,
      });
      const datos = {
        payments: nuevos,
        paymentStatus: statusTrasPagos(order, nuevos),
        adminNotes: order.adminNotes || "",
      };
      if (item.type === "credito-aplicado") {
        const nuevo = nuevos[item.payIdx];
        const antes = { monto: Number(pago.monto) || 0, fecha: pago.fecha || ymdAFechaAR(tsAYmd(pago.ts || order.ts)), notas: pago.notas || "" };
        const despues = { monto: nuevo.monto, fecha: nuevo.fecha, notas: nuevo.notas || "" };
        if (difCambio(antes, despues).length) {
          datos.cambios = conCambio(order, nuevoCambio(store, {
            accion: "editado", sobre: "credito-aplicado",
            ncId: pago.ncId || null, ncNumero: numeroNotaDelPago(pago, customer.orders),
            antes, despues,
          }));
        }
      }
      store.updateOrderPayments(order.id, datos);
      onClose();
      return;
    }

    if (item.type === "nota-credito") {
      const ts = ymdATs(fechaYmd, nota.ts);
      const fecha = ymdAFechaAR(fechaYmd);
      const esDeEstaNota = (p) => pagoDeLaNota(p, nota.id, nota.numero);

      if (esNotaGeneral) {
        // Solo se corrige la cabecera. Los pagos del reparto llevan la fecha de
        // la nota, así que se mueven con ella en todos los pedidos que tocó.
        (customer.orders || []).forEach((o) => {
          if (o.id === order.id) return;
          if (!(o.payments || []).some(esDeEstaNota)) return;
          const payments = (o.payments || []).map(p => esDeEstaNota(p) ? { ...p, ts, fecha } : p);
          store.updateOrderPayments(o.id, { payments, paymentStatus: o.paymentStatus, adminNotes: o.adminNotes || "" });
        });
        const notas = (order.creditNotes || []).map(n => n === nota ? { ...n, ts, fecha, motivo: motivo.trim() } : n);
        const hostPayments = (order.payments || []).map(p => esDeEstaNota(p) ? { ...p, ts, fecha } : p);
        const patchHost = { payments: hostPayments, paymentStatus: order.paymentStatus };
        const antes = { fecha: nota.fecha || ymdAFechaAR(tsAYmd(nota.ts)), motivo: nota.motivo || "" };
        const despues = { fecha, motivo: motivo.trim() };
        if (difCambio(antes, despues).length) {
          patchHost.cambios = conCambio(order, nuevoCambio(store, {
            accion: "editado", sobre: "nota-credito", ncId: nota.id, ncNumero: nota.numero || nota.id, antes, despues,
          }));
        }
        store.updateOrderCreditNotes(order.id, notas, patchHost);
        onClose();
        return;
      }

      const validas = lineas
        .map(l => ({
          productName: (l.productName || "").trim() || "Crédito",
          presLabel: (l.presLabel || "").trim(),
          qty: Number(l.qty) || 0,
          unit: Number(l.unit) || 0,
          monto: Math.max(0, (Number(l.qty) || 0) * (Number(l.unit) || 0)),
        }))
        .filter(l => l.monto > 0);
      if (!validas.length) { alert("Cargá al menos un ítem con cantidad e importe mayores a cero."); return; }
      const total = validas.reduce((s, l) => s + l.monto, 0);

      // El descuento se rehace desde cero: se saca el pago viejo de la nota, se
      // mira el saldo que queda sin ella y recién ahí se aplica el importe nuevo.
      const pagosSinNota = (order.payments || []).filter(p => !esDeEstaNota(p));
      const pagado = pagosSinNota.reduce((s, p) => s + (Number(p.monto) || 0), 0);
      const saldoSinNota = (Number(order.total) || 0) - pagado;
      const aplicado = Math.min(total, Math.max(saldoSinNota, 0));
      const remanente = total - aplicado;
      const payments = aplicado > 0
        ? [...pagosSinNota, {
            ts, fecha, monto: aplicado, metodo: "Nota de crédito", esCredito: true,
            ncId: nota.id, notas: ("Nota de crédito " + (nota.numero || "")).trim(),
          }]
        : pagosSinNota;

      const notas = (order.creditNotes || []).map(n => n === nota ? {
        ...n, ts, fecha, motivo: motivo.trim(), lineas: validas,
        monto: total, aplicado, remanente,
        saldoAnterior: saldoSinNota, saldoPosterior: saldoSinNota - aplicado,
      } : n);
      const patchNota = { payments, paymentStatus: statusTrasPagos(order, payments) };
      const antes = {
        monto: Number(nota.monto) || 0, aplicado: Number(nota.aplicado) || 0,
        fecha: nota.fecha || ymdAFechaAR(tsAYmd(nota.ts)), motivo: nota.motivo || "",
      };
      const despues = { monto: total, aplicado, fecha, motivo: motivo.trim() };
      // Cambiar los ítems sin cambiar el total también es una edición de la nota.
      const lineasAntes = JSON.stringify((nota.lineas || []).map(l => [l.productName, l.presLabel, Number(l.qty) || 0, Number(l.unit) || 0]));
      const lineasDespues = JSON.stringify(validas.map(l => [l.productName, l.presLabel, l.qty, l.unit]));
      if (difCambio(antes, despues).length || lineasAntes !== lineasDespues) {
        patchNota.cambios = conCambio(order, nuevoCambio(store, {
          accion: "editado", sobre: "nota-credito", ncId: nota.id, ncNumero: nota.numero || nota.id, antes, despues,
          itemsCambiados: lineasAntes !== lineasDespues,
        }));
      }
      store.updateOrderCreditNotes(order.id, notas, patchNota);
      onClose();
      return;
    }
  };

  const titulo = {
    pedido: "Editar el pedido",
    pago: "Editar el pago",
    "credito-aplicado": "Editar el crédito aplicado",
    "nota-credito": "Editar la nota de crédito",
    "nota-interna": "Editar la nota interna",
  }[item.type] || "Editar el movimiento";

  const detalleAncho = item.type === "nota-credito" && !esNotaGeneral;
  const colsLinea = "minmax(0, 1fr) 70px 110px 110px 28px";
  const headStyle = { fontSize: 10, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ink-3)", fontWeight: 700 };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" style={{ maxWidth: detalleAncho ? 720 : 480 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3 style={{ fontSize: 20 }}>{titulo}</h3>
          <button className="icon-btn" onClick={onClose}><Icon.close width="18" height="18"/></button>
        </div>
        <div className="modal-body">
          {yaNoEsta ? (
            <p style={{ fontSize: 13, color: "var(--ink-2)", margin: 0, lineHeight: 1.6 }}>
              Este movimiento ya no está en el pedido: puede haberlo cambiado otra persona mientras la ficha estaba abierta.
              Cerrá la ficha del cliente y volvé a entrar.
            </p>
          ) : (
            <>
              <div style={{ fontSize: 12, color: "var(--ink-3)", marginBottom: 16 }}>{item.label}</div>

              {item.type === "nota-interna" ? (
                <div className="field">
                  <label>Nota interna del remito</label>
                  <textarea rows="4" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Observaciones internas…"/>
                </div>
              ) : (
                <>
                  <div className="field">
                    <label>Fecha</label>
                    <div><CalendarioDia value={fechaYmd} onChange={(v) => v && setFechaYmd(v)}/></div>
                  </div>

                  {esPago && (
                    <>
                      <div className="field">
                        <label>Importe</label>
                        <input type="number" value={monto} onChange={(e) => setMonto(e.target.value)} style={{ textAlign: "right" }} placeholder="0"/>
                      </div>
                      {excedeCredito && (
                        <p style={{ fontSize: 12, color: "#c07a17", margin: "-6px 0 14px", lineHeight: 1.5 }}>
                          Contando este movimiento, el cliente tiene {fmtPrice(techoCredito)} de crédito emitido. Con un importe mayor
                          el crédito a favor queda en cero y la diferencia se pierde.
                        </p>
                      )}
                      {item.type === "pago" ? (
                        <div className="field">
                          <label>Método</label>
                          <select value={metodo} onChange={(e) => setMetodo(e.target.value)}>
                            <OpcionesMetodoPago actual={metodo}/>
                          </select>
                        </div>
                      ) : (
                        <div className="field">
                          <label>Método</label>
                          <input type="text" value={pago?.metodo || "Nota de crédito"} disabled/>
                        </div>
                      )}
                      <div className="field">
                        <label>Notas</label>
                        <input type="text" value={notasPago} onChange={(e) => setNotasPago(e.target.value)} placeholder="Referencia, comprobante…"/>
                      </div>
                    </>
                  )}

                  {item.type === "nota-credito" && (
                    <>
                      <div className="field">
                        <label>Motivo</label>
                        <input type="text" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Producto fallado, devolución…"/>
                      </div>
                      {esNotaGeneral ? (
                        <div style={{ padding: 12, background: "var(--bg-2)", borderRadius: 8, fontSize: 12, color: "var(--ink-2)", lineHeight: 1.6 }}>
                          Es una nota <strong>general</strong>: su importe se repartió entre {(nota.reparto || []).length || "varios"} pedidos
                          del cliente. Acá se corrigen la fecha y el motivo; para cambiar los importes conviene eliminarla y volver a emitirla,
                          así el reparto entre los saldos se rehace completo.
                        </div>
                      ) : (
                        <div style={{ marginTop: 4 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                            <strong style={{ fontSize: 13 }}>Detalle a descontar</strong>
                            <button className="btn-ghost" onClick={addLinea} style={{ fontSize: 12 }}>+ Agregar ítem</button>
                          </div>
                          <div style={{ display: "grid", gridTemplateColumns: colsLinea, gap: 6, padding: "0 2px 6px" }}>
                            <span style={headStyle}>Producto</span>
                            <span style={{ ...headStyle, textAlign: "right" }}>Cant.</span>
                            <span style={{ ...headStyle, textAlign: "right" }}>Unitario</span>
                            <span style={{ ...headStyle, textAlign: "right" }}>Importe</span>
                            <span/>
                          </div>
                          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                            {lineas.map((l) => (
                              <div key={l.key} style={{ display: "grid", gridTemplateColumns: colsLinea, gap: 6, alignItems: "center" }}>
                                <input
                                  type="text" value={l.productName} placeholder="Producto"
                                  onChange={(e) => setLinea(l.key, { productName: e.target.value })}
                                  style={{ fontSize: 12, minWidth: 0 }}
                                />
                                <input type="number" value={l.qty} onChange={(e) => setLinea(l.key, { qty: e.target.value })} style={{ fontSize: 12, textAlign: "right" }}/>
                                <input type="number" value={l.unit} onChange={(e) => setLinea(l.key, { unit: e.target.value })} style={{ fontSize: 12, textAlign: "right" }}/>
                                <div className="mono" style={{ fontSize: 13, textAlign: "right", fontWeight: 700 }}>
                                  {fmtPrice(Math.max(0, (Number(l.qty) || 0) * (Number(l.unit) || 0)))}
                                </div>
                                <button
                                  onClick={() => delLinea(l.key)}
                                  title="Quitar el ítem"
                                  style={{ background: "none", border: "none", color: "var(--ink-3)", cursor: "pointer", fontSize: 18, padding: 0 }}
                                >×</button>
                              </div>
                            ))}
                          </div>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 12, paddingTop: 10, borderTop: "1px solid var(--line)" }}>
                            <span style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ink-3)" }}>
                              Total de la nota
                            </span>
                            <span className="mono" style={{ fontSize: 17, fontWeight: 700, color: "#1c6cae" }}>{fmtPrice(totalLineas)}</span>
                          </div>
                          <p style={{ fontSize: 12, color: "var(--ink-3)", margin: "10px 0 0", lineHeight: 1.5 }}>
                            Al guardar se rehace el descuento sobre el saldo del remito: lo que entra se aplica y el resto queda como crédito
                            a favor del cliente. El PDF ya entregado no cambia solo — si el importe se movió, conviene emitir uno nuevo.
                          </p>
                        </div>
                      )}
                    </>
                  )}

                  {item.type === "pedido" && (
                    <p style={{ fontSize: 12, color: "var(--ink-3)", margin: "4px 0 0", lineHeight: 1.5 }}>
                      Acá se corrige la fecha del pedido, que es también la del remito. Los ítems, los precios y los descuentos se
                      editan desde el remito.
                    </p>
                  )}
                </>
              )}
            </>
          )}
        </div>
        <div className="modal-foot">
          <button className="btn-ghost" onClick={onClose}>Cancelar</button>
          {item.type === "pedido" && onEditarRemito && !yaNoEsta && (
            <button className="btn-ghost" onClick={() => { onClose(); onEditarRemito(); }}>Editar el remito</button>
          )}
          {!yaNoEsta && <button className="btn-primary" onClick={guardar}>Guardar cambios</button>}
        </div>
      </div>
    </div>
  );
}

function CustomerAccountDetail({ customer, periodoBounds, store, onClose }) {
  const [paymentOrderId, setPaymentOrderId] = useStateA(null);
  const [selectedIds, setSelectedIds] = useStateA(() => new Set());
  const [bulkOpen, setBulkOpen] = useStateA(false);
  const [creditNoteOrderId, setCreditNoteOrderId] = useStateA(null);
  const [generalOpen, setGeneralOpen] = useStateA(false);
  const [generalNCOpen, setGeneralNCOpen] = useStateA(false);
  const [remitoOrderId, setRemitoOrderId] = useStateA(null);

  // Sin permiso de registrar pagos la ficha queda en modo consulta.
  const puedeCobrar  = store.can("pagos.registrar");
  const puedeCredito = store.can("pagos.credito");
  // Desde el historial se puede saltar al remito del movimiento: el recibo dice
  // cuánto se pagó, el remito dice de qué. Mismo permiso que en Pedidos.
  const puedeVerRemito = store.can("pedidos.ver");
  const puedeEditarRemito = store.can("pedidos.editar");

  const creditAvail = customer.creditAvailable || 0;

  // El historial de la ficha respeta el período elegido en la sección.
  const orders = useMemoA(() => {
    return [...customer.orders]
      .filter(o => enPeriodo(o.ts, periodoBounds))
      .sort((a, b) => b.ts - a.ts);
  }, [customer.orders, periodoBounds]);
  const pagCuenta = usePaginado(orders, JSON.stringify([customer.key, periodoBounds]));

  const paymentOrder = paymentOrderId ? store.orders.find(o => o.id === paymentOrderId) : null;
  const creditNoteOrder = creditNoteOrderId ? store.orders.find(o => o.id === creditNoteOrderId) : null;
  const remitoOrder = remitoOrderId ? store.orders.find(o => o.id === remitoOrderId) : null;
  const selectedOrders = orders.filter(o => selectedIds.has(o.id));

  // Aplica el crédito disponible del cliente al pedido indicado, como un pago
  // con metodo "Nota de crédito" (esCredito). Descuenta lo que alcance del saldo.
  const applyCreditToOrder = (targetOrder) => {
    const available = customer.creditAvailable || 0;
    if (available <= 0) return;
    const total = Number(targetOrder.total) || 0;
    const paid = (targetOrder.payments || []).reduce((s, p) => s + (Number(p.monto) || 0), 0);
    const saldo = total - paid;
    if (saldo <= 0) return;
    const applied = Math.min(available, saldo);
    if (!window.confirm(`Aplicar ${fmtPrice(applied)} de crédito disponible al remito ${targetOrder.remito?.numero || targetOrder.id}?`)) return;
    const nuevoPago = {
      ts: Date.now(),
      fecha: new Date().toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" }),
      monto: applied,
      metodo: "Nota de crédito",
      esCredito: true,
      notas: "Crédito por devolución aplicado",
    };
    const nuevosPagos = [...(targetOrder.payments || []), nuevoPago].map(p => ({ ...p, monto: Number(p.monto) || 0 }));
    const nuevoPaid = nuevosPagos.reduce((s, p) => s + p.monto, 0);
    const nuevoStatus = nuevoPaid >= total ? "pagado" : "parcial";
    store.updateOrderPayments(targetOrder.id, { payments: nuevosPagos, paymentStatus: nuevoStatus, adminNotes: targetOrder.adminNotes || "" });
  };

  const toggleSel = (id) => setSelectedIds(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const allSelected = orders.length > 0 && orders.every(o => selectedIds.has(o.id));
  const toggleAll = () => setSelectedIds(prev => {
    if (allSelected) return new Set();
    return new Set(orders.map(o => o.id));
  });

  const statusColorMap = { pagado: "#2a9d5c", parcial: "#e8a317", pendiente: "#c0392b", "cuenta-corriente": "#1c6cae", anulado: "var(--ink-3)" };
  const statusTextMap = { "cuenta-corriente": "cta. corriente" };

  // Historial consolidado: pedidos, pagos y notas de crédito de TODOS los pedidos
  // del cliente (no se filtra por mes: es un registro de auditoría, no debe
  // "desaparecer" cambiando el filtro). Cada evento linkea al modal donde vive
  // el detalle completo y se puede editar.
  const historyItems = useMemoA(() => {
    const items = [];
    (customer.orders || []).forEach((o) => {
      const remitoNum = o.remito?.numero || o.id;
      items.push({
        ts: o.ts, type: "pedido", orderId: o.id,
        label: `Pedido nuevo · remito ${remitoNum}`,
        amount: Number(o.total) || 0,
      });
      (o.payments || []).forEach((p, pi) => {
        items.push({
          ts: p.ts || o.ts, type: p.esCredito ? "credito-aplicado" : "pago", orderId: o.id, payIdx: pi,
          label: `${p.esCredito ? "Crédito aplicado" : "Pago"} (${p.metodo || "—"}) · remito ${remitoNum}`,
          text: p.notas || null,
          amount: Number(p.monto) || 0,
        });
      });
      (o.creditNotes || []).forEach((n) => {
        items.push({
          ts: n.ts, type: "nota-credito", orderId: o.id, ncId: n.id, ncNumero: n.numero,
          label: `Nota de crédito ${n.numero || n.id}${n.alcance === "general" ? " (general)" : ` · remito ${remitoNum}`}`,
          text: n.motivo || null,
          amount: Number(n.monto) || 0,
          extra: n.remanente > 0 ? `Quedó ${fmtPrice(n.remanente)} de crédito a favor` : null,
        });
      });
      // Ediciones y borrados de notas de crédito: quedan como evento propio, de
      // solo lectura, para que se vea qué cambió aunque el movimiento ya diga otra cosa.
      (o.cambios || []).forEach((c) => {
        const borrado = c.accion === "eliminado";
        const que = c.sobre === "credito-aplicado"
          ? `Crédito aplicado${c.ncNumero ? " de la " + c.ncNumero : ""} ${borrado ? "eliminado" : "editado"}`
          : `Nota de crédito${c.ncNumero ? " " + c.ncNumero : ""} ${borrado ? "eliminada" : "editada"}`;
        items.push({
          ts: c.ts, type: "cambio", orderId: o.id,
          badgeLabel: borrado ? "Eliminado" : "Editado",
          label: `${que} · remito ${remitoNum}`,
          text: describirCambio(c) || null,
          extra: c.por ? `Hecho por ${c.por}` : null,
        });
      });
      if (o.adminNotes && o.adminNotes.trim()) {
        items.push({
          ts: o.ts, type: "nota-interna", orderId: o.id,
          label: `Nota interna · remito ${remitoNum}`,
          text: o.adminNotes,
        });
      }
    });
    return items.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  }, [customer.orders]);

  const historyBadge = {
    pedido: { label: "Pedido", bg: "var(--bg-2)", color: "var(--ink-2)" },
    pago: { label: "Pago", bg: "#e8f6ee", color: "#2a9d5c" },
    "credito-aplicado": { label: "Crédito aplicado", bg: "#eaf3fb", color: "#1c6cae" },
    "nota-credito": { label: "Nota de crédito", bg: "#eaf3fb", color: "#1c6cae" },
    "nota-interna": { label: "Nota interna", bg: "var(--bg-2)", color: "var(--ink-3)" },
    cambio: { label: "Editado", bg: "#fdf3e1", color: "#a3620a" },
  };

  const openHistoryItem = (it) => {
    if (it.type === "nota-credito") setCreditNoteOrderId(it.orderId);
    else if (it.type === "pago" || it.type === "credito-aplicado" || it.type === "pedido") setPaymentOrderId(it.orderId);
  };

  // ---------------------------------------------------------------------
  // Borrar un evento del historial (solo usuarios con acceso total)
  // ---------------------------------------------------------------------
  // El historial no es una tabla propia: se arma leyendo los pedidos. Borrar un
  // evento significa entonces reescribir el pedido del que salió.
  //   pago / crédito aplicado → sale de o.payments y se recalcula el estado
  //   nota de crédito         → sale de o.creditNotes y, además, se deshacen los
  //                             pagos esCredito que generó (una nota general los
  //                             reparte entre varios pedidos del cliente)
  //   nota interna            → se vacía o.adminNotes
  //   pedido                  → se elimina el pedido entero, con todo lo suyo
  // Es irreversible: no hay papelera, por eso pasa antes por el modal de aviso.
  const esAccesoTotal = store.me?.rol === "superadmin";
  const [borrarItem, setBorrarItem] = useStateA(null);
  const [editarItem, setEditarItem] = useStateA(null);

  const borrarEvento = (it) => {
    if (!esAccesoTotal || !it) return;
    const order = store.orders.find(o => o.id === it.orderId);
    if (!order) { alert("El pedido de este movimiento ya no está en el panel. Recargá la página."); return; }

    if (it.type === "pedido") {
      const eraElUltimo = (customer.orders || []).length <= 1;
      store.deleteOrder(order.id);
      if (eraElUltimo) onClose();
      return;
    }

    if (it.type === "nota-interna") {
      store.updateOrderPayments(order.id, {
        payments: order.payments || [],
        paymentStatus: order.paymentStatus,
        adminNotes: "",
      });
      return;
    }

    if (it.type === "pago" || it.type === "credito-aplicado") {
      const pagos = order.payments || [];
      const target = pagos[it.payIdx];
      // El índice viene del render: si el pedido cambió en el medio (otro pago,
      // otra pestaña), mejor abortar que borrar el movimiento equivocado.
      const coincide = target
        && (Number(target.monto) || 0) === (Number(it.amount) || 0)
        && (target.ts || order.ts) === it.ts;
      if (!coincide) { alert("El pedido cambió desde que se abrió la ficha. Cerrá y volvé a entrar para eliminar este movimiento."); return; }
      const payments = pagos.filter((_, i) => i !== it.payIdx);
      const datos = {
        payments,
        paymentStatus: statusTrasPagos(order, payments),
        adminNotes: order.adminNotes || "",
      };
      if (it.type === "credito-aplicado") {
        datos.cambios = conCambio(order, nuevoCambio(store, {
          accion: "eliminado", sobre: "credito-aplicado",
          ncId: target.ncId || null, ncNumero: numeroNotaDelPago(target, customer.orders),
          antes: { monto: Number(target.monto) || 0, fecha: target.fecha || ymdAFechaAR(tsAYmd(target.ts || order.ts)), notas: target.notas || "" },
        }));
      }
      store.updateOrderPayments(order.id, datos);
      return;
    }

    if (it.type === "nota-credito") {
      const esPagoDeLaNota = (p) => pagoDeLaNota(p, it.ncId, it.ncNumero);
      const mismaNota = (n) => (it.ncId ? n.id === it.ncId : n.numero === it.ncNumero);

      (customer.orders || []).forEach((o) => {
        if (o.id === order.id) return; // el pedido host se guarda aparte, con la nota
        if (!(o.payments || []).some(esPagoDeLaNota)) return;
        const payments = (o.payments || []).filter(p => !esPagoDeLaNota(p));
        store.updateOrderPayments(o.id, {
          payments,
          paymentStatus: statusTrasPagos(o, payments),
          adminNotes: o.adminNotes || "",
        });
      });

      const notas = (order.creditNotes || []).filter(n => !mismaNota(n));
      const hostPayments = (order.payments || []).filter(p => !esPagoDeLaNota(p));
      const borrada = (order.creditNotes || []).find(mismaNota);
      const patchHost = {
        payments: hostPayments,
        paymentStatus: statusTrasPagos(order, hostPayments),
      };
      if (borrada) {
        patchHost.cambios = conCambio(order, nuevoCambio(store, {
          accion: "eliminado", sobre: "nota-credito", ncId: borrada.id, ncNumero: borrada.numero || borrada.id,
          antes: {
            monto: Number(borrada.monto) || 0, aplicado: Number(borrada.aplicado) || 0,
            fecha: borrada.fecha || ymdAFechaAR(tsAYmd(borrada.ts)), motivo: borrada.motivo || "",
          },
        }));
      }
      store.updateOrderCreditNotes(order.id, notas, patchHost);
      return;
    }
  };

  // Qué se lleva puesto cada borrado, en castellano, para el modal de aviso.
  const avisoBorrado = (it) => {
    if (!it) return { titulo: "", detalle: "" };
    const remito = store.orders.find(o => o.id === it.orderId);
    const num = remito?.remito?.numero || it.orderId;
    if (it.type === "pedido") return {
      titulo: "Eliminar el pedido",
      detalle: `Se borra el pedido del remito ${num} de la base de datos, junto con sus pagos y notas de crédito. Los totales del cliente se recalculan sin él.`,
    };
    if (it.type === "pago") return {
      titulo: "Eliminar el pago",
      detalle: `Se borra el pago de ${fmtPrice(it.amount || 0)} del remito ${num}. El saldo pendiente vuelve a subir por ese importe.`,
    };
    if (it.type === "credito-aplicado") return {
      titulo: "Deshacer el crédito aplicado",
      detalle: `Se borra la aplicación de ${fmtPrice(it.amount || 0)} sobre el remito ${num}: el saldo vuelve a subir y ese crédito queda otra vez disponible para el cliente.`,
    };
    if (it.type === "nota-credito") return {
      titulo: "Eliminar la nota de crédito",
      detalle: `Se borra la nota ${it.ncNumero || ""} por ${fmtPrice(it.amount || 0)} y el crédito que generó. Los saldos que había descontado vuelven a quedar pendientes. El PDF ya descargado o entregado al cliente no se puede recuperar desde el panel.`,
    };
    if (it.type === "nota-interna") return {
      titulo: "Eliminar la nota interna",
      detalle: `Se borra la nota interna cargada en el remito ${num}. No afecta saldos ni pagos.`,
    };
    return { titulo: "Eliminar el movimiento", detalle: "" };
  };

  return (
    <div style={{ padding: 24 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 }}>
        <div>
          <h3 style={{ fontFamily: "var(--display)", fontSize: 22, fontWeight: 500, margin: 0 }}>{customer.name}</h3>
          <div style={{ fontSize: 12, color: "var(--ink-3)", marginTop: 4 }}>
            {customer.dni && <span>DNI {customer.dni} · </span>}
            {customer.email && <span>{customer.email} · </span>}
            {customer.contact && <span>{customer.contact}</span>}
          </div>
          {(customer.domicilio || customer.city) && (
            <div style={{ fontSize: 12, color: "var(--ink-3)" }}>
              📍 {unirDomicilio(customer.domicilio, customer.city, customer.postalCode)}
            </div>
          )}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {puedeCobrar && (
            <button
              className="btn-primary"
              style={{ fontSize: 12, padding: "8px 14px", opacity: customer.totalPending > 0 ? 1 : 0.5 }}
              onClick={() => setGeneralOpen(true)}
              disabled={customer.totalPending <= 0}
              title="Registrar un pago que se reparte entre todos los pedidos con saldo del cliente"
            >
              Registrar pago general
            </button>
          )}
          {puedeCredito && (
            <button
              style={{
                fontSize: 12, fontWeight: 700, letterSpacing: "0.04em", padding: "8px 14px",
                borderRadius: 6, border: "1.5px solid #1c6cae", background: "transparent", color: "#1c6cae", cursor: "pointer",
              }}
              onClick={() => setGeneralNCOpen(true)}
              title="Emitir una nota de crédito general: el total se descuenta de los saldos pendientes del cliente, del pedido más antiguo al más nuevo"
            >
              Nota de crédito general
            </button>
          )}
          <button className="icon-btn" onClick={onClose}><Icon.close width="16" height="16"/></button>
        </div>
      </div>

      {/* "Saldo pendiente" ya tiene descontado lo pagado de más (por eso coincide
          con el "Total de deuda" de los modales de cobro). No se muestra un
          "Pagado de más" aparte: este resumen se le enseña a la clienta y le
          generaba confusión; comprado − pagado = saldo cierra sin él. */}
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${3 + (creditAvail > 0 ? 1 : 0)}, 1fr)`, gap: 12, marginBottom: 16 }}>
        <CCStat label="Total comprado" value={fmtPrice(customer.totalSpent)}/>
        <CCStat label="Total pagado"   value={fmtPrice(customer.totalPaid)} color="#2a9d5c"/>
        <CCStat label="Saldo pendiente" value={fmtPrice(customer.totalPending)} color={customer.totalPending > 0 ? "#c0392b" : "#2a9d5c"}/>
        {creditAvail > 0 && <CCStat label="Crédito disponible" value={fmtPrice(creditAvail)} color="#1c6cae"/>}
      </div>

      {/* Con un período puesto, arriba se lee la cuenta entera y abajo solo el
          tramo: sin este aviso parecen dos números peleados por lo mismo. */}
      {periodoBounds && orders.length !== (customer.orders || []).length && (
        <div style={{ marginBottom: 14, padding: "9px 12px", background: "var(--bg-2)", border: "1px solid var(--line-2)", borderRadius: "var(--radius)", fontSize: 12, color: "var(--ink-3)" }}>
          Los totales de arriba son de la cuenta completa. Abajo se ven los {orders.length} de {(customer.orders || []).length} movimientos que entran en el período elegido.
        </div>
      )}

      {/* Barra de acción para pago múltiple */}
      {puedeCobrar && selectedIds.size > 0 && (
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", marginBottom: 12, background: "var(--primary-soft)", borderRadius: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--primary)" }}>
            {selectedIds.size} pedido{selectedIds.size !== 1 ? "s" : ""} seleccionado{selectedIds.size !== 1 ? "s" : ""}
          </span>
          <button className="btn-primary" style={{ fontSize: 12, padding: "6px 14px" }} onClick={() => setBulkOpen(true)}>
            Registrar pago a {selectedIds.size} pedido{selectedIds.size !== 1 ? "s" : ""}
          </button>
          <button className="btn-ghost" style={{ fontSize: 12 }} onClick={() => setSelectedIds(new Set())}>Limpiar</button>
        </div>
      )}

      {orders.length === 0 ? (
        <div style={{ padding: 30, textAlign: "center", color: "var(--ink-3)" }}>Sin pedidos en el período seleccionado.</div>
      ) : (
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr>
              <th style={{ width: 32 }}><input type="checkbox" checked={allSelected} onChange={toggleAll} title="Seleccionar todos" style={{ cursor: "pointer" }}/></th>
              <th>Fecha</th><th>Remito</th><th style={{textAlign:"right"}}>Monto</th>
              <th style={{textAlign:"right"}}>Pagado</th><th style={{textAlign:"right"}}>Saldo</th>
              <th style={{textAlign:"right"}} title="Días desde la fecha del remito, solo si tiene saldo">Días</th>
              <th>Estado</th><th></th>
            </tr></thead>
            <tbody>
              {pagCuenta.visibles.map(o => {
                const total = Number(o.total) || 0;
                const paid = (o.payments || []).reduce((s, p) => s + (Number(p.monto)||0), 0);
                const saldo = total - paid;
                const status = o.paymentStatus || (saldo === 0 ? "pagado" : paid > 0 ? "parcial" : "pendiente");
                const statusColor = statusColorMap[status] || "var(--ink-3)";
                return (
                  <tr key={o.id} style={selectedIds.has(o.id) ? { background: "var(--primary-soft)" } : undefined}>
                    <td><input type="checkbox" checked={selectedIds.has(o.id)} onChange={() => toggleSel(o.id)} style={{ cursor: "pointer" }}/></td>
                    <td style={{ fontSize: 12 }}>{new Date(o.ts).toLocaleDateString("es-AR", {day:"2-digit", month:"short", year:"2-digit"})}</td>
                    <td className="mono" style={{ fontSize: 11 }}>
                      {puedeVerRemito ? (
                        <button
                          type="button"
                          onClick={() => setRemitoOrderId(o.id)}
                          title="Abrir el remito"
                          style={{
                            font: "inherit", fontSize: 11, padding: 0, border: 0, background: "none",
                            color: "var(--primary)", textDecoration: "underline", textUnderlineOffset: 2,
                            cursor: "pointer",
                          }}
                        >
                          {o.remito?.numero || o.id}
                        </button>
                      ) : (o.remito?.numero || o.id)}
                    </td>
                    <td className="mono" style={{ textAlign: "right" }}>{fmtPrice(total)}</td>
                    <td className="mono" style={{ textAlign: "right", color: "#2a9d5c" }}>{fmtPrice(paid)}</td>
                    <td className="mono" style={{ textAlign: "right", fontWeight: saldo > 0 ? 700 : 400, color: saldo > 0 ? "#c0392b" : "var(--ink-3)" }}>{fmtPrice(saldo)}</td>
                    {saldo > 0.5 && status !== "anulado" ? (
                      <td className="mono" style={{ textAlign: "right", fontWeight: 700, color: colorDiasDeuda(diasDesde(o.ts)), whiteSpace: "nowrap" }}>{labelDias(diasDesde(o.ts))}</td>
                    ) : (
                      <td style={{ textAlign: "right", color: "var(--ink-3)" }}>—</td>
                    )}
                    <td><span style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: statusColor }}>{statusTextMap[status] || status}</span></td>
                    <td>
                      <div style={{ display: "flex", gap: 6, justifyContent: "flex-end", flexWrap: "wrap" }}>
                        <button
                          onClick={() => setPaymentOrderId(o.id)}
                          style={{
                            fontSize: 11, fontWeight: 700, letterSpacing: "0.04em",
                            padding: "6px 14px", borderRadius: 6,
                            border: "1.5px solid var(--primary)",
                            background: status === "pagado" ? "transparent" : "var(--primary)",
                            color: status === "pagado" ? "var(--primary)" : "white",
                            cursor: "pointer", textTransform: "uppercase",
                          }}
                        >
                          {status === "pagado" || !puedeCobrar ? "Ver pagos" : "Registrar pago"}
                        </button>
                        {puedeCredito && creditAvail > 0 && saldo > 0 && status !== "anulado" && (
                          <button
                            onClick={() => applyCreditToOrder(o)}
                            title="Descontar el crédito disponible del cliente de este pedido"
                            style={{
                              fontSize: 11, fontWeight: 700, letterSpacing: "0.04em",
                              padding: "6px 12px", borderRadius: 6,
                              border: "1.5px solid #1c6cae", background: "transparent", color: "#1c6cae",
                              cursor: "pointer", textTransform: "uppercase",
                            }}
                          >
                            Aplicar crédito
                          </button>
                        )}
                        {puedeCredito && (
                          <button
                            onClick={() => setCreditNoteOrderId(o.id)}
                            title="Emitir una nota de crédito por productos fallados/devueltos: genera el remito con el detalle y descuenta el total del saldo de este pedido"
                            style={{
                              fontSize: 11, fontWeight: 700, letterSpacing: "0.04em",
                              padding: "6px 12px", borderRadius: 6,
                              border: "1.5px solid var(--line-2)", background: "transparent", color: "var(--ink-2)",
                              cursor: "pointer", textTransform: "uppercase",
                            }}
                          >
                            Nota de crédito
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
              <Paginador pag={pagCuenta}/>
        </div>
      )}

      <div style={{ marginTop: 28 }}>
        <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ink-3)", fontWeight: 700, marginBottom: 8 }}>
          Historial de la cuenta · {historyItems.length} evento{historyItems.length !== 1 ? "s" : ""}
        </div>
        {historyItems.length === 0 ? (
          <p style={{ fontSize: 12, color: "var(--ink-3)" }}>Sin actividad registrada.</p>
        ) : (
          <div style={{ border: "1px solid var(--line)", borderRadius: 8, maxHeight: 380, overflowY: "auto" }}>
            {historyItems.map((it, i) => {
              const badge = { ...historyBadge[it.type], ...(it.badgeLabel ? { label: it.badgeLabel } : {}) };
              // Un cambio registrado es de solo lectura: no se abre, no se edita ni se borra.
              const esCambio = it.type === "cambio";
              const clickable = it.type !== "nota-interna" && !esCambio;
              return (
                <div
                  key={i}
                  onClick={clickable ? () => openHistoryItem(it) : undefined}
                  style={{
                    display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10,
                    padding: "10px 14px", borderBottom: i < historyItems.length - 1 ? "1px solid var(--line)" : "none",
                    cursor: clickable ? "pointer" : "default",
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span style={{
                        fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em",
                        padding: "2px 6px", borderRadius: 4, background: badge.bg, color: badge.color,
                      }}>{badge.label}</span>
                      <span style={{ fontSize: 11, color: "var(--ink-3)" }}>
                        {new Date(it.ts).toLocaleDateString("es-AR", { day: "2-digit", month: "short", year: "numeric" })}
                        {esCambio && ` · ${new Date(it.ts).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false })} h`}
                      </span>
                    </div>
                    <div style={{ fontSize: 13, marginTop: 4 }}>{it.label}</div>
                    {it.text && <div style={{ fontSize: 12, color: "var(--ink-2)", marginTop: 2, fontStyle: "italic" }}>{it.text}</div>}
                    {it.extra && <div style={{ fontSize: 11, color: "#1c6cae", marginTop: 2 }}>{it.extra}</div>}
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
                    {typeof it.amount === "number" && (
                      <span className="mono" style={{ fontSize: 12, fontWeight: 700 }}>{fmtPrice(it.amount)}</span>
                    )}
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      {puedeVerRemito && (
                        <button
                          onClick={(e) => { e.stopPropagation(); setRemitoOrderId(it.orderId); }}
                          title="Abrir el remito al que corresponde este movimiento"
                          style={{
                            fontSize: 11, fontWeight: 600, padding: "3px 8px", borderRadius: 4,
                            border: "1px solid var(--line-2)", background: "white",
                            color: "var(--ink-2)", cursor: "pointer", whiteSpace: "nowrap",
                          }}
                        >
                          Remito
                        </button>
                      )}
                      {clickable && <span style={{ fontSize: 11, color: "var(--primary)", fontWeight: 600 }}>Ver →</span>}
                      {esAccesoTotal && !esCambio && (
                        <button
                          onClick={(e) => { e.stopPropagation(); setEditarItem(it); }}
                          title="Editar este movimiento"
                          aria-label="Editar este movimiento"
                          style={{
                            display: "flex", alignItems: "center", justifyContent: "center",
                            width: 26, height: 26, padding: 0, borderRadius: 4,
                            border: "1px solid var(--line-2)", background: "white",
                            color: "var(--ink-2)", cursor: "pointer", flexShrink: 0,
                          }}
                        >
                          <Icon.edit width="13" height="13"/>
                        </button>
                      )}
                      {esAccesoTotal && !esCambio && (
                        <button
                          onClick={(e) => { e.stopPropagation(); setBorrarItem(it); }}
                          title="Eliminar este movimiento del historial"
                          aria-label="Eliminar este movimiento del historial"
                          style={{
                            display: "flex", alignItems: "center", justifyContent: "center",
                            width: 26, height: 26, padding: 0, borderRadius: 4,
                            border: "1px solid var(--line-2)", background: "white",
                            color: "#c0392b", cursor: "pointer", flexShrink: 0,
                          }}
                        >
                          <Icon.trash width="14" height="14"/>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {paymentOrder && (
        <PaymentModal
          order={paymentOrder}
          store={store}
          onClose={() => setPaymentOrderId(null)}
          onVerRemito={puedeVerRemito ? () => setRemitoOrderId(paymentOrder.id) : undefined}
        />
      )}
      {remitoOrder && (
        <RemitoModal
          store={store}
          order={remitoOrder}
          readOnly={remitoOrder.status === "entregado" || remitoOrder.status === "anulado" || !puedeEditarRemito}
          onClose={() => setRemitoOrderId(null)}
        />
      )}
      {bulkOpen && (
        <BulkPaymentModal
          orders={selectedOrders}
          store={store}
          onClose={() => setBulkOpen(false)}
          onDone={() => { setBulkOpen(false); setSelectedIds(new Set()); }}
        />
      )}
      {creditNoteOrder && (
        <CreditNoteModal order={creditNoteOrder} store={store} onClose={() => setCreditNoteOrderId(null)}/>
      )}
      {generalOpen && (
        <GeneralPaymentModal
          customer={customer}
          orders={customer.orders}
          store={store}
          onClose={() => setGeneralOpen(false)}
          onDone={() => setGeneralOpen(false)}
        />
      )}
      {editarItem && (
        <EditarMovimientoModal
          item={editarItem}
          customer={customer}
          store={store}
          onClose={() => setEditarItem(null)}
          onEditarRemito={puedeEditarRemito ? () => setRemitoOrderId(editarItem.orderId) : undefined}
        />
      )}
      {borrarItem && (() => {
        const aviso = avisoBorrado(borrarItem);
        return (
          <div className="modal-overlay" onClick={() => setBorrarItem(null)}>
            <div className="modal" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-head">
                <h3>{aviso.titulo}</h3>
                <button className="icon-btn" onClick={() => setBorrarItem(null)}><Icon.close width="16" height="16"/></button>
              </div>
              <div className="modal-body">
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>{borrarItem.label}</div>
                {borrarItem.text && (
                  <div style={{ fontSize: 12, color: "var(--ink-2)", fontStyle: "italic", marginBottom: 10 }}>{borrarItem.text}</div>
                )}
                <p style={{ fontSize: 13, color: "var(--ink-2)", lineHeight: 1.6, margin: "10px 0 0" }}>{aviso.detalle}</p>
                <p style={{ fontSize: 12, color: "#c0392b", fontWeight: 700, margin: "12px 0 0" }}>
                  Esta acción no se puede deshacer.
                </p>
              </div>
              <div className="modal-foot">
                <button className="btn-ghost" onClick={() => setBorrarItem(null)}>Cancelar</button>
                <button
                  onClick={() => { borrarEvento(borrarItem); setBorrarItem(null); }}
                  style={{
                    fontSize: 12, fontWeight: 700, letterSpacing: "0.04em", textTransform: "uppercase",
                    padding: "10px 18px", borderRadius: 6, border: "1.5px solid #c0392b",
                    background: "#c0392b", color: "white", cursor: "pointer",
                  }}
                >
                  Eliminar
                </button>
              </div>
            </div>
          </div>
        );
      })()}
      {generalNCOpen && (
        <GeneralCreditNoteModal
          customer={customer}
          orders={customer.orders}
          store={store}
          onClose={() => setGeneralNCOpen(false)}
          onDone={() => setGeneralNCOpen(false)}
        />
      )}
    </div>
  );
}

// Genera un comprobante de pago imprimible / PDF con la estética del modal.
// El <title> del documento define el nombre de archivo sugerido al guardar como PDF.
function printComprobantePago({ titulo, cliente, remito, dni, fecha, total, totalPaid, saldo, paymentStatus, payments, adminNotes }) {
  const money = (n) => "$ " + (Number(n) || 0).toLocaleString("es-AR");
  const statusLabels = { pendiente: "Pendiente", parcial: "Pago parcial", pagado: "Pagado", anulado: "Anulado", "cuenta-corriente": "Cuenta corriente" };
  const statusColors = { pendiente: "#c0392b", parcial: "#e8a317", pagado: "#2a9d5c", anulado: "#8a8a8a", "cuenta-corriente": "#1c6cae" };
  const estadoLbl = statusLabels[paymentStatus] || paymentStatus || "—";
  const estadoCol = statusColors[paymentStatus] || "#333";
  const logoUrl = window.location.origin + "/assets/logo-vertical.png";

  const pagosRows = (payments || []).length
    ? payments.map((p) => `
      <tr>
        <td style="border:1px solid #ddd;padding:7px 10px;font-size:12px">${p.fecha || ""}</td>
        <td style="border:1px solid #ddd;padding:7px 10px;font-size:12px;text-align:right;font-family:monospace">${money(p.monto)}</td>
        <td style="border:1px solid #ddd;padding:7px 10px;font-size:12px">${p.metodo || ""}</td>
        <td style="border:1px solid #ddd;padding:7px 10px;font-size:12px;color:#555">${[p.comprobante, p.notas].filter(Boolean).join(" · ")}</td>
      </tr>`).join("")
    : `<tr><td colspan="4" style="border:1px solid #ddd;padding:12px;text-align:center;color:#888;font-size:12px">Sin pagos registrados</td></tr>`;

  const card = (label, value, color) => `
    <div style="flex:1;border:1px solid #e5e5e5;border-radius:8px;padding:12px 14px;background:#fafafa">
      <div style="font-size:10px;text-transform:uppercase;letter-spacing:0.08em;color:#888;font-weight:700">${label}</div>
      <div style="font-size:18px;font-weight:700;font-family:monospace;color:${color || "#222"};margin-top:3px">${value}</div>
    </div>`;

  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8">
<title>${titulo}</title>
<style>
  * { margin:0; padding:0; box-sizing:border-box; }
  @page { size: A4; margin: 14mm; }
  body { font-family: Arial, Helvetica, sans-serif; color:#222; padding:24px; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
</style></head><body>
  <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #333;padding-bottom:14px;margin-bottom:18px">
    <div>
      <div style="font-size:22px;font-weight:800;letter-spacing:0.02em">RECIBO DE PAGO</div>
      <div style="font-size:14px;font-weight:700;margin-top:8px">${cliente}${dni ? ` <span style="font-size:12px;font-weight:600;color:#666">— DNI ${dni}</span>` : ""}</div>
      <div style="font-size:12px;color:#666;margin-top:2px">Remito ${remito} · ${fecha}</div>
    </div>
    <img src="${logoUrl}" alt="Somos Setas" style="max-height:60px" onerror="this.style.display='none'"/>
  </div>

  <div style="display:flex;gap:12px;margin-bottom:18px">
    ${card("Monto total", money(total))}
    ${card("Pagado", money(totalPaid), "#2a9d5c")}
    ${card("Saldo", money(saldo), saldo > 0 ? "#c0392b" : "#2a9d5c")}
  </div>

  <div style="margin-bottom:16px;font-size:13px">
    <span style="color:#888;text-transform:uppercase;letter-spacing:0.06em;font-size:11px;font-weight:700">Estado del pago:</span>
    <span style="font-weight:700;color:${estadoCol};margin-left:8px;text-transform:uppercase">${estadoLbl}</span>
  </div>

  <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.06em;color:#888;font-weight:700;margin-bottom:6px">Pagos registrados</div>
  <table style="width:100%;border-collapse:collapse;margin-bottom:18px">
    <tr style="background:#eee">
      <th style="border:1px solid #ddd;padding:7px 10px;font-size:11px;text-align:left">Fecha</th>
      <th style="border:1px solid #ddd;padding:7px 10px;font-size:11px;text-align:right">Monto</th>
      <th style="border:1px solid #ddd;padding:7px 10px;font-size:11px;text-align:left">Método</th>
      <th style="border:1px solid #ddd;padding:7px 10px;font-size:11px;text-align:left">Comprobante / notas</th>
    </tr>
    ${pagosRows}
  </table>

  ${adminNotes ? `<div style="border:1px solid #e5e5e5;border-radius:8px;padding:12px 14px;background:#fafafa;font-size:12px"><strong>Notas:</strong> ${adminNotes}</div>` : ""}

  <div style="margin-top:26px;font-size:10px;color:#999;text-align:center">Generado desde el panel de Somos Setas · ${new Date().toLocaleString("es-AR")}</div>
  <script>window.onload=function(){window.print();}<\/script>
</body></html>`;

  const win = window.open("", "_blank", "width=900,height=720");
  if (win) { win.document.write(html); win.document.close(); }
}

function PaymentModal({ order, store, onClose, onVerRemito }) {
  const [payments, setPayments] = useStateA(order.payments || []);
  const [paymentStatus, setPaymentStatus] = useStateA(order.paymentStatus || "pendiente");
  const [adminNotes, setAdminNotes] = useStateA(order.adminNotes || "");
  const [saved, setSaved] = useStateA(false);

  const total = Number(order.total) || 0;
  const totalPaid = payments.reduce((s, p) => s + (Number(p.monto)||0), 0);
  const saldo = total - totalPaid;

  const clienteName = order.name || order.remito?.cliente || "Cliente";
  const remitoNum = order.remito?.numero || order.id;
  const comprobanteTitulo = `Recibo de pago - ${clienteName} - ${remitoNum}`;

  const addPayment = () => setPayments(prev => [...prev, {
    ts: Date.now(),
    fecha: new Date().toLocaleDateString("es-AR", {day:"2-digit", month:"2-digit", year:"numeric"}),
    monto: saldo > 0 ? saldo : 0,
    metodo: "Transferencia",
    notas: "",
  }]);
  const updatePay = (idx, field, val) => setPayments(prev => prev.map((p, i) => i === idx ? { ...p, [field]: val } : p));
  const removePay = (idx) => setPayments(prev => prev.filter((_, i) => i !== idx));

  // Auto-derivar status según saldo. No se pisan los estados manuales "anulado"
  // ni "cuenta-corriente" (pago diferido, definido a mano).
  useEffectA(() => {
    if (paymentStatus === "anulado" || paymentStatus === "cuenta-corriente") return;
    if (saldo <= 0 && totalPaid > 0) setPaymentStatus("pagado");
    else if (totalPaid > 0) setPaymentStatus("parcial");
    else setPaymentStatus("pendiente");
  }, [totalPaid, saldo]);

  const save = () => {
    store.updateOrderPayments(order.id, {
      payments: payments.map(p => ({ ...p, monto: Number(p.monto) || 0 })),
      paymentStatus,
      adminNotes,
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };

  const descargarPDF = () => printComprobantePago({
    titulo: comprobanteTitulo, cliente: clienteName, remito: remitoNum,
    dni: order.dni || order.remito?.dni || "", fecha: order.remito?.fecha || new Date().toLocaleDateString("es-AR"),
    total, totalPaid, saldo, paymentStatus,
    payments: payments.map(p => ({ ...p, monto: Number(p.monto) || 0 })),
    adminNotes,
  });

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 820 }}>
        <div className="modal-head">
          <h3 style={{ fontSize: 20 }}>Recibo de pago - {clienteName} - {remitoNum}</h3>
          <button className="icon-btn" onClick={onClose}><Icon.close width="18" height="18"/></button>
        </div>
        <div className="modal-body">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, marginBottom: 20 }}>
            <CCStat label="Monto total" value={fmtPrice(total)}/>
            <CCStat label="Pagado" value={fmtPrice(totalPaid)} color="#2a9d5c"/>
            <CCStat label="Saldo" value={fmtPrice(saldo)} color={saldo > 0 ? "#c0392b" : "#2a9d5c"}/>
          </div>

          <div className="field">
            <label>Estado del pago</label>
            <select value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value)}>
              <option value="pendiente">Pendiente</option>
              <option value="parcial">Pago parcial</option>
              <option value="pagado">Pagado</option>
              <option value="cuenta-corriente">Cuenta corriente</option>
              <option value="anulado">Anulado</option>
            </select>
          </div>

          <div style={{ marginTop: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
              <strong>Pagos registrados</strong>
              <button className="btn-ghost" onClick={addPayment} style={{ fontSize: 12 }}>+ Agregar pago</button>
            </div>
            {payments.length === 0 ? (
              <p style={{ fontSize: 12, color: "var(--ink-3)" }}>No hay pagos registrados.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {payments.map((p, i) => (
                  <div key={i}>
                    <div style={{ display: "grid", gridTemplateColumns: "96px 1fr 1fr 1.1fr 1.3fr 26px", gap: 6, alignItems: "center", padding: 8, border: "1px solid var(--line)", borderRadius: 6 }}>
                      <input type="text" value={p.fecha} onChange={(e) => updatePay(i, "fecha", e.target.value)} placeholder="dd/mm/aaaa" style={{ fontSize: 12 }}/>
                      <input type="number" value={p.monto} onChange={(e) => updatePay(i, "monto", e.target.value)} placeholder="Monto" style={{ fontSize: 12, textAlign: "right" }}/>
                      <select value={p.metodo} onChange={(e) => updatePay(i, "metodo", e.target.value)} style={{ fontSize: 12 }}>
                        <OpcionesMetodoPago actual={p.metodo}/>
                      </select>
                      <input type="text" value={p.comprobante || ""} onChange={(e) => updatePay(i, "comprobante", e.target.value)} placeholder="Comprobante" style={{ fontSize: 12 }}/>
                      <input type="text" value={p.notas} onChange={(e) => updatePay(i, "notas", e.target.value)} placeholder="Notas" style={{ fontSize: 12 }}/>
                      <button onClick={() => removePay(i)} style={{ background: "none", border: "none", color: "var(--ink-3)", cursor: "pointer", fontSize: 18 }}>×</button>
                    </div>
                    {/* Quién lo cargó y cuándo: la fecha de arriba es la del cobro, que
                        puede ser de hace meses. Esto es la marca de auditoría. */}
                    {p.registradoPor && (
                      <div style={{ fontSize: 10, color: "var(--ink-3)", padding: "3px 9px 0" }}>
                        Cargado por {p.registradoPor}{p.registradoTs ? ` el ${new Date(p.registradoTs).toLocaleDateString("es-AR")}` : ""}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="field" style={{ marginTop: 16 }}>
            <label>Notas administrativas</label>
            <textarea rows="2" value={adminNotes} onChange={(e) => setAdminNotes(e.target.value)} placeholder="Observaciones internas…"/>
          </div>
        </div>
        <div className="modal-foot">
          <button className="btn-ghost" onClick={onClose}>Cerrar</button>
          {onVerRemito && (
            <button
              className="btn-ghost"
              onClick={() => { onClose(); onVerRemito(); }}
              title="Ver el remito de este pedido"
            >
              Ver remito
            </button>
          )}
          <button className="btn-ghost" onClick={descargarPDF}>Descargar PDF</button>
          {store.can("pagos.registrar") && (
            <button className="btn-primary" onClick={save}>{saved ? "✓ Guardado" : "Guardar pagos"}</button>
          )}
        </div>
      </div>
    </div>
  );
}

// Registra un pago para VARIOS pedidos a la vez (control de pagos).
// Para cada pedido con saldo pendiente agrega un pago por su saldo y lo marca pagado.
function BulkPaymentModal({ orders, store, onClose, onDone }) {
  const [fecha, setFecha] = useStateA(new Date().toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" }));
  const [metodo, setMetodo] = useStateA("Transferencia");
  const [notas, setNotas] = useStateA("");

  const conSaldo = (orders || []).map(o => {
    const total = Number(o.total) || 0;
    const paid = (o.payments || []).reduce((s, p) => s + (Number(p.monto) || 0), 0);
    return { o, total, paid, saldo: total - paid };
  }).filter(x => x.saldo > 0);

  const totalARegistrar = conSaldo.reduce((s, x) => s + x.saldo, 0);

  const confirmar = () => {
    conSaldo.forEach(({ o, saldo }) => {
      const nuevoPago = { ts: Date.now(), fecha, monto: saldo, metodo, notas: notas || "Pago múltiple" };
      const nuevosPagos = [...(o.payments || []), nuevoPago].map(p => ({ ...p, monto: Number(p.monto) || 0 }));
      store.updateOrderPayments(o.id, { payments: nuevosPagos, paymentStatus: "pagado", adminNotes: o.adminNotes || "" });
    });
    onDone && onDone();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
        <div className="modal-head">
          <h3 style={{ fontSize: 20 }}>Registrar pago múltiple</h3>
          <button className="icon-btn" onClick={onClose}><Icon.close width="18" height="18"/></button>
        </div>
        <div className="modal-body">
          <p style={{ fontSize: 13, color: "var(--ink-2)", marginBottom: 14 }}>
            Se registrará un pago por el saldo pendiente de cada pedido seleccionado y quedarán marcados como <strong>pagados</strong>.
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 12, marginBottom: 14 }}>
            <CCStat label="Pedidos con saldo" value={String(conSaldo.length)}/>
            <CCStat label="Total a registrar" value={fmtPrice(totalARegistrar)} color="#2a9d5c"/>
          </div>
          {conSaldo.length === 0 ? (
            <div style={{ padding: 16, textAlign: "center", color: "var(--ink-3)", fontSize: 13, background: "var(--bg-2)", borderRadius: 8 }}>
              Los pedidos seleccionados ya están saldados. No hay nada para registrar.
            </div>
          ) : (
            <>
              <div style={{ maxHeight: 160, overflowY: "auto", border: "1px solid var(--line)", borderRadius: 6, marginBottom: 14 }}>
                <table className="tbl">
                  <thead><tr><th>Remito</th><th style={{ textAlign: "right" }}>Saldo</th></tr></thead>
                  <tbody>
                    {conSaldo.map(({ o, saldo }) => (
                      <tr key={o.id}><td className="mono" style={{ fontSize: 11 }}>{o.remito?.numero || o.id}</td><td className="mono" style={{ textAlign: "right" }}>{fmtPrice(saldo)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="field-row" style={{ gap: 10 }}>
                <div className="field"><label>Fecha</label><input type="text" value={fecha} onChange={(e) => setFecha(e.target.value)} placeholder="dd/mm/aaaa"/></div>
                <div className="field">
                  <label>Método</label>
                  <select value={metodo} onChange={(e) => setMetodo(e.target.value)}>
                    <OpcionesMetodoPago actual={metodo}/>
                  </select>
                </div>
              </div>
              <div className="field"><label>Notas (opcional)</label><input type="text" value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Ej. pagó todo junto"/></div>
            </>
          )}
        </div>
        <div className="modal-foot">
          <button className="btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="btn-primary" onClick={confirmar} disabled={conSaldo.length === 0}>Registrar {fmtPrice(totalARegistrar)}</button>
        </div>
      </div>
    </div>
  );
}

// =====================================================================
// NOTA DE CRÉDITO
// =====================================================================
// Normaliza una nota de crédito (nueva o vieja) a la forma con `lineas[]`.
// Las notas emitidas antes de esta versión guardaban un único ítem suelto
// (productName/presLabel/qty/monto), así que se reconstruye como una línea.
function creditNoteLines(n) {
  if (Array.isArray(n.lineas) && n.lineas.length) return n.lineas;
  const qty = Number(n.qty) || 1;
  const monto = Number(n.monto) || 0;
  return [{ productName: n.productName || "Crédito", presLabel: n.presLabel || "", qty, unit: qty ? monto / qty : monto, monto }];
}

// Opciones de producto para el editor de líneas: los ítems de los pedidos
// indicados. Con más de un pedido (nota general) se deduplican por
// producto+presentación+precio y se aclara de qué remito salieron.
function creditItemOptions(orders) {
  const multi = (orders || []).length > 1;
  const seen = new Set();
  const opts = [];
  (orders || []).forEach((o) => {
    const rem = o.remito?.numero || o.id;
    (o.items || []).forEach((it) => {
      const price = Number(it.price) || 0;
      const pres = it.presLabel || "";
      const k = `${it.productName}|${pres}|${price}`;
      if (multi && seen.has(k)) return;
      seen.add(k);
      opts.push({
        productName: it.productName, presLabel: pres, price,
        label: `${it.productName}${pres ? " — " + pres : ""} (${fmtPrice(price)})${multi ? " · " + rem : ""}`,
      });
    });
  });
  return opts;
}

const creditLineTotal = (l) => Math.max(0, (Number(l.qty) || 0) * (Number(l.unit) || 0));

function newCreditLine(options) {
  const o = options[0];
  return {
    key: Math.random().toString(36).slice(2),
    itemIdx: options.length ? "0" : "otro",
    freeText: "",
    qty: 1,
    unit: o ? o.price : 0,
  };
}

function creditLineDesc(l, options) {
  if (l.itemIdx === "otro") return { productName: (l.freeText || "").trim() || "Crédito", presLabel: "" };
  const o = options[Number(l.itemIdx)];
  return { productName: o ? o.productName : "Crédito", presLabel: o ? o.presLabel : "" };
}

// Editor del detalle a descontar (producto, cantidad, unitario, importe).
// Lo comparten la nota de crédito de un pedido y la nota de crédito general.
function CreditNoteLinesEditor({ options, lineas, setLineas }) {
  const setLinea = (key, patch) => setLineas(prev => prev.map(l => l.key === key ? { ...l, ...patch } : l));
  const removeLinea = (key) => setLineas(prev => prev.length > 1 ? prev.filter(l => l.key !== key) : prev);
  // Al elegir un ítem se precarga su precio unitario; en "otro" queda libre.
  const selectItem = (key, val) => {
    const o = val === "otro" ? null : options[Number(val)];
    setLinea(key, { itemIdx: val, unit: o ? o.price : 0 });
  };
  const total = lineas.reduce((s, l) => s + creditLineTotal(l), 0);
  // Mismas columnas para el encabezado y para cada fila del detalle. El producto
  // va en minmax(0, 1fr) —no un mínimo fijo— para que la grilla no desborde el
  // modal en pantallas angostas y absorba el ancho sobrante en las anchas.
  const cols = "minmax(0, 1fr) 80px 140px 140px 32px";
  const headStyle = { fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ink-3)", fontWeight: 700 };

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <strong style={{ fontSize: 14 }}>Detalle a descontar</strong>
        <button className="btn-ghost" onClick={() => setLineas(prev => [...prev, newCreditLine(options)])} style={{ fontSize: 12 }}>+ Agregar ítem</button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: cols, gap: 12, padding: "0 12px 8px", ...headStyle }}>
        <div>Producto / concepto</div>
        <div style={{ textAlign: "center" }}>Cant.</div>
        <div style={{ textAlign: "right" }}>Unitario</div>
        <div style={{ textAlign: "right" }}>Importe</div>
        <div/>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {lineas.map((l) => (
          <div key={l.key} style={{ border: "1px solid var(--line)", borderRadius: 8, padding: 12 }}>
            <div style={{ display: "grid", gridTemplateColumns: cols, gap: 12, alignItems: "center" }}>
              <select value={l.itemIdx} onChange={(e) => selectItem(l.key, e.target.value)} style={{ fontSize: 13 }}>
                {options.map((o, i) => (
                  <option key={i} value={String(i)}>{o.label}</option>
                ))}
                <option value="otro">Otro / texto libre…</option>
              </select>
              <input type="number" min={1} value={l.qty} title="Cantidad"
                onChange={(e) => setLinea(l.key, { qty: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                style={{ fontSize: 13, textAlign: "center" }}/>
              <input type="number" min={0} value={l.unit} title="Precio unitario"
                onChange={(e) => setLinea(l.key, { unit: e.target.value })}
                style={{ fontSize: 13, textAlign: "right" }}/>
              <div className="mono" style={{ fontSize: 15, textAlign: "right", fontWeight: 700 }}>{fmtPrice(creditLineTotal(l))}</div>
              <button onClick={() => removeLinea(l.key)} disabled={lineas.length === 1} title="Quitar ítem"
                style={{ background: "none", border: "none", color: "var(--ink-3)", cursor: lineas.length === 1 ? "default" : "pointer", fontSize: 20, opacity: lineas.length === 1 ? 0.3 : 1 }}>×</button>
            </div>
            {l.itemIdx === "otro" && (
              <input type="text" value={l.freeText} onChange={(e) => setLinea(l.key, { freeText: e.target.value })}
                placeholder="Descripción (ej. crédito por demora, producto fuera de catálogo…)"
                style={{ fontSize: 13, marginTop: 10, width: "100%" }}/>
            )}
          </div>
        ))}
      </div>

      <div style={{ display: "flex", justifyContent: "flex-end", gap: 14, alignItems: "baseline", marginTop: 16, paddingTop: 14, borderTop: "1px solid var(--line)" }}>
        <span style={{ ...headStyle, fontSize: 12 }}>Total a descontar</span>
        <span className="mono" style={{ fontSize: 24, fontWeight: 800, color: "#1c6cae" }}>{fmtPrice(total)}</span>
      </div>
    </>
  );
}

// Emite una nota de crédito por productos fallados/devueltos de un pedido.
// Funciona como un remito a la inversa: detalla ítem por ítem qué se descuenta,
// a cuánto y el total, y ese total se DESCUENTA del saldo pendiente del pedido
// (se registra como un pago con metodo "Nota de crédito", esCredito:true).
// Si la nota supera el saldo, el excedente queda como crédito disponible del
// cliente para aplicarlo a otro pedido con "Aplicar crédito".
function CreditNoteModal({ order, store, onClose }) {
  const options = useMemoA(() => creditItemOptions([order]), [order]);
  const [lineas, setLineas] = useStateA(() => [newCreditLine(options)]);
  const [motivo, setMotivo] = useStateA("");
  const [saved, setSaved] = useStateA(false);
  const [emitiendo, setEmitiendo] = useStateA(false);

  const notas = order.creditNotes || [];
  const clienteName = order.name || order.remito?.cliente || "Cliente";
  const remitoNum = order.remito?.numero || order.id;
  const dni = order.dni || order.remito?.dni || "";

  const totalPedido = Number(order.total) || 0;
  const pagado = (order.payments || []).reduce((s, p) => s + (Number(p.monto) || 0), 0);
  const saldoActual = totalPedido - pagado;

  const totalNC = lineas.reduce((s, l) => s + creditLineTotal(l), 0);
  const aplicado = Math.min(totalNC, Math.max(saldoActual, 0));
  const remanente = totalNC - aplicado;
  const nuevoSaldo = saldoActual - aplicado;

  const emitir = async () => {
    if (emitiendo) return;
    const validas = lineas.filter(l => creditLineTotal(l) > 0);
    if (!validas.length) { alert("Cargá al menos un ítem con cantidad y precio mayores a 0."); return; }
    const total = validas.reduce((s, l) => s + creditLineTotal(l), 0);
    const aplica = Math.min(total, Math.max(saldoActual, 0));
    const sobra = total - aplica;
    const fecha = new Date().toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });

    // Numeración correlativa sobre todas las notas emitidas (todos los pedidos).
    const emitidas = (store.orders || []).reduce((s, o) => s + (o.creditNotes || []).length, 0);
    const numero = "NC-" + String(emitidas + 1).padStart(4, "0");

    const nueva = {
      id: "NC-" + Date.now().toString(36).toUpperCase(),
      numero,
      ts: Date.now(),
      fecha,
      lineas: validas.map(l => ({
        ...creditLineDesc(l, options),
        qty: Number(l.qty) || 0, unit: Number(l.unit) || 0, monto: creditLineTotal(l),
      })),
      monto: total,
      aplicado: aplica,
      remanente: sobra,
      saldoAnterior: saldoActual,
      saldoPosterior: saldoActual - aplica,
      motivo: motivo.trim(),
    };

    // El descuento del saldo se materializa como un pago esCredito:true, que es
    // como el resto del panel (y groupCustomersFromOrders) contabiliza el crédito
    // ya consumido. El remanente queda a favor porque creditEarned suma el total.
    let payments = order.payments || [];
    let paymentStatus = order.paymentStatus;
    if (aplica > 0) {
      payments = [...payments, {
        ts: Date.now(),
        fecha,
        monto: aplica,
        metodo: "Nota de crédito",
        esCredito: true,
        ncId: nueva.id,
        notas: `Nota de crédito ${numero}`,
      }].map(p => ({ ...p, monto: Number(p.monto) || 0 }));
      const nuevoPagado = payments.reduce((s, p) => s + p.monto, 0);
      // "anulado" es un estado manual: no se pisa al descontar la nota.
      if (paymentStatus !== "anulado") {
        paymentStatus = nuevoPagado >= totalPedido ? "pagado" : nuevoPagado > 0 ? "parcial" : "pendiente";
      }
    }

    // Se espera la confirmación de la base ANTES de descargar el PDF y de cerrar.
    // Si el guardado falla, la nota no se emite: no queremos un PDF circulando
    // por una nota que no quedó registrada.
    setEmitiendo(true);
    const res = await store.updateOrderCreditNotes(
      order.id, [...notas, nueva], aplica > 0 ? { payments, paymentStatus } : undefined
    );
    setEmitiendo(false);
    if (!res || !res.ok) {
      alert(
        "⚠️ No se pudo guardar la nota de crédito.\n\n" +
        (res?.error?.message || "Revisá la conexión.") +
        "\n\nNo se descargó el comprobante. Probá de nuevo."
      );
      return;
    }
    downloadNotaCreditoPDF({ nota: nueva, cliente: clienteName, dni, remito: remitoNum, totalPedido });
    setSaved(true);
    setTimeout(() => { setSaved(false); onClose(); }, 1400);
  };

  const docParams = (n) => ({ nota: n, cliente: clienteName, dni, remito: remitoNum, totalPedido });

  const totalEmitido = notas.reduce((s, n) => s + (Number(n.monto) || 0), 0);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal modal-credito" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3 style={{ fontSize: 20 }}>Nota de crédito - {clienteName} - {remitoNum}</h3>
          <button className="icon-btn" onClick={onClose}><Icon.close width="18" height="18"/></button>
        </div>
        <div className="modal-body">
          <p style={{ fontSize: 13, color: "var(--ink-2)", marginBottom: 20, lineHeight: 1.6 }}>
            Detallá los productos fallados o devueltos. Al emitirla se <strong>descarga el PDF</strong> del remito de nota de crédito
            con el detalle ítem por ítem y su total, y ese total se <strong>descuenta del saldo pendiente de este pedido</strong>.
            Si supera el saldo, el excedente queda como crédito disponible del cliente para otro pedido.
          </p>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14, marginBottom: 24 }}>
            <CCStat label="Saldo pendiente" value={fmtPrice(saldoActual)} color={saldoActual > 0 ? "#c0392b" : "#2a9d5c"}/>
            <CCStat label="Total nota de crédito" value={fmtPrice(totalNC)} color="#1c6cae"/>
            <CCStat label="Nuevo saldo" value={fmtPrice(nuevoSaldo)} color={nuevoSaldo > 0 ? "#c0392b" : "#2a9d5c"}/>
          </div>

          <CreditNoteLinesEditor options={options} lineas={lineas} setLineas={setLineas}/>

          {remanente > 0 && (
            <div style={{ marginTop: 14, fontSize: 13, color: "var(--ink-2)", background: "var(--bg-2)", borderRadius: 8, padding: "12px 14px", lineHeight: 1.6 }}>
              La nota supera el saldo del pedido: se descuentan <strong>{fmtPrice(aplicado)}</strong> y quedan <strong>{fmtPrice(remanente)}</strong> como
              crédito disponible del cliente para aplicar a otro pedido.
            </div>
          )}

          <div className="field" style={{ marginTop: 22 }}><label>Motivo (opcional)</label>
            <textarea rows="2" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej. frasco roto, producto en mal estado…"/>
          </div>

          {notas.length > 0 && (
            <div style={{ marginTop: 24 }}>
              <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ink-3)", fontWeight: 700, marginBottom: 8 }}>
                Notas de crédito de este pedido · Total {fmtPrice(totalEmitido)}
              </div>
              <div style={{ border: "1px solid var(--line)", borderRadius: 6, overflow: "hidden" }}>
                <table className="tbl">
                  <thead><tr><th>Fecha</th><th>N°</th><th>Detalle</th><th style={{ textAlign: "right" }}>Monto</th><th></th></tr></thead>
                  <tbody>
                    {notas.map((n) => (
                      <tr key={n.id}>
                        <td style={{ fontSize: 12 }}>{n.fecha}</td>
                        <td className="mono" style={{ fontSize: 11 }}>{n.numero || n.id}</td>
                        <td style={{ fontSize: 12 }}>
                          {creditNoteLines(n).map((l, i) => (
                            <div key={i}>{l.productName}{l.presLabel ? ` — ${l.presLabel}` : ""}{l.qty > 1 ? ` ×${l.qty}` : ""}</div>
                          ))}
                        </td>
                        <td className="mono" style={{ textAlign: "right" }}>{fmtPrice(n.monto)}</td>
                        <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                          <button className="btn-ghost" style={{ fontSize: 11 }} onClick={() => downloadNotaCreditoPDF(docParams(n))}>Descargar PDF</button>
                          <button className="btn-ghost" style={{ fontSize: 11 }} onClick={() => printNotaCredito(docParams(n))}>Imprimir</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
        <div className="modal-foot">
          <button className="btn-ghost" onClick={onClose}>Cerrar</button>
          {store.can("pagos.credito") && (
            <button className="btn-primary" onClick={emitir} disabled={totalNC <= 0 || emitiendo}>
              {saved ? "✓ Emitida" : emitiendo ? "Guardando…" : `Emitir y descontar ${fmtPrice(totalNC)}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// =====================================================================
// NOTA DE CRÉDITO GENERAL
// =====================================================================
// Emite UNA nota de crédito a nivel cliente: el total se reparte entre TODOS sus
// pedidos con saldo, del más antiguo al más nuevo, hasta agotarse — el mismo
// criterio que el pago general. Lo que sobra queda como crédito disponible.
// La nota se guarda en el primer pedido alcanzado (no hay tabla propia) con el
// detalle del reparto, y cada pedido afectado recibe su pago esCredito:true.
function GeneralCreditNoteModal({ customer, orders, store, onClose, onDone }) {
  const recientes = useMemoA(() => [...(orders || [])].sort((a, b) => b.ts - a.ts), [orders]);
  const options = useMemoA(() => creditItemOptions(recientes), [recientes]);
  const [lineas, setLineas] = useStateA(() => [newCreditLine(options)]);
  const [motivo, setMotivo] = useStateA("");
  const [saved, setSaved] = useStateA(false);
  const [emitiendo, setEmitiendo] = useStateA(false);

  const pendientes = (orders || [])
    .filter(o => o.status !== "anulado" && o.paymentStatus !== "anulado")
    .map(o => {
      const total = Number(o.total) || 0;
      const paid = (o.payments || []).reduce((s, p) => s + (Number(p.monto) || 0), 0);
      return { o, total, paid, saldo: total - paid };
    })
    .filter(x => x.saldo > 0)
    .sort((a, b) => a.o.ts - b.o.ts); // más antiguos primero

  // Ya descuenta lo pagado de más (mismo número que la ficha del cliente): si
  // sumáramos el saldo bruto de `pendientes` acá, este total no coincidiría
  // con el "Saldo pendiente" que se ve en el resto del panel.
  const deudaTotal = customer.totalPending;
  const totalNC = lineas.reduce((s, l) => s + creditLineTotal(l), 0);

  // Reparto del total entre los pedidos con saldo, del más antiguo al más nuevo.
  const reparto = [];
  let restante = totalNC;
  for (const x of pendientes) {
    const ap = Math.min(restante, x.saldo);
    if (ap <= 0) break;
    reparto.push({ ...x, aplicado: ap });
    restante -= ap;
  }
  const aplicado = totalNC - restante;
  const remanente = restante;

  const emitir = async () => {
    if (emitiendo) return;
    const validas = lineas.filter(l => creditLineTotal(l) > 0);
    if (!validas.length) { alert("Cargá al menos un ítem con cantidad y precio mayores a 0."); return; }
    const total = validas.reduce((s, l) => s + creditLineTotal(l), 0);
    const fecha = new Date().toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });

    // Numeración correlativa sobre todas las notas emitidas (todos los pedidos).
    const emitidas = (store.orders || []).reduce((s, o) => s + (o.creditNotes || []).length, 0);
    const numero = "NC-" + String(emitidas + 1).padStart(4, "0");

    const nota = {
      id: "NC-" + Date.now().toString(36).toUpperCase(),
      numero,
      ts: Date.now(),
      fecha,
      alcance: "general",
      lineas: validas.map(l => ({
        ...creditLineDesc(l, options),
        qty: Number(l.qty) || 0, unit: Number(l.unit) || 0, monto: creditLineTotal(l),
      })),
      monto: total,
      aplicado,
      remanente,
      saldoAnterior: deudaTotal,
      saldoPosterior: deudaTotal - aplicado,
      reparto: reparto.map(r => ({
        orderId: r.o.id,
        remito: r.o.remito?.numero || r.o.id,
        fecha: new Date(r.o.ts).toLocaleDateString("es-AR"),
        saldoAnterior: r.saldo,
        aplicado: r.aplicado,
        saldoPosterior: r.saldo - r.aplicado,
      })),
      motivo: motivo.trim(),
    };

    // Sin pedidos con saldo la nota queda entera como crédito a favor; se guarda
    // igual en el pedido más reciente para que exista el comprobante.
    const host = reparto.length ? reparto[0].o : recientes[0];
    if (!host) { alert("El cliente no tiene pedidos donde registrar la nota de crédito."); return; }

    let hostPatch;
    reparto.forEach(({ o, total: totalPed, aplicado: ap }) => {
      const payments = [...(o.payments || []), {
        ts: Date.now(), fecha, monto: ap,
        metodo: "Nota de crédito", esCredito: true, ncId: nota.id,
        notas: `Nota de crédito general ${numero}`,
      }].map(p => ({ ...p, monto: Number(p.monto) || 0 }));
      const pagado = payments.reduce((s, p) => s + p.monto, 0);
      const paymentStatus = o.paymentStatus === "anulado"
        ? "anulado"
        : pagado >= totalPed ? "pagado" : pagado > 0 ? "parcial" : "pendiente";
      if (o.id === host.id) hostPatch = { payments, paymentStatus };
      else store.updateOrderPayments(o.id, { payments, paymentStatus, adminNotes: o.adminNotes || "" });
    });

    // Igual que en la nota por pedido: primero la base confirma, después el PDF.
    setEmitiendo(true);
    const res = await store.updateOrderCreditNotes(host.id, [...(host.creditNotes || []), nota], hostPatch);
    setEmitiendo(false);
    if (!res || !res.ok) {
      alert(
        "⚠️ No se pudo guardar la nota de crédito.\n\n" +
        (res?.error?.message || "Revisá la conexión.") +
        "\n\nNo se descargó el comprobante. Probá de nuevo."
      );
      return;
    }
    downloadNotaCreditoPDF({ nota, cliente: customer.name, dni: customer.dni, remito: "Varios" });
    setSaved(true);
    setTimeout(() => { setSaved(false); onDone ? onDone() : onClose(); }, 1400);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal modal-credito" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3 style={{ fontSize: 20 }}>Nota de crédito general - {customer.name}</h3>
          <button className="icon-btn" onClick={onClose}><Icon.close width="18" height="18"/></button>
        </div>
        <div className="modal-body">
          <p style={{ fontSize: 13, color: "var(--ink-2)", marginBottom: 20, lineHeight: 1.6 }}>
            Detallá lo que se le acredita al cliente. El total se <strong>descuenta de los saldos pendientes</strong>,
            repartiéndose entre sus pedidos del más antiguo al más nuevo hasta agotarse. Al emitirla se
            <strong> descarga el PDF</strong> con el detalle ítem por ítem y el reparto por remito.
          </p>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14, marginBottom: 24 }}>
            <CCStat label="Deuda total" value={fmtPrice(deudaTotal)} color={deudaTotal > 0 ? "#c0392b" : "#2a9d5c"}/>
            <CCStat label="Total nota de crédito" value={fmtPrice(totalNC)} color="#1c6cae"/>
            <CCStat label="Nueva deuda" value={fmtPrice(deudaTotal - aplicado)} color={(deudaTotal - aplicado) > 0 ? "#c0392b" : "#2a9d5c"}/>
          </div>

          <CreditNoteLinesEditor options={options} lineas={lineas} setLineas={setLineas}/>

          <div style={{ marginTop: 24 }}>
            <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ink-3)", fontWeight: 700, marginBottom: 8 }}>
              Cómo se descuenta
            </div>
            {pendientes.length === 0 ? (
              <div style={{ padding: 14, textAlign: "center", color: "var(--ink-3)", fontSize: 13, background: "var(--bg-2)", borderRadius: 8 }}>
                El cliente no tiene pedidos con saldo: la nota queda entera como crédito disponible.
              </div>
            ) : (
              <div style={{ border: "1px solid var(--line)", borderRadius: 6, overflow: "hidden" }}>
                <table className="tbl">
                  <thead><tr>
                    <th>Remito</th><th style={{ textAlign: "right" }}>Saldo</th>
                    <th style={{ textAlign: "right" }}>Se descuenta</th><th style={{ textAlign: "right" }}>Queda</th>
                  </tr></thead>
                  <tbody>
                    {pendientes.map((x) => {
                      const r = reparto.find(rr => rr.o.id === x.o.id);
                      const ap = r ? r.aplicado : 0;
                      return (
                        <tr key={x.o.id}>
                          <td className="mono" style={{ fontSize: 11 }}>{x.o.remito?.numero || x.o.id}</td>
                          <td className="mono" style={{ textAlign: "right" }}>{fmtPrice(x.saldo)}</td>
                          <td className="mono" style={{ textAlign: "right", color: ap > 0 ? "#1c6cae" : "var(--ink-3)" }}>{ap > 0 ? "− " + fmtPrice(ap) : "—"}</td>
                          <td className="mono" style={{ textAlign: "right", color: (x.saldo - ap) > 0 ? "#c0392b" : "var(--ink-3)" }}>{fmtPrice(x.saldo - ap)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {remanente > 0 && (
            <div style={{ marginTop: 14, fontSize: 13, color: "var(--ink-2)", background: "var(--bg-2)", borderRadius: 8, padding: "12px 14px", lineHeight: 1.6 }}>
              La nota supera la deuda del cliente: se descuentan <strong>{fmtPrice(aplicado)}</strong> y quedan <strong>{fmtPrice(remanente)}</strong> como
              crédito disponible para sus próximos pedidos.
            </div>
          )}

          <div className="field" style={{ marginTop: 22 }}><label>Motivo (opcional)</label>
            <textarea rows="2" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej. devolución de productos fallados de varios pedidos…"/>
          </div>
        </div>
        <div className="modal-foot">
          <button className="btn-ghost" onClick={onClose}>Cerrar</button>
          {store.can("pagos.credito") && (
            <button className="btn-primary" onClick={emitir} disabled={totalNC <= 0 || emitiendo}>
              {saved ? "✓ Emitida" : emitiendo ? "Guardando…" : `Emitir y descontar ${fmtPrice(totalNC)}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// Carga una librería externa una sola vez y recuerda la promesa, para no volver
// a inyectar el <script> en cada descarga.
const _libCache = {};
function loadScriptOnce(src, integrity) {
  if (_libCache[src]) return _libCache[src];
  _libCache[src] = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    if (integrity) { s.integrity = integrity; s.crossOrigin = "anonymous"; }
    s.onload = resolve;
    s.onerror = () => { delete _libCache[src]; reject(new Error("No se pudo cargar " + src)); };
    document.head.appendChild(s);
  });
  return _libCache[src];
}

// Remito de nota de crédito: detalle ítem por ítem de lo que se descuenta, el
// total, y el saldo del pedido antes y después de aplicarla. Devuelve el título
// (nombre de archivo) y el cuerpo HTML, compartidos por la impresión y el PDF.
function notaCreditoDoc({ nota, cliente, dni, remito, totalPedido }) {
  const money = (n) => "$ " + (Number(n) || 0).toLocaleString("es-AR");
  const logoUrl = window.location.origin + "/assets/logo-vertical.png";
  const numero = nota.numero || nota.id;
  const lineas = creditNoteLines(nota);
  const total = Number(nota.monto) || lineas.reduce((s, l) => s + (Number(l.monto) || 0), 0);
  const aplicado = nota.aplicado != null ? Number(nota.aplicado) : total;
  const remanente = Number(nota.remanente) || 0;
  const tieneSaldos = nota.saldoAnterior != null;
  // La nota general se aplica a varios remitos del cliente: cambia el encabezado,
  // los rótulos de los saldos y suma la tabla de reparto.
  const general = nota.alcance === "general";
  const reparto = general && Array.isArray(nota.reparto) ? nota.reparto : [];

  const filas = lineas.map((l, i) => `
    <tr>
      <td style="border:1px solid #ddd;padding:7px 10px;font-size:12px;text-align:center">${i + 1}</td>
      <td style="border:1px solid #ddd;padding:7px 10px;font-size:12px">${l.productName || ""}${l.presLabel ? ` <span style="color:#666">— ${l.presLabel}</span>` : ""}</td>
      <td style="border:1px solid #ddd;padding:7px 10px;font-size:12px;text-align:center;font-family:monospace">${Number(l.qty) || 0}</td>
      <td style="border:1px solid #ddd;padding:7px 10px;font-size:12px;text-align:right;font-family:monospace">${money(l.unit)}</td>
      <td style="border:1px solid #ddd;padding:7px 10px;font-size:12px;text-align:right;font-family:monospace">− ${money(l.monto)}</td>
    </tr>`).join("");

  const card = (label, value, color) => `
    <div style="flex:1;border:1px solid #e5e5e5;border-radius:8px;padding:12px 14px;background:#fafafa">
      <div style="font-size:10px;text-transform:uppercase;letter-spacing:0.08em;color:#888;font-weight:700">${label}</div>
      <div style="font-size:18px;font-weight:700;font-family:monospace;color:${color || "#222"};margin-top:3px">${value}</div>
    </div>`;

  const body = `
  <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #333;padding-bottom:14px;margin-bottom:18px">
    <div>
      <div style="font-size:22px;font-weight:800;letter-spacing:0.02em">NOTA DE CRÉDITO${general ? " GENERAL" : ""}</div>
      <div style="font-size:13px;font-weight:700;font-family:monospace;color:#1c6cae;margin-top:3px">${numero}</div>
      <div style="font-size:14px;font-weight:700;margin-top:8px">${cliente}${dni ? ` <span style="font-size:12px;font-weight:600;color:#666">— DNI ${dni}</span>` : ""}</div>
      <div style="font-size:12px;color:#666;margin-top:2px">${general ? (reparto.length ? `Aplicada a ${reparto.length} remito${reparto.length !== 1 ? "s" : ""}` : "Crédito a cuenta") : `Remito ${remito}`} · ${nota.fecha || ""}</div>
    </div>
    <img src="${logoUrl}" alt="Somos Setas" style="max-height:60px" onerror="this.style.display='none'"/>
  </div>

  <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.06em;color:#888;font-weight:700;margin-bottom:6px">Detalle de lo acreditado</div>
  <table style="width:100%;border-collapse:collapse;margin-bottom:14px">
    <tr style="background:#eee">
      <th style="border:1px solid #ddd;padding:7px 10px;font-size:11px;width:34px">#</th>
      <th style="border:1px solid #ddd;padding:7px 10px;font-size:11px;text-align:left">Producto / concepto</th>
      <th style="border:1px solid #ddd;padding:7px 10px;font-size:11px;width:60px">Cant.</th>
      <th style="border:1px solid #ddd;padding:7px 10px;font-size:11px;text-align:right;width:110px">Unitario</th>
      <th style="border:1px solid #ddd;padding:7px 10px;font-size:11px;text-align:right;width:120px">Importe</th>
    </tr>
    ${filas}
    <tr>
      <td colspan="4" style="border:1px solid #ddd;padding:9px 10px;font-size:13px;text-align:right;font-weight:700;background:#fafafa">TOTAL NOTA DE CRÉDITO</td>
      <td style="border:1px solid #ddd;padding:9px 10px;font-size:15px;text-align:right;font-weight:800;font-family:monospace;background:#fafafa;color:#1c6cae">− ${money(total)}</td>
    </tr>
  </table>

  ${reparto.length ? `
  <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.06em;color:#888;font-weight:700;margin-bottom:6px">Aplicación por remito</div>
  <table style="width:100%;border-collapse:collapse;margin-bottom:14px">
    <tr style="background:#eee">
      <th style="border:1px solid #ddd;padding:7px 10px;font-size:11px;text-align:left">Remito</th>
      <th style="border:1px solid #ddd;padding:7px 10px;font-size:11px;text-align:left;width:100px">Fecha</th>
      <th style="border:1px solid #ddd;padding:7px 10px;font-size:11px;text-align:right;width:110px">Saldo anterior</th>
      <th style="border:1px solid #ddd;padding:7px 10px;font-size:11px;text-align:right;width:110px">Se descuenta</th>
      <th style="border:1px solid #ddd;padding:7px 10px;font-size:11px;text-align:right;width:110px">Nuevo saldo</th>
    </tr>
    ${reparto.map((r) => `
    <tr>
      <td style="border:1px solid #ddd;padding:7px 10px;font-size:12px;font-family:monospace">${r.remito}</td>
      <td style="border:1px solid #ddd;padding:7px 10px;font-size:12px">${r.fecha || ""}</td>
      <td style="border:1px solid #ddd;padding:7px 10px;font-size:12px;text-align:right;font-family:monospace">${money(r.saldoAnterior)}</td>
      <td style="border:1px solid #ddd;padding:7px 10px;font-size:12px;text-align:right;font-family:monospace;color:#1c6cae">− ${money(r.aplicado)}</td>
      <td style="border:1px solid #ddd;padding:7px 10px;font-size:12px;text-align:right;font-family:monospace">${money(r.saldoPosterior)}</td>
    </tr>`).join("")}
  </table>` : ""}

  ${tieneSaldos ? `
  <div style="display:flex;gap:12px;margin-bottom:14px">
    ${card(general ? "Deuda anterior" : "Saldo anterior", money(nota.saldoAnterior), Number(nota.saldoAnterior) > 0 ? "#c0392b" : "#2a9d5c")}
    ${card("Nota de crédito aplicada", "− " + money(aplicado), "#1c6cae")}
    ${card(general ? "Nueva deuda" : "Nuevo saldo pendiente", money(nota.saldoPosterior), Number(nota.saldoPosterior) > 0 ? "#c0392b" : "#2a9d5c")}
  </div>
  <div style="font-size:12px;color:#555;margin-bottom:14px">
    ${general
      ? "Esta nota de crédito se descuenta de los saldos pendientes del cliente, del remito más antiguo al más nuevo."
      : `Monto total del pedido: <strong style="font-family:monospace">${money(totalPedido)}</strong>. Esta nota de crédito se descuenta del saldo pendiente del remito ${remito}.`}
    ${remanente > 0 ? `<br/>Excedente a favor del cliente: <strong style="font-family:monospace;color:#1c6cae">${money(remanente)}</strong>, aplicable a ${general ? "sus próximos pedidos" : "otro pedido"}.` : ""}
  </div>` : ""}

  ${nota.motivo ? `<div style="border:1px solid #e5e5e5;border-radius:8px;padding:12px 14px;background:#fafafa;font-size:12px"><strong>Motivo:</strong> ${nota.motivo}</div>` : ""}

  <div style="margin-top:26px;font-size:10px;color:#999;text-align:center">Generado desde el panel de Somos Setas · ${new Date().toLocaleString("es-AR")}</div>`;

  const titulo = general
    ? `Nota de credito general ${numero} - ${cliente}`
    : `Nota de credito ${numero} - ${cliente} - ${remito}`;
  return { titulo, body };
}

// Abre un documento (título + cuerpo HTML) en una ventana y lanza el diálogo de
// impresión, desde donde también se puede "Guardar como PDF". El <title> define
// el nombre de archivo sugerido. Es la salida de emergencia de downloadDocPDF.
function printDoc({ titulo, body }) {
  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8">
<title>${titulo}</title>
<style>
  * { margin:0; padding:0; box-sizing:border-box; }
  @page { size: A4; margin: 14mm; }
  body { font-family: Arial, Helvetica, sans-serif; color:#222; background:#fff; padding:24px; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
</style></head><body>
${body}
  <script>window.onload=function(){window.print();}<\/script>
</body></html>`;
  const win = window.open("", "_blank", "width=900,height=720");
  if (win) { win.document.write(html); win.document.close(); }
}

function printNotaCredito(params) {
  printDoc(notaCreditoDoc(params));
}

// Descarga un documento como archivo PDF (sin pasar por el diálogo de
// impresión): lo renderiza fuera de pantalla, lo captura con html2canvas y lo
// pagina en A4 con jsPDF. Las librerías se cargan de la CDN recién al primer
// uso. Si fallan, cae en la impresión de siempre.
async function downloadDocPDF({ titulo, body }, alFallar) {
  const A4_W = 210, A4_H = 297, MARGIN = 10;          // milímetros
  const cont = document.createElement("div");
  cont.setAttribute("style", "position:fixed;left:-10000px;top:0;width:794px;padding:24px;background:#fff;color:#222;font-family:Arial,Helvetica,sans-serif;box-sizing:border-box");
  cont.innerHTML = body;
  document.body.appendChild(cont);
  try {
    await Promise.all([
      loadScriptOnce("https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js", "sha384-ZZ1pncU3bQe8y31yfZdMFdSpttDoPmOZg2wguVK9almUodir1PghgT0eY7Mrty8H"),
      loadScriptOnce("https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js", "sha384-en/ztfPSRkGfME4KIm05joYXynqzUgbsG5nMrj/xEFAHXkeZfO3yMK8QQ+mP7p1/"),
    ]);
    // El logo tiene que estar cargado antes de capturar o sale en blanco.
    await Promise.all(Array.from(cont.querySelectorAll("img")).map((im) => (
      im.complete ? null : new Promise((r) => { im.onload = r; im.onerror = r; })
    )));

    const canvas = await window.html2canvas(cont, { scale: 2, backgroundColor: "#ffffff", useCORS: true, logging: false });
    // Dónde arranca y termina cada bloque que no se puede partir al medio, en
    // píxeles del canvas: las filas de las tablas y todo lo marcado con
    // data-nocut. Se mide con el contenedor todavía en el DOM.
    const ratio = canvas.height / cont.getBoundingClientRect().height;
    const base = cont.getBoundingClientRect().top;
    const bloques = Array.from(cont.querySelectorAll("tr, [data-nocut]")).map((el) => {
      const r = el.getBoundingClientRect();
      return { top: (r.top - base) * ratio, bottom: (r.bottom - base) * ratio };
    });

    const pdf = new window.jspdf.jsPDF({ unit: "mm", format: "a4" });
    const imgW = A4_W - MARGIN * 2;
    const imgH = (canvas.height * imgW) / canvas.width;
    const pageH = A4_H - MARGIN * 2;

    if (imgH <= pageH) {
      pdf.addImage(canvas.toDataURL("image/jpeg", 0.95), "JPEG", MARGIN, MARGIN, imgW, imgH);
    } else {
      // Más alto que una hoja: se corta el canvas en franjas. Antes se cortaba
      // siempre al alto exacto de la página y las filas quedaban partidas por la
      // mitad —media línea abajo de una hoja y la otra media arriba de la
      // siguiente—, así que ahora, si la línea de corte cae adentro de un
      // bloque, la hoja se cierra antes y ese bloque arranca la hoja que sigue.
      const sliceH = Math.floor((canvas.width * pageH) / imgW);
      const minH = Math.floor(sliceH * 0.2); // una hoja más corta que esto no vale la pena
      const borde = Math.ceil(ratio);        // 1px de pantalla, en píxeles del canvas
      const slice = document.createElement("canvas");
      slice.width = canvas.width;
      const ctx = slice.getContext("2d");
      for (let y = 0, page = 0; y < canvas.height; page++) {
        let h = Math.min(sliceH, canvas.height - y);
        if (y + h < canvas.height) {
          // El bloque partido que arranque más arriba manda: ahí se corta.
          let corte = y + h;
          bloques.forEach((b) => {
            // El +borde se lleva la línea que comparten las dos filas: cortando
            // justo en b.top, el último renglón de la hoja se queda sin su raya.
            if (b.top > y + minH && b.top < corte && b.bottom > corte) corte = b.top + borde;
          });
          h = Math.round(corte - y);
        }
        slice.height = h;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, slice.width, h);
        ctx.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
        if (page > 0) pdf.addPage();
        pdf.addImage(slice.toDataURL("image/jpeg", 0.95), "JPEG", MARGIN, MARGIN, imgW, (h * imgW) / canvas.width);
        y += h;
      }
    }
    pdf.save(titulo.replace(/[\\/:*?"<>|]/g, "-") + ".pdf");
  } catch (err) {
    console.error("❌ No se pudo generar el PDF:", err);
    alert("No se pudo generar el PDF automáticamente. Se abre la versión imprimible: elegí “Guardar como PDF” en el diálogo de impresión.");
    if (alFallar) alFallar();
    else printDoc({ titulo, body });
  } finally {
    cont.remove();
  }
}

async function downloadNotaCreditoPDF(params) {
  return downloadDocPDF(notaCreditoDoc(params), () => printNotaCredito(params));
}

// =====================================================================
// PAGO GENERAL
// =====================================================================
// Registra UN pago del cliente y lo reparte entre TODOS sus pedidos con saldo,
// del más antiguo al más nuevo, hasta agotar el monto. Cada pedido recibe
// min(saldo, restante); el cálculo es exacto y no sobre-paga ningún pedido.
function GeneralPaymentModal({ customer, orders, store, onClose, onDone }) {
  const pendientes = (orders || [])
    .filter(o => o.status !== "anulado" && o.paymentStatus !== "anulado")
    .map(o => {
      const total = Number(o.total) || 0;
      const paid = (o.payments || []).reduce((s, p) => s + (Number(p.monto) || 0), 0);
      return { o, total, paid, saldo: total - paid };
    })
    .filter(x => x.saldo > 0)
    .sort((a, b) => a.o.ts - b.o.ts); // más antiguos primero

  // Ya descuenta lo pagado de más: es el mismo "Saldo pendiente" que se ve en
  // el resto del panel, así el monto que se prellena para cobrar es el que
  // realmente falta después de compensar el sobrepago.
  const deudaTotal = customer.totalPending;

  const [monto, setMonto] = useStateA(deudaTotal);
  const [metodo, setMetodo] = useStateA("Transferencia");
  const [fecha, setFecha] = useStateA(new Date().toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" }));
  const [notas, setNotas] = useStateA("");
  const [done, setDone] = useStateA(false);

  // Reparto previsualizado del monto ingresado (más antiguos primero).
  const montoNum = Math.max(0, Number(monto) || 0);
  const reparto = [];
  let restante = montoNum;
  for (const x of pendientes) {
    const aplicar = Math.min(restante, x.saldo);
    if (aplicar > 0) reparto.push({ ...x, aplicar });
    restante -= aplicar;
    if (restante <= 0) break;
  }
  const sobrante = Math.max(restante, 0);
  const aplicado = montoNum - sobrante;

  const confirmar = () => {
    if (montoNum <= 0) { alert("Ingresá un monto mayor a 0."); return; }
    reparto.forEach(({ o, total, paid, aplicar }) => {
      const nuevoPago = { ts: Date.now(), fecha, monto: aplicar, metodo, notas: notas || "Pago general" };
      const nuevosPagos = [...(o.payments || []), nuevoPago].map(p => ({ ...p, monto: Number(p.monto) || 0 }));
      const nuevoStatus = (paid + aplicar) >= total ? "pagado" : "parcial";
      store.updateOrderPayments(o.id, { payments: nuevosPagos, paymentStatus: nuevoStatus, adminNotes: o.adminNotes || "" });
    });
    setDone(true);
    setTimeout(() => { onDone && onDone(); }, 700);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 600 }}>
        <div className="modal-head">
          <h3 style={{ fontSize: 20 }}>Registrar pago general · {customer.name || "Cliente"}</h3>
          <button className="icon-btn" onClick={onClose}><Icon.close width="18" height="18"/></button>
        </div>
        <div className="modal-body">
          <p style={{ fontSize: 13, color: "var(--ink-2)", marginBottom: 14 }}>
            El pago se reparte automáticamente entre todos los pedidos con saldo, del más antiguo al más nuevo, hasta agotarlo.
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, marginBottom: 14 }}>
            <CCStat label="Pedidos con saldo" value={String(pendientes.length)}/>
            <CCStat label="Deuda total" value={fmtPrice(deudaTotal)} color="#c0392b"/>
            <CCStat label="Se aplicará" value={fmtPrice(aplicado)} color="#2a9d5c"/>
          </div>

          {pendientes.length === 0 ? (
            <div style={{ padding: 16, textAlign: "center", color: "var(--ink-3)", fontSize: 13, background: "var(--bg-2)", borderRadius: 8 }}>
              Este cliente no tiene pedidos con saldo pendiente.
            </div>
          ) : (
            <>
              <div className="field-row" style={{ gap: 10 }}>
                <div className="field"><label>Monto a pagar</label>
                  <input type="number" min={0} value={monto} onChange={(e) => setMonto(e.target.value)} style={{ textAlign: "right" }}/>
                </div>
                <div className="field"><label>Fecha</label>
                  <input type="text" value={fecha} onChange={(e) => setFecha(e.target.value)} placeholder="dd/mm/aaaa"/>
                </div>
                <div className="field"><label>Método</label>
                  <select value={metodo} onChange={(e) => setMetodo(e.target.value)}>
                    <OpcionesMetodoPago actual={metodo}/>
                  </select>
                </div>
              </div>
              <div className="field"><label>Notas (opcional)</label>
                <input type="text" value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Ej. pagó todo junto"/>
              </div>

              <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ink-3)", fontWeight: 700, margin: "6px 0" }}>
                Cómo se reparte
              </div>
              <div style={{ maxHeight: 200, overflowY: "auto", border: "1px solid var(--line)", borderRadius: 6 }}>
                <table className="tbl">
                  <thead><tr><th>Fecha</th><th>Remito</th><th style={{ textAlign: "right" }}>Saldo</th><th style={{ textAlign: "right" }}>Se aplica</th><th style={{ textAlign: "right" }}>Queda</th></tr></thead>
                  <tbody>
                    {pendientes.map((x) => {
                      const r = reparto.find(rr => rr.o.id === x.o.id);
                      const aplicar = r ? r.aplicar : 0;
                      return (
                        <tr key={x.o.id}>
                          <td style={{ fontSize: 12 }}>{new Date(x.o.ts).toLocaleDateString("es-AR", { day: "2-digit", month: "short", year: "2-digit" })}</td>
                          <td className="mono" style={{ fontSize: 11 }}>{x.o.remito?.numero || x.o.id}</td>
                          <td className="mono" style={{ textAlign: "right" }}>{fmtPrice(x.saldo)}</td>
                          <td className="mono" style={{ textAlign: "right", color: aplicar > 0 ? "#2a9d5c" : "var(--ink-3)" }}>{fmtPrice(aplicar)}</td>
                          <td className="mono" style={{ textAlign: "right", color: (x.saldo - aplicar) > 0 ? "#c0392b" : "var(--ink-3)" }}>{fmtPrice(x.saldo - aplicar)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {sobrante > 0 && (
                <div style={{ marginTop: 10, fontSize: 12, color: "#c0392b", background: "var(--bg-2)", padding: "8px 12px", borderRadius: 6 }}>
                  El monto supera la deuda total. Sobran <strong>{fmtPrice(sobrante)}</strong> que no se aplicarán. Se registrarán {fmtPrice(aplicado)}.
                </div>
              )}
            </>
          )}
        </div>
        <div className="modal-foot">
          <button className="btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="btn-primary" onClick={confirmar} disabled={pendientes.length === 0 || aplicado <= 0}>
            {done ? "✓ Registrado" : `Registrar ${fmtPrice(aplicado)}`}
          </button>
        </div>
      </div>
    </div>
  );
}

// =====================================================================
// FACTURACIÓN
// =====================================================================
// El resumen de facturación tal como se ve en pantalla, pasado a un documento
// imprimible: las mismas cuatro tarjetas, los mismos dos cortes (método de pago
// y tipo de cliente) y el listado de remitos del período. El listado va sin el
// detalle de qué se pidió en cada remito —para eso está la ficha del pedido—:
// número, estado del remito, estado del pago, fecha y monto.
function facturacionDoc({ periodo, data, sufijo = "del período", etiquetaAnteriores = "Faltante de remitos anteriores" }) {
  const money = (n) => "$ " + Math.round(Number(n) || 0).toLocaleString("es-AR");
  const logoUrl = window.location.origin + "/assets/logo-vertical.png";
  const fechaCorta = (ts) => new Date(ts).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });

  const card = (label, value, color, sub) => `
    <div style="flex:1;border:1px solid #e2e2e2;border-radius:8px;padding:11px 13px;background:#fafafa">
      <div style="font-size:9.5px;text-transform:uppercase;letter-spacing:0.08em;color:#888;font-weight:700">${label}</div>
      <div style="font-size:17px;font-weight:800;font-family:monospace;color:${color || "#222"};margin-top:4px">${value}</div>
      <div style="font-size:9.5px;color:#888;margin-top:3px">${sub || ""}</div>
    </div>`;

  const th = (txt, extra) => `<th style="border:1px solid #ddd;padding:6px 9px;font-size:10px;text-transform:uppercase;letter-spacing:0.05em;text-align:left;${extra || ""}">${txt}</th>`;
  const td = (txt, extra) => `<td style="border:1px solid #ddd;padding:6px 9px;font-size:11.5px;${extra || ""}">${txt}</td>`;

  const metodoRows = Object.entries(data.metodos || {}).sort((a, b) => b[1] - a[1]);
  // Con cambios entre medios en el período se ve lo cobrado, lo movido y con
  // cuánto queda cada medio; sin cambios, la tabla de siempre.
  const conCambios = data.cambiosCount > 0;
  const netoCambio = (met) => { const d = (data.metodosDetalle || {})[met]; return d ? d.entra - d.sale : 0; };
  const signo = (n) => n > 0 ? "+" + money(n) : n < 0 ? "−" + money(-n) : "—";
  const tablaMetodos = `
  <table style="width:100%;border-collapse:collapse">
    <tr style="background:#eee">${th("Método de pago")}${conCambios ? th("Cobrado", "text-align:right;width:90px") + th("Cambios", "text-align:right;width:90px") : ""}${th(conCambios ? "Queda" : "Ingresó", "text-align:right;width:100px")}</tr>
    ${metodoRows.length
      ? metodoRows.map(([met, monto]) => `<tr>${td(met)}${conCambios
          ? td(money(((data.metodosDetalle || {})[met] || {}).cobrado), "text-align:right;font-family:monospace;color:#888") + td(signo(netoCambio(met)), "text-align:right;font-family:monospace")
          : ""}${td(money(monto), "text-align:right;font-family:monospace" + (conCambios ? ";font-weight:700" : ""))}</tr>`).join("")
      : `<tr>${td("Sin cobros registrados en el período.", "color:#888")}${td("—", "text-align:right")}</tr>`}
  </table>
  ${conCambios ? `<div style="font-size:9.5px;color:#888;margin-top:4px">Incluye ${data.cambiosCount} cambio${data.cambiosCount !== 1 ? "s" : ""} entre medios por ${money(data.cambiosMovido)} (efectivo que se pasó a digital o al revés). El total no cambia.</div>` : ""}`;

  const tablaTipos = `
  <table style="width:100%;border-collapse:collapse">
    <tr style="background:#eee">${th("Tipo de cliente")}${th("Facturado", "text-align:right;width:110px")}</tr>
    ${["minorista", "mayorista", "distribuidor"].map(t => `
      <tr>${td(TIPO_CLIENTE_LABEL[t])}${td(money((data.tipos || {})[t]), "text-align:right;font-family:monospace")}</tr>`).join("")}
  </table>`;

  // La plata vieja que entró en el período, renglón por renglón: es la parte
  // del cierre que no se explica mirando los remitos del mes.
  const anteriores = data.cobrosAnteriores || [];
  const tablaAnteriores = anteriores.length ? `
  <div data-nocut style="font-size:10px;text-transform:uppercase;letter-spacing:0.06em;color:#888;font-weight:700;padding-bottom:35px;margin-bottom:-30px">Cobranza atrasada que entró en el período</div>
  <table style="width:100%;border-collapse:collapse;margin-bottom:20px">
    <tr style="background:#eee">
      ${th("Fecha del cobro", "width:88px")}${th("Cliente")}${th("Remito", "width:84px")}${th("Mes del remito", "width:110px")}${th("Método", "width:92px")}${th("Monto", "text-align:right;width:100px")}
    </tr>
    ${anteriores.map((c) => `
      <tr>
        ${td(fechaCorta(c.ts), "font-family:monospace;font-size:11px")}
        ${td(c.cliente || "—")}
        ${td(c.remito, "font-family:monospace;font-size:11px")}
        ${td(mesLabel(mesDeTs(c.tsPedido)), "color:#1c6cae;font-weight:700")}
        ${td(c.metodo || "—")}
        ${td(money(c.monto), "text-align:right;font-family:monospace")}
      </tr>`).join("")}
    <tr>
      <td colspan="5" style="border:1px solid #ddd;padding:8px 9px;font-size:12px;text-align:right;font-weight:700;background:#fafafa">TOTAL DE COBRANZA ATRASADA</td>
      <td style="border:1px solid #ddd;padding:8px 9px;font-size:13px;text-align:right;font-weight:800;font-family:monospace;background:#fafafa">${money(data.ingresadoDeAnteriores)}</td>
    </tr>
  </table>` : "";

  const remitos = data.remitos || [];
  const filas = remitos.length
    ? remitos.map(r => `
      <tr>
        ${td(r.numero, "font-family:monospace;font-size:11px;width:84px")}
        ${td(r.cliente || "—")}
        ${td(fechaCorta(r.ts), "width:76px")}
        ${td(r.estado, `text-transform:uppercase;font-size:9.5px;font-weight:700;color:${r.anulado ? "#c0392b" : "#555"}`)}
        ${td(PAGO_ESTADO_LABEL[r.pago] || r.pago || "—", `text-transform:uppercase;font-size:9.5px;font-weight:700;color:${PAGO_ESTADO_COLOR[r.pago] || "#555"}`)}
        ${td(money(r.precio) + (!r.anulado && r.comision > 0 ? `<div style="font-size:8.5px;color:#888">−${money(r.comision)} MP · factura ${money(r.total)}</div>` : ""), `text-align:right;font-family:monospace;${r.anulado ? "color:#999;text-decoration:line-through" : ""}`)}
        ${td(r.anulado ? "—" : money(r.pagado), `text-align:right;font-family:monospace;${r.anulado ? "color:#999" : "color:#2a9d5c"}`)}
        ${td(r.anulado ? "—" : r.saldo > 0 ? money(r.saldo) : "—", `text-align:right;font-family:monospace;${!r.anulado && r.saldo > 0 ? "color:#c0392b" : "color:#999"}`)}
      </tr>`).join("")
    : `<tr>${td("Sin remitos en el período.", "color:#888")}${td("")}${td("")}${td("")}${td("")}${td("")}${td("")}${td("")}</tr>`;

  const body = `
  <div data-nocut style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #333;padding-bottom:14px;margin-bottom:16px">
    <div>
      <div style="font-size:22px;font-weight:800;letter-spacing:0.02em">RESUMEN DE FACTURACIÓN</div>
      <div style="font-size:13px;font-weight:700;color:#1c6cae;margin-top:4px">${periodo}</div>
      <div style="font-size:11px;color:#666;margin-top:6px">${data.vigentesCount} remito${data.vigentesCount !== 1 ? "s" : ""} facturado${data.vigentesCount !== 1 ? "s" : ""}${data.anuladosCount ? ` · ${data.anuladosCount} anulado${data.anuladosCount !== 1 ? "s" : ""}` : ""}</div>
    </div>
    <img src="${logoUrl}" alt="Somos Setas" style="max-height:60px" onerror="this.style.display='none'"/>
  </div>

  <div data-nocut style="display:flex;gap:9px;margin-bottom:18px">
    ${card("Facturación " + sufijo, money(data.facturado), "#222", `${data.vigentesCount} pedido${data.vigentesCount !== 1 ? "s" : ""}${data.comisionMP > 0 ? ` · neto de ${money(data.comisionMP)} de comisión MP` : ""}`)}
    ${card("Pagado " + sufijo, money(data.pagadoDelPeriodo), "#2a9d5c", `${data.pctCobrado}% de lo facturado`)}
    ${card("Faltante " + sufijo, money(data.porCobrar), data.porCobrar > 0 ? "#c0392b" : "#2a9d5c", `${data.sinCobrarCount} sin cobrar · ${data.parcialCount} parciales`)}
    ${card(etiquetaAnteriores, money(data.faltanteAnteriores), data.faltanteAnteriores > 0 ? "#c0392b" : "#2a9d5c", `${data.remitosAnterioresConSaldo} remitos con saldo de antes`)}
  </div>

  <div data-nocut style="border:1px solid #e2e2e2;border-radius:8px;padding:10px 13px;margin-bottom:18px;font-size:11.5px;color:#444;line-height:1.55;background:#fff">
    En este período entraron <strong style="font-family:monospace;color:#2a9d5c">${money(data.ingresado)}</strong>:
    <strong style="font-family:monospace">${money(data.ingresadoDelMes)}</strong> de remitos del propio período y
    <strong style="font-family:monospace;color:#1c6cae">${money(data.ingresadoDeAnteriores)}</strong> de cobranza atrasada (remitos anteriores al período).
    ${data.creditoAplicado > 0 ? `Aparte se aplicaron <strong style="font-family:monospace">${money(data.creditoAplicado)}</strong> en notas de crédito, que descuentan saldo pero no son plata.` : ""}
    ${data.anuladosCount > 0 ? `Se anul${data.anuladosCount !== 1 ? "aron" : "ó"} <strong>${data.anuladosCount}</strong> pedido${data.anuladosCount !== 1 ? "s" : ""} por <strong style="font-family:monospace">${money(data.anuladoMonto)}</strong>, que no cuenta${data.anuladosCount !== 1 ? "n" : ""} en ningún total.` : ""}
  </div>

  <div data-nocut style="display:flex;gap:14px;margin-bottom:20px">
    <div style="flex:1">
      <div style="font-size:10px;text-transform:uppercase;letter-spacing:0.06em;color:#888;font-weight:700;margin-bottom:5px">Ingresos por método de pago (por fecha de cobro)</div>
      ${tablaMetodos}
    </div>
    <div style="flex:1">
      <div style="font-size:10px;text-transform:uppercase;letter-spacing:0.06em;color:#888;font-weight:700;margin-bottom:5px">Facturado por tipo de cliente</div>
      ${tablaTipos}
    </div>
  </div>

  ${tablaAnteriores}

  <div data-nocut style="font-size:10px;text-transform:uppercase;letter-spacing:0.06em;color:#888;font-weight:700;padding-bottom:35px;margin-bottom:-30px">Remitos del período</div>
  <table style="width:100%;border-collapse:collapse">
    <tr style="background:#eee">
      ${th("Remito")}${th("Cliente")}${th("Fecha")}${th("Estado del remito")}${th("Estado del pago")}${th("Monto", "text-align:right;width:92px")}${th("Pagado", "text-align:right;width:92px")}${th("Falta", "text-align:right;width:92px")}
    </tr>
    ${filas}
    <tr>
      <td colspan="5" style="border:1px solid #ddd;padding:8px 9px;font-size:12px;text-align:right;font-weight:700;background:#fafafa">TOTALES DEL PERÍODO (sin anulados)</td>
      <td style="border:1px solid #ddd;padding:8px 9px;font-size:13px;text-align:right;font-weight:800;font-family:monospace;background:#fafafa">${money(data.facturado)}${data.comisionMP > 0 ? `<div style="font-size:8.5px;font-weight:400;color:#888">neto de ${money(data.comisionMP)} de comisión MP</div>` : ""}</td>
      <td style="border:1px solid #ddd;padding:8px 9px;font-size:13px;text-align:right;font-weight:800;font-family:monospace;background:#fafafa;color:#2a9d5c">${money(data.pagadoDelPeriodo)}</td>
      <td style="border:1px solid #ddd;padding:8px 9px;font-size:13px;text-align:right;font-weight:800;font-family:monospace;background:#fafafa;color:${data.porCobrar > 0 ? "#c0392b" : "#999"}">${money(data.porCobrar)}</td>
    </tr>
  </table>

  <div data-nocut style="margin-top:24px;font-size:10px;color:#999;text-align:center">Generado desde el panel de Somos Setas · ${new Date().toLocaleString("es-AR")}</div>`;

  return { titulo: `Facturacion - ${periodo}`, body };
}

function printFacturacion(params) {
  printDoc(facturacionDoc(params));
}

async function downloadFacturacionPDF(params) {
  return downloadDocPDF(facturacionDoc(params), () => printFacturacion(params));
}

// =====================================================================
// EXCEL — un libro de varias hojas, sin librerías
// ---------------------------------------------------------------------
// Formato SpreadsheetML 2003: XML plano que Excel, LibreOffice y Google
// Sheets abren directo. Se usa este y no el truco de la tabla HTML de
// `exportCustomersAsExcel` por dos razones: acá hacen falta varias hojas y,
// sobre todo, los importes tienen que entrar como NÚMERO y las fechas como
// FECHA. Bajar la facturación a Excel sirve para sumar, ordenar y filtrar
// ahí; con todo como texto no se puede hacer ninguna de las tres.
//
// Una celda es { v, t, s }:  t = "s" texto (default) | "n" número | "d" fecha
//                            s = estilo: "hdr" | "tit" | "b" | "money" | "moneyB" | "fecha"
// Un atajo: pasar el valor suelto equivale a { v, t: "s" }.
// =====================================================================
const xmlEsc = (v) => String(v == null ? "" : v)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Excel rechaza el libro si el nombre de la hoja pasa de 31 o trae : \ / ? * [ ] */
const nombreHoja = (s) => String(s || "Hoja").replace(/[:\\\/?*\[\]]/g, "-").slice(0, 31);

const celdaXML = (celda) => {
  const c = (celda && typeof celda === "object" && !(celda instanceof Date)) ? celda : { v: celda };
  const estilo = c.s ? ` ss:StyleID="${c.s}"` : "";
  if (c.v == null || c.v === "") return `<Cell${estilo}/>`;
  if (c.t === "n") return `<Cell${estilo}><Data ss:Type="Number">${Number(c.v) || 0}</Data></Cell>`;
  if (c.t === "d") {
    const d = new Date(c.v);
    const iso = isNaN(d.getTime()) ? "" : new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().replace("Z", "");
    return iso ? `<Cell${estilo}><Data ss:Type="DateTime">${iso}</Data></Cell>` : `<Cell${estilo}/>`;
  }
  return `<Cell${estilo}><Data ss:Type="String">${xmlEsc(c.v)}</Data></Cell>`;
};

/**
 * Arma y descarga un .xls de varias hojas.
 * hojas: [{ nombre, anchos: [px], filas: [[celda, …]] }]
 */
function descargarExcel(nombreArchivo, hojas) {
  const cuerpo = (hojas || []).map((h) => {
    const cols = (h.anchos || []).map((w) => `<Column ss:Width="${w}"/>`).join("");
    const filas = (h.filas || []).map((f) => `<Row>${(f || []).map(celdaXML).join("")}</Row>`).join("");
    return `<Worksheet ss:Name="${xmlEsc(nombreHoja(h.nombre))}"><Table>${cols}${filas}</Table>
<WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel"><FreezePanes/><SplitHorizontal>1</SplitHorizontal><TopRowBottomPane>1</TopRowBottomPane><ActivePane>2</ActivePane></WorksheetOptions></Worksheet>`;
  }).join("");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Styles>
 <Style ss:ID="Default" ss:Name="Normal"><Alignment ss:Vertical="Center"/><Font ss:FontName="Calibri" ss:Size="11"/></Style>
 <Style ss:ID="tit"><Font ss:FontName="Calibri" ss:Size="14" ss:Bold="1"/></Style>
 <Style ss:ID="b"><Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1"/></Style>
 <Style ss:ID="hdr"><Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#EF7911" ss:Pattern="Solid"/><Alignment ss:Vertical="Center" ss:WrapText="1"/></Style>
 <Style ss:ID="money"><NumberFormat ss:Format="&quot;$&quot;\\ #,##0"/></Style>
 <Style ss:ID="moneyB"><Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1"/><NumberFormat ss:Format="&quot;$&quot;\\ #,##0"/><Interior ss:Color="#F5F0E6" ss:Pattern="Solid"/></Style>
 <Style ss:ID="fecha"><NumberFormat ss:Format="dd/mm/yyyy"/></Style>
</Styles>
${cuerpo}</Workbook>`;

  const blob = new Blob(["﻿" + xml], { type: "application/vnd.ms-excel" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombreArchivo.endsWith(".xls") ? nombreArchivo : nombreArchivo + ".xls";
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Nombre de archivo sin caracteres que rompan en Windows. */
const nombreArchivoSeguro = (s) => String(s || "").replace(/[\\\/:*?"<>|]/g, "-").replace(/\s+/g, " ").trim();

// ---------------------------------------------------------------------
// El resumen del período, en Excel: las mismas cuentas que la pantalla, en
// tres hojas — los números de arriba, los remitos y la cobranza atrasada.
// ---------------------------------------------------------------------
function facturacionExcel({ periodo, data, sufijo = "del período", etiquetaAnteriores = "Faltante de remitos anteriores" }) {
  const M = (v) => ({ v, t: "n", s: "money" });
  const MB = (v) => ({ v, t: "n", s: "moneyB" });
  const F = (ts) => ({ v: ts, t: "d", s: "fecha" });

  const resumen = {
    nombre: "Resumen",
    anchos: [230, 120, 300],
    filas: [
      [{ v: "Resumen de facturación", s: "tit" }],
      [{ v: "Período", s: "b" }, periodo],
      [],
      [{ v: "Concepto", s: "hdr" }, { v: "Monto", s: "hdr" }, { v: "Detalle", s: "hdr" }],
      [`Facturación ${sufijo}`, M(data.facturado), `${data.vigentesCount} pedidos`],
      [`Pagado ${sufijo}`, M(data.pagadoDelPeriodo), `${data.pctCobrado}% de lo facturado · ${data.pagadosCount} pagados, ${data.parcialCount} parciales`],
      [`Faltante ${sufijo}`, M(data.porCobrar), `${data.sinCobrarCount} sin cobrar`],
      [etiquetaAnteriores, M(data.faltanteAnteriores), `${data.remitosAnterioresConSaldo} remitos con saldo de antes`],
      [],
      [{ v: "Lo que entró en el período (por fecha de cobro)", s: "b" }],
      ["Total que entró", M(data.ingresado), ""],
      ["De remitos del propio período", M(data.ingresadoDelMes), ""],
      ["Cobranza atrasada (remitos anteriores)", M(data.ingresadoDeAnteriores), ""],
      ["Crédito aplicado", M(data.creditoAplicado), "Notas de crédito: descuentan saldo, no es plata"],
      ["Anulado", M(data.anuladoMonto), `${data.anuladosCount} pedidos anulados, no cuentan en ningún total`],
      [],
      [{ v: "Ingresos por método de pago", s: "hdr" }, { v: "Monto", s: "hdr" }, { v: "", s: "hdr" }],
      ...Object.entries(data.metodos || {}).sort((a, b) => b[1] - a[1])
        .map(([met, monto]) => {
          // Con cambios entre medios, el monto es con cuánto quedó el medio y
          // el detalle dice cuánto se cobró y cuánto se movió.
          const d = (data.metodosDetalle || {})[met];
          const neto = d ? d.entra - d.sale : 0;
          const detalle = met === "Nota de crédito" ? "No es plata que entró"
            : neto ? `Cobrado ${fmtPrice(d.cobrado)} · cambios ${neto > 0 ? "+" : "−"}${fmtPrice(Math.abs(neto))}` : "";
          return [met, M(monto), detalle];
        }),
      [{ v: "Total que entró", s: "b" }, MB(data.ingresado), ""],
      [],
      [{ v: "Facturado por tipo de cliente", s: "hdr" }, { v: "Monto", s: "hdr" }, { v: "", s: "hdr" }],
      ...["minorista", "mayorista", "distribuidor"].map((t) => [TIPO_CLIENTE_LABEL[t], M((data.tipos || {})[t] || 0), ""]),
    ],
  };

  const remitos = {
    nombre: "Remitos del período",
    anchos: [90, 190, 80, 110, 110, 95, 95, 95, 95, 95],
    filas: [
      [{ v: "Remito", s: "hdr" }, { v: "Cliente", s: "hdr" }, { v: "Fecha", s: "hdr" },
       { v: "Estado del remito", s: "hdr" }, { v: "Estado del pago", s: "hdr" },
       { v: "Precio", s: "hdr" }, { v: "Comisión MP", s: "hdr" }, { v: "Facturado", s: "hdr" },
       { v: "Pagado", s: "hdr" }, { v: "Falta", s: "hdr" }],
      ...(data.remitos || []).map((r) => [
        r.numero, r.cliente || "", F(r.ts), r.estado, PAGO_ESTADO_LABEL[r.pago] || r.pago || "",
        M(r.precio), r.anulado ? "" : M(r.comision || 0), r.anulado ? "" : M(r.total),
        r.anulado ? "" : M(r.pagado), r.anulado ? "" : M(r.saldo),
      ]),
      [{ v: "Totales (sin anulados)", s: "b" }, "", "", "", "", MB(data.facturado + (data.comisionMP || 0)), MB(data.comisionMP || 0),
       MB(data.facturado), MB(data.pagadoDelPeriodo), MB(data.porCobrar)],
    ],
  };

  const hojas = [resumen, remitos];

  if ((data.cobrosAnteriores || []).length) {
    hojas.push({
      nombre: "Cobranza atrasada",
      anchos: [95, 190, 90, 95, 120, 110],
      filas: [
        [{ v: "Fecha del cobro", s: "hdr" }, { v: "Cliente", s: "hdr" }, { v: "Remito", s: "hdr" },
         { v: "Fecha del remito", s: "hdr" }, { v: "Método", s: "hdr" }, { v: "Monto", s: "hdr" }],
        ...data.cobrosAnteriores.map((c) => [F(c.ts), c.cliente || "", c.remito, F(c.tsPedido), c.metodo, M(c.monto)]),
        [{ v: "Total", s: "b" }, "", "", "", "", MB(data.ingresadoDeAnteriores)],
      ],
    });
  }

  descargarExcel(nombreArchivoSeguro(`Facturacion - ${periodo}`), hojas);
}

// ---------------------------------------------------------------------
// El libro de cobranzas, en Excel: un renglón por cobro más la hoja de
// totales. Los cobros de remitos anulados van marcados y no suman, igual
// que en pantalla.
// ---------------------------------------------------------------------
function cobrosExcel({ periodo, filtros, cobros, resumen, deuda }) {
  const M = (v) => ({ v, t: "n", s: "money" });
  const MB = (v) => ({ v, t: "n", s: "moneyB" });
  const F = (ts) => ({ v: ts, t: "d", s: "fecha" });

  const hojaCobros = {
    nombre: "Cobros",
    anchos: [95, 190, 90, 95, 100, 110, 220, 110, 150],
    filas: [
      [{ v: "Fecha del cobro", s: "hdr" }, { v: "Cliente", s: "hdr" }, { v: "Remito", s: "hdr" },
       { v: "Fecha del remito", s: "hdr" }, { v: "¿Atrasado?", s: "hdr" }, { v: "Método", s: "hdr" },
       { v: "Comprobante / notas", s: "hdr" }, { v: "Monto", s: "hdr" }, { v: "Observación", s: "hdr" }],
      ...(cobros || []).map((c) => [
        F(c.ts), c.cliente || "", c.remito, F(c.tsPedido),
        c.atrasado ? "Sí" : "No", c.metodo,
        [c.comprobante, c.notas].filter(Boolean).join(" · "),
        M(c.monto),
        c.anulado ? "Remito anulado: no suma" : c.esCredito ? "Nota de crédito: no es plata"
          : c.comision > 0 ? `Neto de comisión MP: pagó ${Math.round(c.bruto)}, MP se quedó ${Math.round(c.comision)}` : "",
      ]),
      [{ v: "Total cobrado (sin notas de crédito ni anulados)", s: "b" }, "", "", "", "", "", "", MB(resumen.plata), ""],
    ],
  };

  const hojaResumen = {
    nombre: "Resumen",
    anchos: [260, 120, 300],
    filas: [
      [{ v: "Libro de cobranzas", s: "tit" }],
      [{ v: "Período", s: "b" }, periodo],
      [{ v: "Filtros", s: "b" }, (filtros || []).join(" · ") || "sin filtros"],
      [],
      [{ v: "Concepto", s: "hdr" }, { v: "Monto", s: "hdr" }, { v: "Detalle", s: "hdr" }],
      ["Cobrado en el período", M(resumen.plata), `${resumen.cantidad} movimientos`],
      ["Cobranza atrasada", M(resumen.anteriores), "De remitos anteriores al período"],
      ["Crédito aplicado", M(resumen.credito), "Notas de crédito: descuentan saldo, no es plata"],
      ["Cobros de remitos anulados (no suman)", M(resumen.anuladoMonto), `${resumen.anulados} cobros`],
      ["Pendiente de cobro (hoy)", M(deuda.monto), `${deuda.remitos} remitos con saldo`],
    ],
  };

  descargarExcel(nombreArchivoSeguro(`Cobranzas - ${periodo}`), [hojaCobros, hojaResumen]);
}

/**
 * El botón de descarga con sus formatos. Abre un modal chico en vez de bajar
 * directo: son dos archivos distintos y cada uno sirve para algo distinto
 * —el PDF se manda o se archiva, el Excel se suma y se filtra— así que la
 * elección tiene que estar a la vista y no escondida en dos botones iguales.
 */
function BotonDescarga({ texto, titulo, bajando, disabled, onPDF, onExcel }) {
  const [abierto, setAbierto] = useStateA(false);

  const elegir = async (que) => {
    setAbierto(false);
    if (que === "pdf" || que === "ambos") await onPDF();
    if (que === "excel" || que === "ambos") onExcel();
  };

  const opcion = (id, nombre, ayuda) => (
    <button
      className="btn-ghost"
      onClick={() => elegir(id)}
      style={{ display: "block", width: "100%", textAlign: "left", padding: "12px 14px", height: "auto" }}
    >
      <div style={{ fontWeight: 700, fontSize: 13 }}>{nombre}</div>
      <div style={{ fontSize: 11, color: "var(--ink-3)", marginTop: 2, fontWeight: 400, textTransform: "none", letterSpacing: 0 }}>{ayuda}</div>
    </button>
  );

  return (
    <>
      <button className="btn-ghost" onClick={() => setAbierto(true)} disabled={bajando || disabled}>
        {bajando ? "Generando PDF…" : `↓ ${texto}`}
      </button>

      {abierto && (
        <div className="modal-overlay" onClick={() => setAbierto(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
            <div className="modal-head">
              <h3 style={{ fontSize: 18 }}>{titulo}</h3>
              <button className="icon-btn" onClick={() => setAbierto(false)}><Icon.close width="18" height="18"/></button>
            </div>
            <div className="modal-body" style={{ display: "grid", gap: 10 }}>
              {opcion("pdf", "PDF", "Para imprimir, archivar o mandar por WhatsApp.")}
              {opcion("excel", "Excel", "Para sumar, ordenar y filtrar: los importes van como número.")}
              {opcion("ambos", "Los dos", "Descarga el PDF y el Excel.")}
            </div>
            <div className="modal-foot">
              <button className="btn-ghost" onClick={() => setAbierto(false)}>Cancelar</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// =====================================================================
// FACTURACIÓN — dos miradas sobre la misma plata
// ---------------------------------------------------------------------
// "Resumen" mira los REMITOS del período: qué se facturó, cuánto de eso está
// cobrado y cuánto falta. "Cobros" mira los PAGOS por su propia fecha: qué
// entró en el período, contra qué remito y de qué mes era ese remito. Son dos
// cortes distintos y por eso no dan el mismo número: un remito de julio cobrado
// en septiembre factura en julio y entra como cobranza en septiembre.
// =====================================================================
function AdminFacturacion({ store }) {
  const [vista, setVista] = useStateA("resumen");
  // El período es de la SECCIÓN, no de cada vista: si uno está mirando agosto y
  // pasa a los cobros, espera ver los cobros de agosto. Antes cada pestaña tenía
  // su propio filtro y saltar de una a otra te devolvía al mes en curso.
  const periodoCtl = usePeriodo("mes-actual");
  // Los cambios entre medios se leen acá una vez: los usan el resumen (para
  // los totales por medio) y su propia vista.
  const cambiosCtl = useCambiosMedio(store);

  return (
    <div>
      <div className="chip-row" style={{ marginBottom: 6 }}>
        <button className={"chip" + (vista === "resumen" ? " is-active" : "")} onClick={() => setVista("resumen")}>Resumen del período</button>
        <button className={"chip" + (vista === "cobros" ? " is-active" : "")} onClick={() => setVista("cobros")}>Cobros registrados</button>
        <button className={"chip" + (vista === "cambios" ? " is-active" : "")} onClick={() => setVista("cambios")}>Cambios entre medios</button>
      </div>
      {/* Una línea para no tener que adivinar qué mira cada vista: es la
          confusión típica cuando dos pantallas hablan de la misma plata. */}
      <div style={{ fontSize: 12, color: "var(--ink-3)", marginBottom: 18, lineHeight: 1.5 }}>
        {vista === "resumen"
          ? "Los remitos del período: qué se facturó, cuánto de eso se cobró y cuánto falta."
          : vista === "cobros"
            ? "Los pagos por su propia fecha: qué plata entró en el período y contra qué remito se imputó."
            : "Efectivo que se pasó a digital y al revés: no cambia lo que entró, sí cuánto queda en cada medio."}
      </div>
      {vista === "resumen"
        ? <FacturacionResumen store={store} periodoCtl={periodoCtl} cambiosCtl={cambiosCtl} onVerCobros={() => setVista("cobros")} onVerCambios={() => setVista("cambios")}/>
        : vista === "cobros"
          ? <FacturacionCobros store={store} periodoCtl={periodoCtl} onVerResumen={() => setVista("resumen")}/>
          : <FacturacionCambios store={store} periodoCtl={periodoCtl} cambiosCtl={cambiosCtl}/>}
    </div>
  );
}

// =====================================================================
// CAMBIOS ENTRE MEDIOS — la vista
// ---------------------------------------------------------------------
// Un renglón por cambio, recortado por la fecha del cambio con el mismo
// período de la sección. Arriba, cómo queda cada medio en el período: lo que
// se cobró, lo que entró y salió por cambios y el saldo final, que es lo que
// después muestra el resumen en "Ingresos por método de pago".
// =====================================================================
function FacturacionCambios({ store, periodoCtl, cambiosCtl }) {
  const { periodo, setPeriodo, bounds, activo: periodoActivo, limpiar: limpiarPeriodo } = periodoCtl;
  const { lista, cargando, falta, error, registrar, anular, prueba, borrarPrueba } = cambiosCtl;
  const [nuevo, setNuevo] = useStateA(false);
  const [anulando, setAnulando] = useStateA(null);   // id que se está anulando
  const [verAnulados, setVerAnulados] = useStateA(false);
  const puedeCargar = store.can("pagos.registrar");

  const meses = useMemoA(() => {
    const set = new Set(cobrosDePedidos(store.orders).map((c) => mesDeTs(c.ts)));
    lista.forEach((c) => set.add(mesDeTs(cambioTs(c))));
    return Array.from(set).sort().reverse();
  }, [store.orders, lista]);

  const delPeriodo = useMemoA(() => (
    lista
      .filter((c) => enPeriodo(cambioTs(c), bounds))
      .filter((c) => verAnulados || cambioVigente(c))
      .sort((a, b) => (cambioTs(b) - cambioTs(a)) || String(b.created_at).localeCompare(String(a.created_at)))
  ), [lista, bounds, verAnulados]);
  const anuladosCount = useMemoA(() => lista.filter((c) => !cambioVigente(c) && enPeriodo(cambioTs(c), bounds)).length, [lista, bounds]);
  const pag = usePaginado(delPeriodo, JSON.stringify([bounds, verAnulados]));

  // Lo cobrado por medio en el período (plata, sin notas de crédito): la base
  // sobre la que se aplican los cambios.
  const medios = useMemoA(() => {
    const cobrado = {};
    cobrosDePedidos(store.orders).forEach((c) => {
      if (c.anulado || c.esCredito || !enPeriodo(c.ts, bounds)) return;
      cobrado[c.metodo] = (cobrado[c.metodo] || 0) + c.monto;
    });
    return mediosConCambios(cobrado, lista, bounds);
  }, [store.orders, lista, bounds]);
  const filasMedios = Object.entries(medios.porMedio).sort((a, b) => b[1].queda - a[1].queda);

  const hacerAnular = async (c) => {
    const motivo = window.prompt(
      `Anular el cambio del ${fechaARDe(c.fecha)}: ${c.desde} → ${c.hacia} por ${fmtPrice(c.monto)}.\n\n` +
      "Deja de contar en los totales y queda en la lista como anulado. ¿Por qué se anula?"
    );
    if (motivo === null) return;
    setAnulando(c.id);
    const r = await anular(c.id, motivo.trim());
    setAnulando(null);
    if (!r.ok) window.alert(r.error);
  };

  if (falta) {
    return (
      <div className="panel">
        <div className="panel-body" style={{ padding: 24, fontSize: 13, color: "var(--ink-2)", lineHeight: 1.6 }}>
          <strong>Falta un paso en la base de datos.</strong> Para guardar los cambios entre medios hay que correr una vez
          {" "}<span className="mono">supabase/cambios_medio_2026-10-29.sql</span> en el SQL Editor de Supabase.
          Hasta entonces Facturación sigue funcionando como siempre.
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="admin-head">
        <div>
          <h1>Cambios entre medios</h1>
          <div className="sub">Efectivo que se pasó a cuenta, o plata de la cuenta que se sacó en efectivo.</div>
        </div>
        {puedeCargar && (
          <button className="btn-primary" onClick={() => setNuevo(true)}>+ Registrar cambio</button>
        )}
      </div>

      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-head" style={{ gap: 10 }}>
          <BarraFiltros activos={periodoActivo ? [labelDePeriodo(periodo)] : []} onLimpiar={limpiarPeriodo}>
            <FiltroPeriodo periodo={periodo} onChange={setPeriodo} meses={meses} defecto="mes-actual" />
          </BarraFiltros>
          <span className="mono" style={{ fontSize: 12, color: "var(--ink-3)" }}>{labelDePeriodo(periodo)}</span>
        </div>
      </div>

      {error && (
        <div style={{ marginBottom: 16, fontSize: 12, color: "#c0392b", border: "1px solid #c0392b", borderRadius: 8, padding: "10px 12px" }}>{error}</div>
      )}
      {prueba && (
        <div style={{ marginBottom: 16, fontSize: 12, color: "var(--ink-2)", background: "var(--bg-2)", borderRadius: 8, padding: "10px 12px", lineHeight: 1.5, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span>
            <strong>Servidor de pruebas:</strong> los cambios que cargues o anules acá quedan solo en este navegador y no se guardan en la base.
            Los números se calculan igual que en el panel real.
          </span>
          <button className="btn-ghost" style={{ fontSize: 11, padding: "4px 10px" }} onClick={borrarPrueba}>Borrar mis pruebas</button>
        </div>
      )}

      <div className="panel" style={{ marginBottom: 24 }}>
        <div className="panel-head">
          <h3>Cómo queda cada medio</h3>
          <span style={{ fontSize: 11, color: "var(--ink-3)" }}>
            {medios.cantidad} cambio{medios.cantidad !== 1 ? "s" : ""} en el período · {fmtPrice(medios.movido)} movidos
          </span>
        </div>
        <div className="panel-body">
          {filasMedios.length === 0 ? (
            <div style={{ padding: 24, textAlign: "center", color: "var(--ink-3)", fontSize: 13 }}>Sin cobros ni cambios en el período.</div>
          ) : (
            <div className="tbl-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Medio</th>
                    <th style={{ textAlign: "right" }}>Cobrado</th>
                    <th style={{ textAlign: "right" }}>Entró por cambios</th>
                    <th style={{ textAlign: "right" }}>Salió por cambios</th>
                    <th style={{ textAlign: "right" }}>Queda</th>
                  </tr>
                </thead>
                <tbody>
                  {filasMedios.map(([m, r]) => (
                    <tr key={m}>
                      <td>{m}</td>
                      <td className="mono" style={{ textAlign: "right" }}>{fmtPrice(r.cobrado)}</td>
                      <td className="mono" style={{ textAlign: "right", color: r.entra ? "#2a9d5c" : "var(--ink-3)" }}>{r.entra ? `+${fmtPrice(r.entra)}` : "—"}</td>
                      <td className="mono" style={{ textAlign: "right", color: r.sale ? "#c0392b" : "var(--ink-3)" }}>{r.sale ? `−${fmtPrice(r.sale)}` : "—"}</td>
                      <td className="mono" style={{ textAlign: "right", fontWeight: 700, color: r.queda < 0 ? "#c0392b" : "var(--ink)" }}>{fmtPrice(r.queda)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {filasMedios.some(([, r]) => r.queda < 0) && (
            <div style={{ marginTop: 10, fontSize: 12, color: "var(--ink-3)", lineHeight: 1.5 }}>
              Un medio en negativo quiere decir que en el período se movió más plata de ese medio de la que se cobró con él
              (por ejemplo, efectivo de cobros de un mes anterior). El total no cambia.
            </div>
          )}
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h3>Cambios del período</h3>
          {anuladosCount > 0 && (
            <label style={{ fontSize: 12, color: "var(--ink-3)", display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
              <input type="checkbox" checked={verAnulados} onChange={(e) => setVerAnulados(e.target.checked)}/>
              Ver anulados ({anuladosCount})
            </label>
          )}
        </div>
        <div className="panel-body">
          {cargando ? (
            <div style={{ padding: 24, textAlign: "center", color: "var(--ink-3)", fontSize: 13 }}>Cargando…</div>
          ) : delPeriodo.length === 0 ? (
            <div style={{ padding: 24, textAlign: "center", color: "var(--ink-3)", fontSize: 13 }}>
              No hay cambios entre medios en el período.
            </div>
          ) : (
            <div className="tbl-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Fecha</th><th>De</th><th>A</th><th style={{ textAlign: "right" }}>Monto</th><th>Notas</th><th>Cargado por</th><th></th>
                  </tr>
                </thead>
                <tbody>
                  {pag.visibles.map((c) => {
                    const anulado = !cambioVigente(c);
                    return (
                      <tr key={c.id} style={anulado ? { color: "var(--ink-3)" } : undefined}>
                        <td className="mono" style={{ fontSize: 12, whiteSpace: "nowrap" }}>{fechaARDe(c.fecha)}</td>
                        <td style={{ fontSize: 12 }}>{c.desde}</td>
                        <td style={{ fontSize: 12 }}>{c.hacia}</td>
                        <td className="mono" style={{ textAlign: "right", fontWeight: 700, textDecoration: anulado ? "line-through" : "none" }}>{fmtPrice(c.monto)}</td>
                        <td style={{ fontSize: 12, color: "var(--ink-2)" }}>
                          {c.notas || "—"}
                          {c.prueba && <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 700, textTransform: "uppercase", color: "#1c6cae" }}>prueba</span>}
                          {anulado && (
                            <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", color: "#c0392b", marginTop: 2 }}>
                              Anulado{c.anulado_por ? ` por ${c.anulado_por}` : ""}{c.anulado_motivo ? ` · ${c.anulado_motivo}` : ""}
                            </div>
                          )}
                        </td>
                        <td style={{ fontSize: 11, color: "var(--ink-3)" }}>
                          {c.registrado_por || "—"}
                          {c.created_at && <div>{new Date(c.created_at).toLocaleDateString("es-AR")}</div>}
                        </td>
                        <td style={{ textAlign: "right" }}>
                          {!anulado && puedeCargar && (
                            <button className="btn-ghost" style={{ fontSize: 11, padding: "4px 10px" }} disabled={anulando === c.id} onClick={() => hacerAnular(c)}>
                              {anulando === c.id ? "Anulando…" : "Anular"}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <Paginador pag={pag}/>
            </div>
          )}
        </div>
      </div>

      {nuevo && <CambioMedioModal onClose={() => setNuevo(false)} registrar={registrar}/>}
    </div>
  );
}

function CambioMedioModal({ onClose, registrar }) {
  const [dia, setDia] = useStateA(() => hoyISO());
  const [desde, setDesde] = useStateA("Efectivo");
  const [hacia, setHacia] = useStateA("Transferencia");
  const [monto, setMonto] = useStateA("");
  const [notas, setNotas] = useStateA("");
  const [guardando, setGuardando] = useStateA(false);
  const [listo, setListo] = useStateA(false);
  const [error, setError] = useStateA("");

  const valor = Math.round((Number(monto) || 0) * 100) / 100;
  const invertir = () => { setDesde(hacia); setHacia(desde); };

  const guardar = async () => {
    if (guardando || listo) return;
    if (desde === hacia) { setError("El medio de origen y el de destino tienen que ser distintos."); return; }
    if (!(valor > 0)) { setError("Poné un monto mayor a 0."); return; }
    setGuardando(true); setError("");
    const r = await registrar({ fecha: dia, desde, hacia, monto: valor, notas: notas.trim() });
    setGuardando(false);
    if (!r.ok) { setError(r.error); return; }
    setListo(true);
    setTimeout(onClose, 900);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
        <div className="modal-head">
          <h3 style={{ fontSize: 20 }}>Registrar cambio entre medios</h3>
          <button className="icon-btn" onClick={onClose}><Icon.close width="18" height="18"/></button>
        </div>
        <div className="modal-body">
          <p style={{ fontSize: 13, color: "var(--ink-2)", marginBottom: 18, lineHeight: 1.6 }}>
            Por ejemplo: se depositó en la cuenta el efectivo de varios cobros. El total que entró en el mes no cambia;
            el monto se descuenta del medio de origen y se suma al de destino en la fecha del cambio.
          </p>

          <div className="field">
            <label>Fecha del cambio</label>
            <div style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 34 }}>
              <CalendarioDia value={dia} onChange={(d) => setDia(d || hoyISO())} />
              <span className="mono" style={{ fontSize: 12, color: "var(--ink-3)" }}>{fechaARDe(dia)}</span>
            </div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", columnGap: 10, alignItems: "flex-end" }}>
            <div className="field" style={{ flex: "1 1 150px", minWidth: 0 }}>
              <label>De</label>
              <select value={desde} onChange={(e) => setDesde(e.target.value)} style={{ width: "100%", paddingLeft: 10 }}>
                {METODOS_PAGO.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <button type="button" className="icon-btn" style={{ flex: "none", marginBottom: 14, fontSize: 16 }} onClick={invertir} title="Invertir origen y destino" aria-label="Invertir origen y destino">⇄</button>
            <div className="field" style={{ flex: "1 1 150px", minWidth: 0 }}>
              <label>A</label>
              <select value={hacia} onChange={(e) => setHacia(e.target.value)} style={{ width: "100%", paddingLeft: 10 }}>
                {METODOS_PAGO.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
          </div>

          <div className="field">
            <label>Monto</label>
            <input type="number" min={0} value={monto} onChange={(e) => setMonto(e.target.value)} placeholder="0" autoFocus/>
          </div>

          <div className="field">
            <label>Notas (opcional)</label>
            <input type="text" value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Ej. depósito del efectivo de la semana"/>
          </div>

          {desde !== hacia && valor > 0 && (
            <div style={{ fontSize: 13, color: "var(--ink-2)", background: "var(--bg-2)", borderRadius: 8, padding: "10px 12px", lineHeight: 1.6 }}>
              <strong>{desde}</strong> <span className="mono" style={{ color: "#c0392b" }}>−{fmtPrice(valor)}</span>
              {" · "}
              <strong>{hacia}</strong> <span className="mono" style={{ color: "#2a9d5c" }}>+{fmtPrice(valor)}</span>
              {" · "}el {fechaARDe(dia)}
            </div>
          )}
          {error && (
            <div style={{ marginTop: 14, fontSize: 12, color: "#c0392b", background: "var(--bg-2)", border: "1px solid #c0392b", borderRadius: 8, padding: "10px 12px", lineHeight: 1.5 }}>
              {error}
            </div>
          )}
        </div>
        <div className="modal-foot">
          <button className="btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="btn-primary" onClick={guardar} disabled={guardando || listo || desde === hacia || !(valor > 0)}>
            {listo ? "✓ Registrado" : guardando ? "Guardando…" : "Registrar cambio"}
          </button>
        </div>
      </div>
    </div>
  );
}

// =====================================================================
// COBROS REGISTRADOS — el libro de cobranzas
// ---------------------------------------------------------------------
// Un renglón por pago: cuándo entró la plata, de quién, contra qué remito, con
// qué método y con qué comprobante. El período recorta por la FECHA DEL COBRO,
// no por la del remito: así se ve lo que se cobró este mes aunque el remito sea
// de hace tres, que es justo lo que no se podía mirar en ningún lado.
// =====================================================================
function FacturacionCobros({ store, periodoCtl, onVerResumen }) {
  const propio = usePeriodo("mes-actual"); // solo si el componente se usa suelto
  const { periodo, setPeriodo, bounds, activo: periodoActivo, limpiar: limpiarPeriodo } = periodoCtl || propio;
  const [search, setSearch] = useStateA("");
  const [metodoF, setMetodoF] = useStateA("todos");
  const [origenF, setOrigenF] = useStateA("todos");   // todos | anteriores | delMes
  const [claseF, setClaseF] = useStateA("todos");     // todos | pago | credito
  const [cobrarOpen, setCobrarOpen] = useStateA(false);
  const [reciboId, setReciboId] = useStateA(null);
  const [remitoId, setRemitoId] = useStateA(null);
  const [bajando, setBajando] = useStateA(false);

  const puedeCobrar = store.can("pagos.registrar");
  const puedeVerRemito = store.can("pedidos.ver");
  const puedeEditarRemito = store.can("pedidos.editar");

  const periodoLabel = labelDePeriodo(periodo);

  const todos = useMemoA(() => cobrosDePedidos(store.orders), [store.orders]);
  // Los meses que se ofrecen son los que tienen COBROS, no los que tienen
  // pedidos: acá el eje del tiempo es cuándo entró la plata.
  const meses = useMemoA(() => {
    const set = new Set(todos.map((c) => mesDeTs(c.ts)));
    return Array.from(set).sort().reverse();
  }, [todos]);
  const metodos = useMemoA(() => Array.from(new Set(todos.map((c) => c.metodo))).sort(), [todos]);

  const filtrados = useMemoA(() => {
    const q = searchNormalize(search.trim()); // ignora tildes
    return todos.filter((c) => {
      if (!enPeriodo(c.ts, bounds)) return false;
      if (metodoF !== "todos" && c.metodo !== metodoF) return false;
      if (claseF === "pago" && c.esCredito) return false;
      if (claseF === "credito" && !c.esCredito) return false;
      if (origenF === "anteriores" && !cobroAtrasado(c, bounds)) return false;
      if (origenF === "delMes" && cobroAtrasado(c, bounds)) return false;
      if (!q) return true;
      return [c.cliente, c.dni, c.remito, c.metodo, c.comprobante, c.notas]
        .some((v) => searchNormalize(v).includes(q));
    });
  }, [todos, bounds, metodoF, claseF, origenF, search]);
  const pagCobros = usePaginado(filtrados, JSON.stringify([bounds, metodoF, claseF, origenF, search]));

  const resumen = useMemoA(() => {
    // Un cobro de un remito anulado se sigue viendo (existió), pero no suma:
    // esa plata se devolvió. Es la misma regla que usa el resumen del período.
    let plata = 0, credito = 0, anteriores = 0, anulados = 0, anuladoMonto = 0;
    filtrados.forEach((c) => {
      if (c.anulado) { anulados++; anuladoMonto += c.monto; return; }
      if (c.esCredito) credito += c.monto;
      else plata += c.monto;
      if (cobroAtrasado(c, bounds) && !c.esCredito) anteriores += c.monto;
    });
    return { plata, credito, anteriores, anulados, anuladoMonto, cantidad: filtrados.length - anulados };
  }, [filtrados]);

  // Lo que falta cobrar HOY, en dos partes: lo que salió de remitos del propio
  // período y lo que viene de antes. No se recorta por período —una deuda no
  // deja de existir porque uno mire otro mes— pero sí se parte con el mismo
  // corte, así se entiende cuánto de la deuda es vieja.
  const deuda = useMemoA(() => {
    let monto = 0, remitos = 0, viejos = 0, montoViejo = 0;
    (store.orders || []).forEach((o) => {
      if (o.consumoInterno || o.status === "anulado" || o.paymentStatus === "anulado") return;
      const s = saldoDe(o);
      if (s <= 0) return;
      monto += s; remitos++;
      if (bounds && (Number(o.ts) || 0) < bounds.from) { viejos++; montoViejo += s; }
    });
    return { monto, remitos, viejos, montoViejo };
  }, [store.orders, bounds]);

  const filtrosActivos = [];
  if (periodoActivo) filtrosActivos.push(periodoLabel);
  if (metodoF !== "todos") filtrosActivos.push(metodoF);
  if (claseF !== "todos") filtrosActivos.push(claseF === "pago" ? "Solo pagos" : "Solo notas de crédito");
  if (origenF !== "todos") filtrosActivos.push(origenF === "anteriores" ? "Solo cobranza atrasada" : "Solo remitos del período");
  const limpiarTodo = () => { limpiarPeriodo(); setMetodoF("todos"); setClaseF("todos"); setOrigenF("todos"); };

  const reciboOrder = reciboId ? (store.orders || []).find((o) => o.id === reciboId) : null;
  const remitoOrder = remitoId ? (store.orders || []).find((o) => o.id === remitoId) : null;

  const descargar = async () => {
    if (bajando) return;
    setBajando(true);
    try {
      await downloadCobrosPDF({
        periodo: periodoLabel,
        filtros: filtrosActivos,
        cobros: filtrados.map((c) => ({ ...c, atrasado: cobroAtrasado(c, bounds) })),
        resumen, deuda,
      });
    }
    finally { setBajando(false); }
  };

  const card = (label, value, color, sub) => (
    <div className="stat-card">
      <div className="stat-label">{label}</div>
      <div className="stat-val mono" style={{ fontSize: 26, fontFamily: "var(--mono)", color: color || "var(--ink)" }}>{value}</div>
      {sub && <div className="stat-meta">{sub}</div>}
    </div>
  );

  const fechaCorta = (ts) => new Date(ts).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });

  return (
    <div>
      <div className="admin-head">
        <div>
          <h1>Cobros registrados</h1>
          <div className="sub">Cada pago con su fecha, su cliente y el remito al que se imputó. El período recorta por la fecha en que se cobró.</div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <BotonDescarga
            texto="Descargar cobros"
            titulo="Descargar el libro de cobranzas"
            bajando={bajando}
            disabled={!filtrados.length}
            onPDF={descargar}
            onExcel={() => cobrosExcel({
              periodo: periodoLabel,
              filtros: filtrosActivos,
              cobros: filtrados.map((c) => ({ ...c, atrasado: cobroAtrasado(c, bounds) })),
              resumen, deuda,
            })}
          />
          {onVerResumen && (
            <button className="btn-ghost" onClick={onVerResumen}>← Volver al resumen</button>
          )}
          {puedeCobrar && (
            <button className="btn-primary" onClick={() => setCobrarOpen(true)}>+ Registrar cobro</button>
          )}
        </div>
      </div>

      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-head" style={{ gap: 10 }}>
          <BarraFiltros
            search={search}
            setSearch={setSearch}
            placeholder="Buscar por cliente, remito o comprobante…"
            activos={filtrosActivos}
            onLimpiar={limpiarTodo}
          >
            <FiltroPeriodo periodo={periodo} onChange={setPeriodo} meses={meses} defecto="mes-actual" ayudaMes="Los últimos meses con cobros registrados." />

            <GrupoFiltro titulo="Método de pago">
              <button className={"chip" + (metodoF === "todos" ? " is-active" : "")} onClick={() => setMetodoF("todos")}>Todos</button>
              {metodos.map((m) => (
                <button key={m} className={"chip" + (metodoF === m ? " is-active" : "")} onClick={() => setMetodoF(m)}>{m}</button>
              ))}
            </GrupoFiltro>

            <GrupoFiltro titulo="Qué se cobró" ayuda="Una nota de crédito descuenta saldo, pero no es plata que entró.">
              <button className={"chip" + (claseF === "todos" ? " is-active" : "")} onClick={() => setClaseF("todos")}>Todo</button>
              <button className={"chip" + (claseF === "pago" ? " is-active" : "")} onClick={() => setClaseF("pago")}>Solo pagos</button>
              <button className={"chip" + (claseF === "credito" ? " is-active" : "")} onClick={() => setClaseF("credito")}>Solo notas de crédito</button>
            </GrupoFiltro>

            <GrupoFiltro titulo="De cuándo es el remito" ayuda="Atrasada = el cobro entró en el período pero el remito es de antes.">
              <button className={"chip" + (origenF === "todos" ? " is-active" : "")} onClick={() => setOrigenF("todos")}>Todos</button>
              <button className={"chip" + (origenF === "anteriores" ? " is-active" : "")} onClick={() => setOrigenF("anteriores")}>Solo cobranza atrasada</button>
              <button className={"chip" + (origenF === "delMes" ? " is-active" : "")} onClick={() => setOrigenF("delMes")}>Solo remitos del período</button>
            </GrupoFiltro>
          </BarraFiltros>
          <span className="mono" style={{ fontSize: 12, color: "var(--ink-3)" }}>{periodoLabel}</span>
        </div>
      </div>

      <div className="stat-grid">
        {card("Cobrado en el período", fmtPrice(resumen.plata), "#2a9d5c", `${resumen.cantidad} movimiento${resumen.cantidad !== 1 ? "s" : ""} · ${periodoLabel}`)}
        {card("Cobranza atrasada", fmtPrice(resumen.anteriores), resumen.anteriores > 0 ? "#1c6cae" : "var(--ink-3)",
          bounds ? "De remitos anteriores al período" : "Con el período en Todo no hay remitos de afuera")}
        {card("Crédito aplicado", fmtPrice(resumen.credito), "var(--ink-2)", "Notas de crédito: descuentan saldo, no entra plata")}
        {card("Pendiente de cobro", fmtPrice(deuda.monto), deuda.monto > 0 ? "#c0392b" : "#2a9d5c",
          `${deuda.remitos} remito${deuda.remitos !== 1 ? "s" : ""} con saldo${bounds ? ` · ${fmtPrice(deuda.montoViejo)} de antes del período` : " · toda la deuda viva"}`)}
      </div>

      <div className="panel" style={{ marginTop: 24 }}>
        <div className="panel-head">
          <h3>Movimientos de cobranza</h3>
          <span className="mono" style={{ fontSize: 12, color: "var(--ink-3)" }}>
            {filtrados.length} cobro{filtrados.length !== 1 ? "s" : ""}
            {resumen.anulados > 0 && ` · ${resumen.anulados} de remito${resumen.anulados !== 1 ? "s" : ""} anulado${resumen.anulados !== 1 ? "s" : ""}`}
          </span>
        </div>
        <div className="panel-body">
          {filtrados.length === 0 ? (
            <div style={{ padding: 24, textAlign: "center", color: "var(--ink-3)", fontSize: 13 }}>
              Sin cobros registrados con estos filtros.
            </div>
          ) : (
            <div className="tbl-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Fecha del cobro</th><th>Cliente</th><th>Remito</th><th>Fecha del remito</th>
                    <th>Método</th><th>Detalle</th><th style={{ textAlign: "right" }}>Monto</th><th></th>
                  </tr>
                </thead>
                <tbody>
                  {pagCobros.visibles.map((c) => {
                    const atrasado = cobroAtrasado(c, bounds);
                    return (
                      <tr key={c.key}>
                        <td className="mono" style={{ fontSize: 12, whiteSpace: "nowrap" }}>{fechaCorta(c.ts)}</td>
                        <td style={{ fontSize: 12 }}>
                          {c.cliente || "—"}
                          {c.anulado && <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 700, textTransform: "uppercase", color: "#c0392b" }}>remito anulado</span>}
                        </td>
                        <td className="mono" style={{ fontSize: 11 }}>{c.remito}</td>
                        <td style={{ fontSize: 12, whiteSpace: "nowrap" }}>
                          {fechaCorta(c.tsPedido)}
                          {atrasado && (
                            <span title="Cobranza atrasada: el remito es anterior al período que se está mirando" style={{ marginLeft: 6, fontSize: 10, fontWeight: 700, textTransform: "uppercase", color: "#1c6cae" }}>
                              {mesLabel(mesDeTs(c.tsPedido))}
                            </span>
                          )}
                        </td>
                        <td style={{ fontSize: 12, color: c.esCredito ? "var(--ink-3)" : "var(--ink-2)" }}>{c.metodo}</td>
                        <td style={{ fontSize: 12, color: "var(--ink-3)", maxWidth: 260 }}>
                          {c.comprobante && <strong style={{ color: "var(--ink-2)" }}>{c.comprobante}{c.notas ? " · " : ""}</strong>}
                          {c.notas || (c.comprobante ? "" : "—")}
                          {c.registradoPor && (
                            <div style={{ fontSize: 10, marginTop: 2 }}>
                              cargado por {c.registradoPor}{c.registradoTs ? ` el ${fechaCorta(c.registradoTs)}` : ""}
                            </div>
                          )}
                        </td>
                        <td className="mono" style={{ textAlign: "right", fontWeight: 700, color: c.esCredito ? "var(--ink-3)" : "#2a9d5c" }}>
                          {fmtPrice(c.monto)}
                          {c.comision > 0 && (
                            <div style={{ fontSize: 10, fontWeight: 400, color: "var(--ink-3)" }} title="Lo que pagó la clienta menos lo que se quedó Mercado Pago">
                              pagó {fmtPrice(c.bruto)} · −{fmtPrice(c.comision)} MP
                            </div>
                          )}
                        </td>
                        <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                          <button className="btn-ghost" style={{ fontSize: 11, padding: "4px 10px" }} onClick={() => setReciboId(c.orderId)}>Recibo</button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={6} style={{ textAlign: "right", fontWeight: 700 }}>Total cobrado (sin notas de crédito)</td>
                    <td className="mono" style={{ textAlign: "right", fontWeight: 800 }}>{fmtPrice(resumen.plata)}</td>
                    <td></td>
                  </tr>
                  {resumen.anulados > 0 && (
                    <tr>
                      <td colSpan={6} style={{ textAlign: "right", fontSize: 11, color: "var(--ink-3)" }}>
                        No se suman {resumen.anulados} cobro{resumen.anulados !== 1 ? "s" : ""} de remitos anulados
                      </td>
                      <td className="mono" style={{ textAlign: "right", fontSize: 11, color: "var(--ink-3)" }}>{fmtPrice(resumen.anuladoMonto)}</td>
                      <td></td>
                    </tr>
                  )}
                </tfoot>
              </table>
              <Paginador pag={pagCobros}/>
            </div>
          )}
        </div>
      </div>

      {cobrarOpen && (
        <RegistrarCobroModal
          store={store}
          onClose={() => setCobrarOpen(false)}
          onDone={() => setCobrarOpen(false)}
        />
      )}

      {reciboOrder && (
        <PaymentModal
          order={reciboOrder}
          store={store}
          onClose={() => setReciboId(null)}
          onVerRemito={puedeVerRemito ? () => setRemitoId(reciboOrder.id) : null}
        />
      )}

      {remitoOrder && (
        <RemitoModal
          store={store}
          order={remitoOrder}
          readOnly={remitoOrder.status === "entregado" || remitoOrder.status === "anulado" || !puedeEditarRemito}
          onClose={() => setRemitoId(null)}
        />
      )}
    </div>
  );
}

// =====================================================================
// REGISTRAR UN COBRO — incluso de un remito de hace meses
// ---------------------------------------------------------------------
// Se elige el cliente, se marcan los remitos que ese pago cancela y se pone la
// fecha REAL en que entró la plata (no la de hoy). Cada remito recibe su propio
// pago con el mismo comprobante, así el historial dice siempre de qué remito
// era cada peso. Esa es la diferencia con el "pago general" de Control de
// pagos, que reparte un monto solo, automáticamente, del más viejo al más nuevo.
// =====================================================================
function RegistrarCobroModal({ store, onClose, onDone }) {
  const [q, setQ] = useStateA("");
  const [clienteKey, setClienteKey] = useStateA(null);
  const [dia, setDia] = useStateA(() => hoyISO());
  const [metodo, setMetodo] = useStateA("Transferencia");
  const [comprobante, setComprobante] = useStateA("");
  const [notas, setNotas] = useStateA("");
  const [montos, setMontos] = useStateA({});        // orderId → monto imputado (string)
  const [guardando, setGuardando] = useStateA(false);
  const [listo, setListo] = useStateA(false);
  const [error, setError] = useStateA("");

  // Clientes que hoy deben algo, del que más debe al que menos.
  const clientes = useMemoA(() => (
    groupCustomersFromOrders(store.orders)
      .filter((c) => (c.orders || []).some((o) => saldoDe(o) > 0))
      .sort((a, b) => b.totalPending - a.totalPending)
  ), [store.orders]);

  const filtrados = useMemoA(() => {
    const t = searchNormalize(q.trim()); // ignora tildes
    if (!t) return clientes;
    return clientes.filter((c) => (
      [c.name, c.dni, c.email].some((v) => searchNormalize(v).includes(t))
      // También se encuentra un cliente tipeando el número de su remito
      || (c.orders || []).some((o) => searchNormalize((o.remito && o.remito.numero) || o.id).includes(t))
    ));
  }, [clientes, q]);

  const cliente = clienteKey ? clientes.find((c) => c.key === clienteKey) : null;

  // Los remitos con saldo del cliente, del más viejo al más nuevo: la deuda
  // vieja va arriba, que es la que uno quiere terminar de cobrar.
  const pendientes = useMemoA(() => {
    if (!cliente) return [];
    return (cliente.orders || [])
      .filter((o) => saldoDe(o) > 0 && o.status !== "anulado" && o.paymentStatus !== "anulado")
      .map((o) => ({ o, saldo: saldoDe(o) }))
      .sort((a, b) => a.o.ts - b.o.ts);
  }, [cliente]);

  // Al elegir cliente se precarga el saldo completo de cada remito: el caso
  // normal es "me pagó todo lo que debía" y se destilda lo que no entró.
  const elegirCliente = (c) => {
    setClienteKey(c.key);
    const pre = {};
    (c.orders || []).forEach((o) => {
      const s = saldoDe(o);
      if (s > 0 && o.status !== "anulado" && o.paymentStatus !== "anulado") pre[o.id] = String(Math.round(s));
    });
    setMontos(pre);
  };

  const montoDe = (id) => Math.max(0, Number(montos[id]) || 0);
  const total = pendientes.reduce((s, x) => s + montoDe(x.o.id), 0);
  const lineas = pendientes.filter((x) => montoDe(x.o.id) > 0);

  const setMonto = (id, v) => setMontos((prev) => ({ ...prev, [id]: v }));
  const marcarTodos = () => {
    const pre = {};
    pendientes.forEach(({ o, saldo }) => { pre[o.id] = String(Math.round(saldo)); });
    setMontos(pre);
  };
  const desmarcarTodos = () => setMontos({});

  const registrar = async () => {
    if (guardando) return;
    if (!lineas.length) { setError("Marcá al menos un remito con monto mayor a 0."); return; }
    const fecha = fechaARDe(dia);
    const tsCobro = parseFechaAR(fecha);
    const quien = (store.me && (store.me.nombre || store.me.email)) || store.userEmail || "";
    const excede = lineas.find((x) => montoDe(x.o.id) > x.saldo + 0.5);
    if (excede && !window.confirm(
      `El monto para el remito ${(excede.o.remito && excede.o.remito.numero) || excede.o.id} supera su saldo. ` +
      "Se va a registrar igual y el remito queda pagado de más. ¿Seguir?"
    )) return;

    // Doble carga: el mismo remito ya tiene un pago igual (misma fecha, mismo
    // importe). Pasa cuando dos personas registran la misma transferencia o
    // cuando uno no se acuerda si ya lo cargó. Se avisa, no se bloquea.
    const repetidos = lineas.filter(({ o }) => (o.payments || []).some((pg) => (
      pg.fecha === fecha && Math.round(Number(pg.monto) || 0) === Math.round(montoDe(o.id))
    )));
    if (repetidos.length && !window.confirm(
      `Ya hay un pago del ${fecha} por el mismo importe en ${repetidos.length === 1 ? "el remito" : "los remitos"} ` +
      repetidos.map(({ o }) => (o.remito && o.remito.numero) || o.id).join(", ") +
      ".\n\n¿Registrar igual? (si es el mismo cobro cargado dos veces, cancelá)"
    )) return;

    setGuardando(true);
    const guardados = lineas.map(({ o }) => {
      const pago = {
        ts: tsCobro,
        fecha,
        monto: montoDe(o.id),
        metodo,
        comprobante: comprobante.trim(),
        notas: notas.trim(),
        registradoPor: quien,
        registradoTs: Date.now(),
      };
      const payments = [...(o.payments || []), pago].map((p) => ({ ...p, monto: Number(p.monto) || 0 }));
      return Promise.resolve(
        store.updateOrderPayments(o.id, {
          payments,
          paymentStatus: statusTrasPagos(o, payments),
          adminNotes: o.adminNotes || "",
        })
      );
    });

    // Esto es plata: se espera la confirmación de la base antes de decir que
    // quedó registrado. Un cobro que solo vivió en memoria desaparece al
    // recargar y nadie se entera.
    const res = await Promise.all(guardados);
    setGuardando(false);
    const fallaron = res.filter((r) => r && r.ok === false).length;
    if (fallaron) {
      // El aviso de red ya lo dio el store: acá queda el detalle de cuántos
      // renglones entraron y cuántos no, con el modal todavía abierto.
      setError(`${fallaron} de ${res.length} cobro${res.length !== 1 ? "s" : ""} no se pudo guardar en el servidor. Recargá la página para ver qué quedó registrado y volvé a cargar lo que falte.`);
      return;
    }
    setError("");
    setListo(true);
    setTimeout(() => { onDone ? onDone() : onClose(); }, 900);
  };

  const fechaCorta = (ts) => new Date(ts).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 820 }}>
        <div className="modal-head">
          <h3 style={{ fontSize: 20 }}>Registrar cobro</h3>
          <button className="icon-btn" onClick={onClose}><Icon.close width="18" height="18"/></button>
        </div>
        <div className="modal-body">
          <p style={{ fontSize: 13, color: "var(--ink-2)", marginBottom: 18, lineHeight: 1.6 }}>
            Sirve también para los meses anteriores: poné la fecha en que entró la plata y marcá los remitos que cancela.
            Cada remito queda con su propio pago, así el historial dice siempre <strong>qué se cobró y de qué remito</strong>.
          </p>

          {!cliente ? (
            <>
              <div className="field">
                <label>Cliente</label>
                <input
                  type="text"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Buscar por nombre, DNI, email o número de remito…"
                  autoFocus
                />
              </div>
              {filtrados.length === 0 ? (
                <div style={{ padding: 20, textAlign: "center", color: "var(--ink-3)", fontSize: 13, background: "var(--bg-2)", borderRadius: 8 }}>
                  {clientes.length === 0 ? "No hay remitos con saldo pendiente." : "Ningún cliente con saldo coincide con la búsqueda."}
                </div>
              ) : (
                <div style={{ maxHeight: 320, overflowY: "auto", border: "1px solid var(--line)", borderRadius: 8 }}>
                  <table className="tbl">
                    <thead>
                      <tr><th>Cliente</th><th style={{ textAlign: "right" }}>Remitos con saldo</th><th style={{ textAlign: "right" }}>Debe</th></tr>
                    </thead>
                    <tbody>
                      {filtrados.slice(0, 60).map((c) => {
                        const conSaldo = (c.orders || []).filter((o) => saldoDe(o) > 0).length;
                        return (
                          <tr key={c.key} style={{ cursor: "pointer" }} onClick={() => elegirCliente(c)}>
                            <td style={{ fontSize: 13 }}>
                              <strong>{c.name || "—"}</strong>
                              {c.dni && <span style={{ color: "var(--ink-3)", fontSize: 11, marginLeft: 6 }}>DNI {c.dni}</span>}
                            </td>
                            <td className="mono" style={{ textAlign: "right", fontSize: 12 }}>{conSaldo}</td>
                            <td className="mono" style={{ textAlign: "right", color: "#c0392b" }}>{fmtPrice(c.totalPending)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 700 }}>{cliente.name || "Cliente"}</div>
                  <div style={{ fontSize: 12, color: "var(--ink-3)" }}>
                    {cliente.dni ? `DNI ${cliente.dni} · ` : ""}Debe {fmtPrice(cliente.totalPending)}
                  </div>
                </div>
                <button className="btn-ghost" style={{ fontSize: 12 }} onClick={() => { setClienteKey(null); setMontos({}); }}>Cambiar cliente</button>
              </div>

              <div className="field-row" style={{ gap: 10, alignItems: "flex-end" }}>
                <div className="field">
                  <label>Fecha del cobro</label>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 34 }}>
                    <CalendarioDia value={dia} onChange={(d) => setDia(d || hoyISO())} />
                    <span className="mono" style={{ fontSize: 12, color: "var(--ink-3)" }}>{fechaARDe(dia)}</span>
                  </div>
                </div>
                <div className="field">
                  <label>Método</label>
                  <select value={metodo} onChange={(e) => setMetodo(e.target.value)}>
                    <OpcionesMetodoPago actual={metodo}/>
                  </select>
                </div>
                <div className="field">
                  <label>Comprobante (opcional)</label>
                  <input type="text" value={comprobante} onChange={(e) => setComprobante(e.target.value)} placeholder="Nº de transferencia, recibo…"/>
                </div>
              </div>

              <div className="field">
                <label>Notas (opcional)</label>
                <input type="text" value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Ej. pagó agosto y septiembre juntos"/>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "18px 0 8px" }}>
                <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ink-3)", fontWeight: 700 }}>
                  Qué cancela este cobro
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button className="btn-ghost" style={{ fontSize: 11, padding: "4px 10px" }} onClick={marcarTodos}>Marcar todo</button>
                  <button className="btn-ghost" style={{ fontSize: 11, padding: "4px 10px" }} onClick={desmarcarTodos}>Desmarcar</button>
                </div>
              </div>

              {pendientes.length === 0 ? (
                <div style={{ padding: 16, textAlign: "center", color: "var(--ink-3)", fontSize: 13, background: "var(--bg-2)", borderRadius: 8 }}>
                  Este cliente no tiene remitos con saldo.
                </div>
              ) : (
                <div style={{ maxHeight: 260, overflowY: "auto", border: "1px solid var(--line)", borderRadius: 8 }}>
                  <table className="tbl">
                    <thead>
                      <tr>
                        <th>Remito</th><th>Fecha</th><th style={{ textAlign: "right" }}>Saldo</th>
                        <th style={{ textAlign: "right", width: 130 }}>Se imputa</th><th style={{ textAlign: "right" }}>Queda</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pendientes.map(({ o, saldo }) => {
                        const imputa = montoDe(o.id);
                        const queda = saldo - imputa;
                        const viejo = mesDeTs(o.ts) !== mesDeTs(Date.now());
                        return (
                          <tr key={o.id}>
                            <td className="mono" style={{ fontSize: 11 }}>{(o.remito && o.remito.numero) || o.id}</td>
                            <td style={{ fontSize: 12, whiteSpace: "nowrap" }}>
                              {fechaCorta(o.ts)}
                              {viejo && <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 700, textTransform: "uppercase", color: "#1c6cae" }}>{mesLabel(mesDeTs(o.ts))}</span>}
                            </td>
                            <td className="mono" style={{ textAlign: "right" }}>{fmtPrice(saldo)}</td>
                            <td style={{ textAlign: "right" }}>
                              <input
                                type="number"
                                min={0}
                                value={montos[o.id] || ""}
                                onChange={(e) => setMonto(o.id, e.target.value)}
                                placeholder="0"
                                style={{ width: 120, textAlign: "right", fontSize: 12 }}
                              />
                            </td>
                            <td className="mono" style={{ textAlign: "right", color: queda > 0 ? "#c0392b" : "var(--ink-3)" }}>{fmtPrice(Math.max(queda, 0))}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--line)" }}>
                <span style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ink-3)" }}>
                  Total del cobro · {fechaARDe(dia)}
                </span>
                <span className="mono" style={{ fontSize: 19, fontWeight: 800, color: "#2a9d5c" }}>{fmtPrice(total)}</span>
              </div>
            </>
          )}
          {error && (
            <div style={{ marginTop: 14, fontSize: 12, color: "#c0392b", background: "var(--bg-2)", border: "1px solid #c0392b", borderRadius: 8, padding: "10px 12px", lineHeight: 1.5 }}>
              {error}
            </div>
          )}
        </div>
        <div className="modal-foot">
          <button className="btn-ghost" onClick={onClose}>Cancelar</button>
          {cliente && (
            <button className="btn-primary" onClick={registrar} disabled={guardando || listo || !lineas.length}>
              {listo ? "✓ Registrado" : guardando ? "Guardando…" : `Registrar ${fmtPrice(total)}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// El libro de cobranzas, en papel: las mismas filas que se ven en pantalla,
// con los filtros usados anotados arriba para que el PDF se entienda solo
// cuando se comparte o se archiva.
// ---------------------------------------------------------------------
function cobrosDoc({ periodo, filtros, cobros, resumen, deuda }) {
  const money = (n) => "$ " + Math.round(Number(n) || 0).toLocaleString("es-AR");
  const logoUrl = window.location.origin + "/assets/logo-vertical.png";
  const fechaCorta = (ts) => new Date(ts).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });
  const esc = (v) => String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  const card = (label, value, color, sub) => `
    <div style="flex:1;border:1px solid #e2e2e2;border-radius:8px;padding:11px 13px;background:#fafafa">
      <div style="font-size:9.5px;text-transform:uppercase;letter-spacing:0.08em;color:#888;font-weight:700">${label}</div>
      <div style="font-size:17px;font-weight:800;font-family:monospace;color:${color || "#222"};margin-top:4px">${value}</div>
      <div style="font-size:9.5px;color:#888;margin-top:3px">${sub || ""}</div>
    </div>`;

  const th = (txt, extra) => `<th style="border:1px solid #ddd;padding:6px 9px;font-size:10px;text-transform:uppercase;letter-spacing:0.05em;text-align:left;${extra || ""}">${txt}</th>`;
  const td = (txt, extra) => `<td style="border:1px solid #ddd;padding:6px 9px;font-size:11.5px;${extra || ""}">${txt}</td>`;

  const filas = (cobros || []).length
    ? cobros.map((c) => {
        const detalle = [c.comprobante, c.notas].filter(Boolean).map(esc).join(" · ");
        const marca = c.atrasado
          ? ` <span style="color:#1c6cae;font-size:9px;font-weight:700;text-transform:uppercase">atrasado</span>`
          : "";
        return `
      <tr>
        ${td(fechaCorta(c.ts), "width:74px;font-family:monospace;font-size:11px")}
        ${td(esc(c.cliente) || "—")}
        ${td(esc(c.remito), "font-family:monospace;font-size:11px;width:84px")}
        ${td(fechaCorta(c.tsPedido) + marca, "width:112px")}
        ${td(esc(c.metodo), "width:92px")}
        ${td((detalle || "—") + (c.anulado ? ` <span style="color:#c0392b;font-size:9px;font-weight:700;text-transform:uppercase">remito anulado — no suma</span>` : ""), "color:#555")}
        ${td(money(c.monto) + (c.comision > 0 ? `<div style="font-size:8.5px;color:#888">pagó ${money(c.bruto)} · −${money(c.comision)} MP</div>` : ""), `text-align:right;font-family:monospace;${c.anulado ? "color:#c0392b;text-decoration:line-through" : c.esCredito ? "color:#888" : ""}`)}
      </tr>`;
      }).join("")
    : `<tr>${td("Sin cobros en el período.", "color:#888")}${td("")}${td("")}${td("")}${td("")}${td("")}${td("")}</tr>`;

  const body = `
  <div data-nocut style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #333;padding-bottom:14px;margin-bottom:16px">
    <div>
      <div style="font-size:22px;font-weight:800;letter-spacing:0.02em">LIBRO DE COBRANZAS</div>
      <div style="font-size:13px;font-weight:700;color:#1c6cae;margin-top:4px">${esc(periodo)}</div>
      <div style="font-size:11px;color:#666;margin-top:6px">
        ${(cobros || []).length} movimiento${(cobros || []).length !== 1 ? "s" : ""} de cobranza${(filtros || []).length ? ` · Filtros: ${esc((filtros || []).join(" · "))}` : ""}
      </div>
    </div>
    <img src="${logoUrl}" alt="Somos Setas" style="max-height:60px" onerror="this.style.display='none'"/>
  </div>

  <div data-nocut style="display:flex;gap:9px;margin-bottom:18px">
    ${card("Cobrado en el período", money(resumen.plata), "#2a9d5c", `${resumen.cantidad} movimientos`)}
    ${card("Cobranza atrasada", money(resumen.anteriores), "#1c6cae", "De remitos anteriores al período")}
    ${card("Crédito aplicado", money(resumen.credito), "#666", "No es plata que entró")}
    ${card("Pendiente de cobro", money(deuda.monto), deuda.monto > 0 ? "#c0392b" : "#2a9d5c", `${deuda.remitos} remitos con saldo`)}
  </div>

  <div data-nocut style="font-size:10px;text-transform:uppercase;letter-spacing:0.06em;color:#888;font-weight:700;padding-bottom:35px;margin-bottom:-30px">Movimientos de cobranza</div>
  <table style="width:100%;border-collapse:collapse">
    <tr style="background:#eee">
      ${th("Fecha del cobro", "width:88px")}${th("Cliente")}${th("Remito", "width:84px")}${th("Fecha del remito", "width:114px")}${th("Método", "width:92px")}${th("Detalle")}${th("Monto", "text-align:right;width:100px")}
    </tr>
    ${filas}
    <tr>
      <td colspan="6" style="border:1px solid #ddd;padding:8px 9px;font-size:12px;text-align:right;font-weight:700;background:#fafafa">TOTAL COBRADO (sin notas de crédito)</td>
      <td style="border:1px solid #ddd;padding:8px 9px;font-size:14px;text-align:right;font-weight:800;font-family:monospace;background:#fafafa">${money(resumen.plata)}</td>
    </tr>
    ${resumen.anulados ? `<tr>
      <td colspan="6" style="border:1px solid #ddd;padding:6px 9px;font-size:10.5px;text-align:right;color:#888">No se suman ${resumen.anulados} cobro${resumen.anulados !== 1 ? "s" : ""} de remitos anulados</td>
      <td style="border:1px solid #ddd;padding:6px 9px;font-size:10.5px;text-align:right;font-family:monospace;color:#888">${money(resumen.anuladoMonto)}</td>
    </tr>` : ""}
  </table>

  <div data-nocut style="margin-top:24px;font-size:10px;color:#999;text-align:center">Generado desde el panel de Somos Setas · ${new Date().toLocaleString("es-AR")}</div>`;

  return { titulo: `Cobranzas - ${periodo}`, body };
}

function printCobros(params) {
  printDoc(cobrosDoc(params));
}

async function downloadCobrosPDF(params) {
  return downloadDocPDF(cobrosDoc(params), () => printCobros(params));
}

function FacturacionResumen({ store, periodoCtl, cambiosCtl, onVerCobros, onVerCambios }) {
  const cambiosLista = (cambiosCtl && cambiosCtl.lista) || [];
  const propio = usePeriodo("mes-actual"); // solo si el componente se usa suelto
  const { periodo, setPeriodo, bounds, activo: periodoActivo, limpiar: limpiarPeriodo } = periodoCtl || propio;
  const [bajando, setBajando] = useStateA(false);
  const [remitoId, setRemitoId] = useStateA(null);
  const meses = useMemoA(() => mesesDePedidos(store.orders), [store.orders]);

  // Desde el listado se abre el remito, igual que en Pedidos y en la ficha del
  // cliente: ver un saldo raro y no poder mirar qué se facturó era un callejón.
  const puedeVerRemito = store.can("pedidos.ver");
  const puedeEditarRemito = store.can("pedidos.editar");
  const remitoOrder = remitoId ? (store.orders || []).find((o) => o.id === remitoId) : null;

  const periodoLabel = () => labelDePeriodo(periodo);

  // Las tarjetas dicen "mes actual" cuando se está mirando el mes en curso, que
  // es el caso normal; con cualquier otro recorte pasan a decir "del período"
  // para no mentir (el filtro también acepta un mes viejo, un día o un tramo).
  const esMesEnCurso = periodo === "mes-actual";
  const esMesEntero = esMesEnCurso || periodo === "mes-anterior" || /^\d{4}-\d{2}$/.test(periodo);
  const sufijoPeriodo = esMesEnCurso ? "mes actual" : "del período";
  const etiquetaAnteriores = esMesEntero ? "Faltante meses anteriores" : "Faltante de remitos anteriores";

  const data = useMemoA(() => {
    const inPeriod = (store.orders || []).filter(o => {
      // El consumo interno no es plata que entra ni que se deba: descuenta
      // stock, pero no factura. Se cuenta en la plataforma de stock.
      if (o.consumoInterno) return false;
      if (!bounds) return true;
      const t = Number(o.ts) || 0;
      return t >= bounds.from && t <= bounds.to;
    });
    const paidOf = (o) => (o.payments || []).reduce((s, p) => s + (Number(p.monto) || 0), 0);
    const vigentes = inPeriod.filter(o => o.status !== "anulado");
    const anulados = inPeriod.filter(o => o.status === "anulado");

    // LO FACTURADO sale de los remitos del período: qué se vendió este mes.
    // Un pedido cobrado con Mercado Pago factura lo que llega (precio menos la
    // comisión que se quedó Mercado Pago); el precio se sigue viendo en el
    // listado. La comisión baja igual lo facturado y lo pagado, así que el
    // faltante no cambia y las tarjetas siguen cerrando.
    let facturado = 0, porCobrar = 0, comisionMP = 0, comisionMPCount = 0;
    const tipos = { minorista: 0, mayorista: 0, distribuidor: 0 };
    let sinCobrarCount = 0, pagadosCount = 0, parcialCount = 0;

    vigentes.forEach(o => {
      const comision = comisionDePedido(o);
      const total = (Number(o.total) || 0) - comision;
      const paid = Math.min(paidOf(o) - comision, total);
      if (comision > 0) { comisionMP += comision; comisionMPCount++; }
      facturado += total;
      porCobrar += Math.max(total - paid, 0);
      tipos[tipoClienteDe(o)] += total;
      const saldo = total - paid;
      if (saldo <= 0 && paid > 0) pagadosCount++;
      else if (paid > 0) parcialCount++;
      else sinCobrarCount++;
    });

    // LO QUE INGRESÓ sale de los pagos por SU PROPIA FECHA, vengan del remito
    // que vengan: un remito de julio cobrado en septiembre es plata de
    // septiembre. Así el mes se cierra por lo que realmente entró en caja, sin
    // esperar a que los clientes terminen de pagar lo viejo.
    // Los cobros de remitos anulados no entran: esa plata se devolvió.
    const cobros = cobrosDePedidos(store.orders).filter(c => !c.anulado && enPeriodo(c.ts, bounds));
    const metodos = {}; // método -> monto cobrado en el período
    let ingresado = 0, creditoAplicado = 0, ingresadoDeAnteriores = 0;
    const cobrosAnteriores = [];
    cobros.forEach(c => {
      const met = c.metodo || "Otro";
      metodos[met] = (metodos[met] || 0) + c.monto;
      if (c.esCredito) { creditoAplicado += c.monto; return; }
      ingresado += c.monto;
      if (cobroAtrasado(c, bounds)) { ingresadoDeAnteriores += c.monto; cobrosAnteriores.push(c); }
    });
    cobrosAnteriores.sort((a, b) => b.ts - a.ts);

    // Los cambios entre medios del período (efectivo que se pasó a digital y
    // al revés) mueven plata de un medio a otro: el total que entró no cambia,
    // pero cada medio queda con lo que tiene de verdad. `metodos` es ese saldo
    // final; `metodosDetalle` guarda lo cobrado y lo movido para mostrarlo.
    const cambiosMedio = mediosConCambios(metodos, cambiosLista, bounds);
    const metodosCobrados = metodos;
    const metodosFinal = {};
    Object.entries(cambiosMedio.porMedio).forEach(([m, r]) => { metodosFinal[m] = r.queda; });

    const anuladoMonto = anulados.reduce((s, o) => s + (Number(o.total) || 0), 0);

    // La deuda que viene de ANTES del período: remitos viejos que todavía no se
    // terminaron de cobrar. No entra en ninguna cuenta del mes — es justamente
    // lo que hay que salir a cobrar aparte.
    let faltanteAnteriores = 0, remitosAnterioresConSaldo = 0;
    if (bounds) {
      (store.orders || []).forEach(o => {
        if (o.consumoInterno || o.status === "anulado" || o.paymentStatus === "anulado") return;
        if ((Number(o.ts) || 0) >= bounds.from) return;
        const saldo = saldoDe(o);
        if (saldo <= 0) return;
        faltanteAnteriores += saldo;
        remitosAnterioresConSaldo++;
      });
    }

    // Lo cobrado de los remitos del período. Se despeja del faltante para que
    // las tarjetas cierren siempre: facturado = pagado + faltante.
    const pagadoDelPeriodo = Math.max(facturado - porCobrar, 0);
    const pctCobrado = facturado > 0 ? Math.round((pagadoDelPeriodo / facturado) * 100) : 0;

    // El listado del período: un renglón por remito, sin abrir qué se pidió en
    // cada uno. Para eso está la ficha del pedido; acá se mira plata y estado.
    const remitos = inPeriod
      .slice()
      .sort((a, b) => (Number(a.ts) || 0) - (Number(b.ts) || 0))
      .map(o => {
        const anulado = o.status === "anulado";
        const comision = comisionDePedido(o);
        const precio = Number(o.total) || 0;
        const total = precio - comision;
        const paid = paidOf(o) - comision;
        return {
          id: o.id,
          numero: o.remito?.numero || o.id,
          ts: Number(o.ts) || 0,
          cliente: o.name || "",
          estado: estadoLabel(o.status),
          anulado,
          pagado: Math.min(paid, total),
          saldo: Math.max(total - paid, 0),
          sobrepago: Math.max(paid - total, 0),
          // Un remito anulado no debe nada: su estado de pago es "anulado",
          // aunque en su momento hubiera quedado marcado como pendiente.
          pago: anulado ? "anulado" : pagoEstadoDe(o),
          // `precio` es el del pedido; `total` es lo facturado (neto de comisión).
          precio, comision, total,
        };
      });

    return {
      facturado, porCobrar, pagadoDelPeriodo, pctCobrado, comisionMP, comisionMPCount,
      faltanteAnteriores, remitosAnterioresConSaldo,
      ingresado, ingresadoDeAnteriores, ingresadoDelMes: ingresado - ingresadoDeAnteriores,
      creditoAplicado, cobrosAnteriores, cobrosCount: cobros.length,
      anuladoMonto, anuladosCount: anulados.length, vigentesCount: vigentes.length,
      metodos: metodosFinal, metodosCobrados, metodosDetalle: cambiosMedio.porMedio,
      cambiosCount: cambiosMedio.cantidad, cambiosMovido: cambiosMedio.movido,
      tipos, sinCobrarCount, pagadosCount, parcialCount, remitos,
    };
  }, [store.orders, bounds, cambiosLista]);
  // Los dos listados del resumen van de a 50 (estaban, por error, en
  // FacturacionCobros y el resumen no abría: "pagAnteriores is not defined").
  const pagAnteriores = usePaginado(data.cobrosAnteriores, JSON.stringify(bounds));
  const pagRemitos = usePaginado(data.remitos, JSON.stringify(bounds));

  const card = (label, value, color, sub) => (
    <div className="stat-card">
      <div className="stat-label">{label}</div>
      <div className="stat-val mono" style={{ fontSize: 26, fontFamily: "var(--mono)", color: color || "var(--ink)" }}>{value}</div>
      {sub && <div className="stat-meta">{sub}</div>}
    </div>
  );

  const metodoRows = Object.entries(data.metodos).sort((a, b) => b[1] - a[1]);

  const descargar = async () => {
    if (bajando) return;
    setBajando(true);
    try { await downloadFacturacionPDF({ periodo: periodoLabel(), data, sufijo: sufijoPeriodo, etiquetaAnteriores }); }
    finally { setBajando(false); }
  };

  return (
    <div>
      <div className="admin-head">
        <div>
          <h1>Facturación</h1>
          <div className="sub">Lo que se facturó por remito y lo que ingresó en caja, por período.</div>
        </div>
        <BotonDescarga
          texto="Descargar resumen"
          titulo="Descargar el resumen del período"
          bajando={bajando}
          disabled={!data.remitos.length && !data.cobrosAnteriores.length}
          onPDF={descargar}
          onExcel={() => facturacionExcel({ periodo: periodoLabel(), data, sufijo: sufijoPeriodo, etiquetaAnteriores })}
        />
      </div>

      {/* Filtro de período */}
      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-head" style={{ gap: 10 }}>
          <BarraFiltros
            activos={periodoActivo ? [periodoLabel()] : []}
            onLimpiar={limpiarPeriodo}
          >
            <FiltroPeriodo periodo={periodo} onChange={setPeriodo} meses={meses} defecto="mes-actual" />
          </BarraFiltros>
          <span className="mono" style={{ fontSize: 12, color: "var(--ink-3)" }}>{periodoLabel()}</span>
        </div>
      </div>

      {/* Las tres primeras tarjetas cierran entre sí —lo facturado se parte en
          lo que ya se cobró de esos mismos remitos y lo que falta— y la cuarta
          es la deuda que quedó colgada de antes. La plata que entró en total
          (incluida la cobranza vieja) se lee en el cartel de abajo. */}
      <div className="stat-grid">
        {card(`Facturación ${sufijoPeriodo}`, fmtPrice(data.facturado), "var(--ink)", `${data.vigentesCount} pedido${data.vigentesCount !== 1 ? "s" : ""}${data.anuladosCount ? ` · ${data.anuladosCount} anulado${data.anuladosCount !== 1 ? "s" : ""} por ${fmtPrice(data.anuladoMonto)}` : ""}${data.comisionMP > 0 ? ` · ya descontados ${fmtPrice(data.comisionMP)} de comisión de Mercado Pago` : ""}`)}
        {card(`Pagado ${sufijoPeriodo}`, fmtPrice(data.pagadoDelPeriodo), "#2a9d5c",
          `${data.pagadosCount} pagado${data.pagadosCount !== 1 ? "s" : ""} · ${data.parcialCount} parcial${data.parcialCount !== 1 ? "es" : ""} · ${data.pctCobrado}% de lo facturado`)}
        {card(`Faltante ${sufijoPeriodo}`, fmtPrice(data.porCobrar), data.porCobrar > 0 ? "#c0392b" : "#2a9d5c", `${data.sinCobrarCount} sin cobrar · ${data.parcialCount} parcial${data.parcialCount !== 1 ? "es" : ""}`)}
        {bounds
          ? card(etiquetaAnteriores, fmtPrice(data.faltanteAnteriores), data.faltanteAnteriores > 0 ? "#c0392b" : "#2a9d5c",
              `${data.remitosAnterioresConSaldo} remito${data.remitosAnterioresConSaldo !== 1 ? "s" : ""} con saldo de antes`)
          : card(etiquetaAnteriores, "—", "var(--ink-3)", "El período es todo el histórico: no hay remitos de antes")}
      </div>

      {/* La cuenta del cierre, en una línea: lo que se facturó no es lo que
          entró, y la diferencia se explica sola. */}
      <div className="panel" style={{ marginTop: 16 }}>
        <div className="panel-body" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, fontSize: 13, color: "var(--ink-2)", lineHeight: 1.6 }}>
          <span>
            Entraron <strong className="mono" style={{ color: "#2a9d5c" }}>{fmtPrice(data.ingresado)}</strong> en el período ({periodoLabel()}):
            {" "}<strong className="mono">{fmtPrice(data.ingresadoDelMes)}</strong> de remitos del propio período
            {" "}y <strong className="mono" style={{ color: "#1c6cae" }}>{fmtPrice(data.ingresadoDeAnteriores)}</strong> de cobranza atrasada (remitos anteriores al período).
            {data.creditoAplicado > 0 && <> Aparte se aplicaron <strong className="mono">{fmtPrice(data.creditoAplicado)}</strong> en notas de crédito, que descuentan saldo pero no son plata.</>}
            {data.anuladosCount > 0 && <> Se anul{data.anuladosCount !== 1 ? "aron" : "ó"} <strong>{data.anuladosCount}</strong> pedido{data.anuladosCount !== 1 ? "s" : ""} por <strong className="mono">{fmtPrice(data.anuladoMonto)}</strong>, que no cuenta{data.anuladosCount !== 1 ? "n" : ""} en ningún total.</>}
          </span>
          {onVerCobros && (
            <button className="btn-ghost" style={{ fontSize: 12 }} onClick={onVerCobros}>Ver los cobros uno por uno →</button>
          )}
        </div>
      </div>

      <div className="fact-cols">
        {/* Ingresos por método: por fecha de cobro, así el corte coincide con
            la plata que entró y no con el mes del remito. La nota de crédito
            aparece igual, pero marcada: descuenta saldo, no entra plata. */}
        <div className="panel">
          <div className="panel-head">
            <h3>Ingresos por método de pago</h3>
            <span style={{ fontSize: 11, color: "var(--ink-3)" }}>Por fecha de cobro{data.cambiosCount > 0 ? " · con cambios entre medios" : ""}</span>
          </div>
          <div className="panel-body">
            {metodoRows.length === 0 ? (
              <div style={{ padding: 24, textAlign: "center", color: "var(--ink-3)", fontSize: 13 }}>Sin cobros registrados en el período.</div>
            ) : (
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Método</th>
                    {data.cambiosCount > 0 && <th style={{ textAlign: "right" }}>Cobrado</th>}
                    {data.cambiosCount > 0 && <th style={{ textAlign: "right" }}>Cambios</th>}
                    <th style={{ textAlign: "right" }}>{data.cambiosCount > 0 ? "Queda" : "Monto"}</th>
                  </tr>
                </thead>
                <tbody>
                  {metodoRows.map(([met, monto]) => {
                    const esCredito = met === "Nota de crédito";
                    const det = data.metodosDetalle[met] || { cobrado: monto, entra: 0, sale: 0 };
                    const neto = det.entra - det.sale;
                    return (
                      <tr key={met}>
                        <td style={{ color: esCredito ? "var(--ink-3)" : "var(--ink)" }}>
                          {met}
                          {esCredito && <span style={{ marginLeft: 6, fontSize: 10, textTransform: "uppercase", fontWeight: 700 }}>no es plata</span>}
                        </td>
                        {data.cambiosCount > 0 && (
                          <td className="mono" style={{ textAlign: "right", color: "var(--ink-3)" }}>{fmtPrice(det.cobrado)}</td>
                        )}
                        {data.cambiosCount > 0 && (
                          <td className="mono" style={{ textAlign: "right", color: neto > 0 ? "#2a9d5c" : neto < 0 ? "#c0392b" : "var(--ink-3)" }}>
                            {neto > 0 ? `+${fmtPrice(neto)}` : neto < 0 ? `−${fmtPrice(-neto)}` : "—"}
                          </td>
                        )}
                        <td className="mono" style={{ textAlign: "right", color: esCredito ? "var(--ink-3)" : monto < 0 ? "#c0392b" : "var(--ink)", fontWeight: data.cambiosCount > 0 ? 700 : 400 }}>{fmtPrice(monto)}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={data.cambiosCount > 0 ? 3 : 1} style={{ fontWeight: 700 }}>Total que entró</td>
                    <td className="mono" style={{ textAlign: "right", fontWeight: 800, color: "#2a9d5c" }}>{fmtPrice(data.ingresado)}</td>
                  </tr>
                </tfoot>
              </table>
            )}
            {onVerCambios && (
              <div style={{ marginTop: 10, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", fontSize: 12, color: "var(--ink-3)" }}>
                <span>
                  {data.cambiosCount > 0
                    ? `${data.cambiosCount} cambio${data.cambiosCount !== 1 ? "s" : ""} entre medios en el período por ${fmtPrice(data.cambiosMovido)}.`
                    : "¿Se pasó efectivo a digital o al revés? Cargalo como cambio entre medios."}
                </span>
                <button className="btn-ghost" style={{ fontSize: 12 }} onClick={onVerCambios}>Cambios entre medios →</button>
              </div>
            )}
          </div>
        </div>

        {/* Facturado por tipo de cliente */}
        <div className="panel">
          <div className="panel-head"><h3>Facturado por tipo de cliente</h3></div>
          <div className="panel-body">
            <table className="tbl">
              <thead><tr><th>Tipo</th><th style={{ textAlign: "right" }}>Facturado</th></tr></thead>
              <tbody>
                {["minorista", "mayorista", "distribuidor"].map(t => (
                  <tr key={t}><td>{TIPO_CLIENTE_LABEL[t]}</td><td className="mono" style={{ textAlign: "right" }}>{fmtPrice(data.tipos[t])}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* De dónde salió la plata vieja que entró este mes: el detalle que hace
          falta para cerrar el mes sin ir a buscar remito por remito. */}
      {data.cobrosAnteriores.length > 0 && (
        <div className="panel" style={{ marginTop: 24 }}>
          <div className="panel-head">
            <h3>Cobranza atrasada que entró en el período</h3>
            <span className="mono" style={{ fontSize: 12, color: "var(--ink-3)" }}>{fmtPrice(data.ingresadoDeAnteriores)}</span>
          </div>
          <div className="panel-body">
            <div className="tbl-wrap">
              <table className="tbl">
                <thead>
                  <tr><th>Fecha del cobro</th><th>Cliente</th><th>Remito</th><th>Fecha del remito</th><th>Método</th><th style={{ textAlign: "right" }}>Monto</th></tr>
                </thead>
                <tbody>
                  {pagAnteriores.visibles.map((c) => (
                    <tr key={c.key}>
                      <td className="mono" style={{ fontSize: 12, whiteSpace: "nowrap" }}>{new Date(c.ts).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" })}</td>
                      <td style={{ fontSize: 12 }}>{c.cliente || "—"}</td>
                      <td className="mono" style={{ fontSize: 11 }}>{c.remito}</td>
                      <td style={{ fontSize: 12, whiteSpace: "nowrap" }}>
                        {new Date(c.tsPedido).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" })}
                        <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 700, textTransform: "uppercase", color: "#1c6cae" }}>{mesLabel(mesDeTs(c.tsPedido))}</span>
                      </td>
                      <td style={{ fontSize: 12, color: "var(--ink-2)" }}>{c.metodo}</td>
                      <td className="mono" style={{ textAlign: "right", color: "#2a9d5c", fontWeight: 700 }}>{fmtPrice(c.monto)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Paginador pag={pagAnteriores}/>
            </div>
          </div>
        </div>
      )}

      {/* Los remitos del período: qué se facturó, cuánto entró de cada uno y
          cuánto falta. Tocar una fila abre el remito, que es lo que uno quiere
          hacer apenas ve un saldo que no cierra. */}
      <div className="panel" style={{ marginTop: 24 }}>
        <div className="panel-head">
          <h3>Remitos del período</h3>
          <span className="mono" style={{ fontSize: 12, color: "var(--ink-3)" }}>{data.remitos.length} remito{data.remitos.length !== 1 ? "s" : ""}</span>
        </div>
        <div className="panel-body">
          {data.remitos.length === 0 ? (
            <div style={{ padding: 24, textAlign: "center", color: "var(--ink-3)", fontSize: 13 }}>Sin remitos en el período.</div>
          ) : (
            <div className="tbl-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Remito</th><th>Cliente</th><th>Fecha</th><th>Estado del remito</th><th>Estado del pago</th>
                    <th style={{ textAlign: "right" }}>Monto</th>
                    <th style={{ textAlign: "right" }}>Pagado</th>
                    <th style={{ textAlign: "right" }}>Falta</th>
                  </tr>
                </thead>
                <tbody>
                  {pagRemitos.visibles.map(r => (
                    <tr
                      key={r.id}
                      onClick={puedeVerRemito ? () => setRemitoId(r.id) : undefined}
                      style={puedeVerRemito ? { cursor: "pointer" } : undefined}
                      title={puedeVerRemito ? "Ver el remito" : undefined}
                    >
                      <td className="mono" style={{ fontSize: 11 }}>{r.numero}</td>
                      <td style={{ fontSize: 12 }}>{r.cliente || "—"}</td>
                      <td style={{ fontSize: 12 }}>{new Date(r.ts).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" })}</td>
                      <td><span style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: r.anulado ? "#c0392b" : "var(--ink-2)" }}>{r.estado}</span></td>
                      <td><span style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: PAGO_ESTADO_COLOR[r.pago] || "var(--ink-3)" }}>{pagoEstadoLabel(r.pago)}</span></td>
                      <td className="mono" style={{ textAlign: "right", color: r.anulado ? "var(--ink-3)" : "var(--ink)" }}>
                        <span style={{ textDecoration: r.anulado ? "line-through" : "none" }}>{fmtPrice(r.precio)}</span>
                        {!r.anulado && r.comision > 0 && (
                          <div style={{ fontSize: 10, color: "var(--ink-3)" }} title="Precio del pedido menos lo que se quedó Mercado Pago">
                            −{fmtPrice(r.comision)} MP · factura {fmtPrice(r.total)}
                          </div>
                        )}
                      </td>
                      <td className="mono" style={{ textAlign: "right", color: r.anulado ? "var(--ink-3)" : "#2a9d5c" }}>
                        {r.anulado ? "—" : fmtPrice(r.pagado)}
                        {!r.anulado && r.sobrepago > 0 && (
                          <div style={{ fontSize: 10, color: "#1c6cae" }}>+{fmtPrice(r.sobrepago)} de más</div>
                        )}
                      </td>
                      <td className="mono" style={{ textAlign: "right", color: r.anulado ? "var(--ink-3)" : r.saldo > 0 ? "#c0392b" : "var(--ink-3)" }}>
                        {r.anulado ? "—" : r.saldo > 0 ? fmtPrice(r.saldo) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={5} style={{ textAlign: "right", fontWeight: 700 }}>Totales del período (sin anulados)</td>
                    <td className="mono" style={{ textAlign: "right", fontWeight: 800 }}>
                      {fmtPrice(data.facturado)}
                      {data.comisionMP > 0 && <div style={{ fontSize: 10, fontWeight: 400, color: "var(--ink-3)" }}>neto de {fmtPrice(data.comisionMP)} de comisión MP</div>}
                    </td>
                    <td className="mono" style={{ textAlign: "right", fontWeight: 800, color: "#2a9d5c" }}>{fmtPrice(data.pagadoDelPeriodo)}</td>
                    <td className="mono" style={{ textAlign: "right", fontWeight: 800, color: data.porCobrar > 0 ? "#c0392b" : "var(--ink-3)" }}>{fmtPrice(data.porCobrar)}</td>
                  </tr>
                </tfoot>
              </table>
              <Paginador pag={pagRemitos}/>
            </div>
          )}
        </div>
      </div>

      {remitoOrder && (
        <RemitoModal
          store={store}
          order={remitoOrder}
          readOnly={remitoOrder.status === "entregado" || remitoOrder.status === "anulado" || !puedeEditarRemito}
          onClose={() => setRemitoId(null)}
        />
      )}
    </div>
  );
}

// =====================================================================
// PRODUCTOS VENDIDOS — cuántas unidades salieron, de qué y cuándo.
// ---------------------------------------------------------------------
// Facturación mira PLATA (cobrado, pendiente, anulado). Esta sección mira
// UNIDADES: qué productos se están yendo y cuáles no se mueven.
//
// Cuenta únicamente lo que salió por la tienda / los remitos de este panel.
// Lo que se vende y se descuenta en la plataforma de stock se cuenta allá,
// en su propia sección de Ventas: son dos canales distintos y mezclarlos
// duplicaría unidades.
// =====================================================================
// El filtro de período de "Productos vendidos" acepta, además de los atajos y
// los meses, un día concreto elegido en el mini calendario: AAAA-MM-DD.
const esDiaSuelto = (periodo) => /^\d{4}-\d{2}-\d{2}$/.test(periodo);

// Y en Facturación, además, un tramo elegido en el calendario de período:
// "rango:AAAA-MM-DD:AAAA-MM-DD" (los dos días incluidos). Los meses redondos
// siguen teniendo su chip; esto es para las quincenas y los cortes a mano.
const esRango = (periodo) => /^rango:\d{4}-\d{2}-\d{2}:\d{4}-\d{2}-\d{2}$/.test(periodo);
const rangoValor = (desde, hasta) => `rango:${desde}:${hasta}`;
const rangoPartes = (periodo) => {
  if (!esRango(periodo)) return { desde: null, hasta: null };
  const [, desde, hasta] = periodo.split(":");
  return { desde, hasta };
};
const rangoBounds = (periodo) => {
  const { desde, hasta } = rangoPartes(periodo);
  const [y1, m1, d1] = desde.split("-").map(Number);
  const [y2, m2, d2] = hasta.split("-").map(Number);
  // El "hasta" entra entero: se corta recién al arrancar el día siguiente.
  return { from: new Date(y1, m1 - 1, d1).getTime(), to: new Date(y2, m2 - 1, d2 + 1).getTime() - 1 };
};
const rangoLabel = (periodo) => {
  const { desde, hasta } = rangoPartes(periodo);
  if (desde === hasta) return dayLabel(desde);
  return `Del ${dayLabel(desde)} al ${dayLabel(hasta)}`;
};

const MESES_DIA = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
const MESES_CORTOS = ["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
/** La semana argentina arranca el lunes, no el domingo */
const DIAS_SEMANA = ["Lu","Ma","Mi","Ju","Vi","Sá","Do"];

const ymdDe = (a, m, d) => `${a}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/** Hoy en AAAA-MM-DD, en hora local */
function hoyISO() {
  const d = new Date();
  return ymdDe(d.getFullYear(), d.getMonth(), d.getDate());
}

/** "25 de agosto de 2026" a partir de AAAA-MM-DD */
function dayLabel(ymd) {
  const [y, m, d] = ymd.split("-").map(Number);
  return `${d} de ${MESES_DIA[m - 1].toLowerCase()} de ${y}`;
}

/** "25 ago 2026" — la versión corta que entra en un chip */
function dayLabelShort(ymd) {
  const [y, m, d] = ymd.split("-").map(Number);
  return `${d} ${MESES_CORTOS[m - 1]} ${y}`;
}

// =====================================================================
// PERÍODO — UN SOLO FILTRO DE TIEMPO PARA TODO EL PANEL
// =====================================================================
// Cada sección se había armado su propia versión: Resumen y Productos vendidos
// con atajos y un día suelto, Facturación además con un tramo exacto, Pedidos
// con "última semana / último mes", Control de pagos solo con meses. El mismo
// recorte daba opciones distintas —y en Resumen el día suelto ni siquiera
// llegaba a aplicarse— según dónde se mirara. Acá vive el único filtro: los
// valores que acepta, los límites que produce, cómo se lee y el bloque de
// chips que se mete adentro de cualquier BarraFiltros.
//
// Valores posibles:
//   "todo" | "mes-actual" | "mes-anterior" | "ult-7" | "ult-30" | "anio"
//   "AAAA-MM"                      → un mes entero
//   "AAAA-MM-DD"                   → un día suelto
//   "rango:AAAA-MM-DD:AAAA-MM-DD"  → un tramo, los dos días incluidos

const PERIODO_DEFECTO = "mes-actual";

/** [valor, texto del chip, texto largo]. El orden es el que se ve en pantalla. */
const ATAJOS_PERIODO = [
  ["mes-actual",   "Este mes",        "Mes en curso"],
  ["mes-anterior", "Mes anterior",    "Mes anterior"],
  ["ult-7",        "Últimos 7 días",  "Últimos 7 días"],
  ["ult-30",       "Últimos 30 días", "Últimos 30 días"],
  ["anio",         "Este año",        "Año en curso"],
  ["todo",         "Todo",            "Histórico total"],
];

/** "Septiembre 2026" a partir de AAAA-MM */
function mesLabel(ym) {
  const [y, m] = String(ym).split("-");
  return `${MESES_DIA[parseInt(m, 10) - 1]} ${y}`;
}

/** Los meses que tienen pedidos, del más reciente al más viejo. */
function mesesDePedidos(orders) {
  const set = new Set();
  (orders || []).forEach((o) => {
    const d = new Date(Number(o.ts) || 0);
    if (isNaN(d.getTime())) return;
    set.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  });
  return Array.from(set).sort().reverse();
}

/** Límites del período en milisegundos. null = no recorta nada ("todo"). */
function boundsDePeriodo(periodo) {
  const now = new Date();
  const y = now.getFullYear(), m = now.getMonth();
  if (!periodo || periodo === "todo") return null;
  if (periodo === "mes-actual")   return { from: new Date(y, m, 1).getTime(),     to: new Date(y, m + 1, 1).getTime() - 1 };
  if (periodo === "mes-anterior") return { from: new Date(y, m - 1, 1).getTime(), to: new Date(y, m, 1).getTime() - 1 };
  if (periodo === "ult-7")        return { from: Date.now() - 7 * 24 * 3600 * 1000,  to: Date.now() };
  if (periodo === "ult-30")       return { from: Date.now() - 30 * 24 * 3600 * 1000, to: Date.now() };
  if (periodo === "anio")         return { from: new Date(y, 0, 1).getTime(),     to: new Date(y + 1, 0, 1).getTime() - 1 };
  if (esRango(periodo))           return rangoBounds(periodo);
  // El día va ANTES que el mes: si no, un "2026-09-08" se leía como mes y el
  // recorte terminaba sin aplicarse.
  if (esDiaSuelto(periodo)) {
    const [yy, mm, dd] = periodo.split("-").map(Number);
    return { from: new Date(yy, mm - 1, dd).getTime(), to: new Date(yy, mm - 1, dd + 1).getTime() - 1 };
  }
  if (/^\d{4}-\d{2}$/.test(periodo)) {
    const [yy, mm] = periodo.split("-").map(Number);
    return { from: new Date(yy, mm - 1, 1).getTime(), to: new Date(yy, mm, 1).getTime() - 1 };
  }
  return null;
}

/** Cómo se lee el período elegido: "Mes en curso", "8 de septiembre de 2026"… */
function labelDePeriodo(periodo) {
  const atajo = ATAJOS_PERIODO.find(([valor]) => valor === periodo);
  if (atajo) return atajo[2];
  if (esRango(periodo)) return rangoLabel(periodo);
  if (esDiaSuelto(periodo)) return dayLabel(periodo);
  if (/^\d{4}-\d{2}$/.test(periodo)) return mesLabel(periodo);
  return "";
}

/** ¿Cae esta fecha adentro del período? Sin límites, entra todo. */
const enPeriodo = (ts, bounds) => {
  if (!bounds) return true;
  const t = Number(ts) || 0;
  return t >= bounds.from && t <= bounds.to;
};

/**
 * Todo lo que una sección necesita del filtro: el valor, cómo cambiarlo, los
 * límites ya calculados, cómo se lee y si está en algo distinto del default
 * (que es lo que decide si el botón "Filtrar" se muestra encendido).
 */
function usePeriodo(inicial = PERIODO_DEFECTO) {
  const [periodo, setPeriodo] = useStateA(inicial);
  const bounds = useMemoA(() => boundsDePeriodo(periodo), [periodo]);
  return {
    periodo, setPeriodo, bounds,
    defecto: inicial,
    label: labelDePeriodo(periodo),
    activo: periodo !== inicial,
    limpiar: () => setPeriodo(inicial),
  };
}

/**
 * El filtro de período tal cual va adentro de cualquier BarraFiltros: los
 * mismos atajos, el mismo tramo exacto, el mismo día suelto y los mismos meses
 * en todas las secciones.
 */
function FiltroPeriodo({ periodo, onChange, meses, defecto = PERIODO_DEFECTO, ayudaMes = "Los últimos meses con pedidos." }) {
  const rango = rangoPartes(periodo);
  // Vaciar el calendario no deja la sección sin filtro: vuelve al default.
  const volverAlDefecto = (valor) => onChange(valor || defecto);

  return (
    <React.Fragment>
      <GrupoFiltro titulo="Período">
        {ATAJOS_PERIODO.map(([valor, chip]) => (
          <button key={valor} className={"chip" + (periodo === valor ? " is-active" : "")} onClick={() => onChange(valor)}>{chip}</button>
        ))}
      </GrupoFiltro>

      <GrupoFiltro titulo="Un período exacto" ayuda="Del día que arranca al día que termina, los dos incluidos.">
        <CalendarioRango
          desde={rango.desde}
          hasta={rango.hasta}
          onChange={(desde, hasta) => volverAlDefecto(desde && hasta ? rangoValor(desde, hasta) : null)}
        />
      </GrupoFiltro>

      <GrupoFiltro titulo="Un día concreto">
        <CalendarioDia
          value={esDiaSuelto(periodo) ? periodo : null}
          onChange={(dia) => volverAlDefecto(dia)}
        />
      </GrupoFiltro>

      {(meses || []).length > 0 && (
        <GrupoFiltro titulo="Mes" ayuda={ayudaMes}>
          {meses.slice(0, 12).map((ym) => (
            <button key={ym} className={"chip" + (periodo === ym ? " is-active" : "")} onClick={() => onChange(ym)}>{mesLabel(ym)}</button>
          ))}
        </GrupoFiltro>
      )}
    </React.Fragment>
  );
}

const IcoCal = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" style={{ flex: "none" }}>
    <rect x="3" y="4.5" width="18" height="17" rx="2.5"/><path d="M3 10h18M8 2.5v4M16 2.5v4"/>
  </svg>
);
const IcoChevron = ({ dir }) => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d={dir === "izq" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"}/>
  </svg>
);


const IcoFiltro = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" style={{ flex: "none" }}>
    <path d="M4 6h16M7 12h10M10 18h4"/>
  </svg>
);

/**
 * Barra de filtros de una sección: el buscador queda a la vista, que es lo que
 * más se usa, y el resto se guarda en un modal detrás del botón "Filtrar".
 * Antes cada sección apilaba tres o cuatro hileras de chips —estados, fechas,
 * tipo de cliente— antes de que empezara la tabla.
 *
 * Los filtros se aplican al tocarlos: el modal es dónde viven, no un
 * formulario que haya que confirmar.
 */
function BarraFiltros({ search, setSearch, placeholder, activos, onLimpiar, children }) {
  const [abierto, setAbierto] = useStateA(false);

  return (
    <div className="filtro-bar">
      {setSearch && (
        <div className="filtro-bar__search">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={placeholder || "Buscar…"}
          />
          {search && (
            <button type="button" className="filtro-bar__x" onClick={() => setSearch("")} title="Limpiar búsqueda">✕</button>
          )}
        </div>
      )}

      <button
        type="button"
        className={"chip chip--filtrar" + (activos.length ? " is-active" : "")}
        onClick={() => setAbierto(true)}
        title={activos.length ? activos.join(" · ") : "Sin filtros"}
      >
        <IcoFiltro />
        {/* Con un solo filtro puesto se lee cuál es sin tener que abrir nada */}
        {activos.length === 1 ? `Filtrar · ${activos[0]}` : "Filtrar"}
        {activos.length > 1 && <span className="chip__num">{activos.length}</span>}
      </button>

      {abierto && (
        <div className="modal-overlay" onClick={() => setAbierto(false)}>
          <div className="modal" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Filtros</h3>
              <button className="icon-btn" onClick={() => setAbierto(false)}><Icon.close width="18" height="18"/></button>
            </div>
            <div className="modal-body">
              <div className="filtros">{children}</div>
            </div>
            <div className="modal-foot">
              <button className="btn-ghost" onClick={onLimpiar} disabled={!activos.length}>Limpiar filtros</button>
              <button className="btn-primary" onClick={() => setAbierto(false)}>Listo</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function GrupoFiltro({ titulo, ayuda, children }) {
  return (
    <div className="filtro-grupo">
      <div className="filtro-grupo__tit">{titulo}</div>
      {ayuda && <div className="filtro-grupo__ayuda">{ayuda}</div>}
      <div className="chip-row">{children}</div>
    </div>
  );
}

/* Medidas del desplegable, fijas porque el contenido siempre es el mismo.
   El de período es un poco más alto: suma la línea del tramo elegido. */
const CAL_ANCHO = 264, CAL_ALTO = 345, CAL_ALTO_RANGO = 392, CAL_MARGEN = 10;

/**
 * Ubica el desplegable de un calendario debajo de su botón y lo cierra al tocar
 * afuera o con Escape. Lo comparten CalendarioDia y CalendarioRango: son el
 * mismo popover con distinto contenido adentro.
 *
 * Devuelve la posición en coordenadas de la PÁGINA, porque el desplegable se
 * monta en <body> (portal): los paneles del admin tienen `overflow: hidden` y
 * ahí adentro el calendario aparecía cortado.
 */
function useCalendarioPop(abierto, setAbierto, btn, pop, alto) {
  const [pos, setPos] = useStateA({ top: 0, left: 0 });

  /* Si abajo no entra lo pasa arriba, y si se pasa de un borde lo corre hacia adentro. */
  useEffectA(() => {
    if (!abierto) return;
    const ubicar = () => {
      const r = btn.current && btn.current.getBoundingClientRect();
      if (!r) return;
      const anchoVista = document.documentElement.clientWidth;
      const altoVista = document.documentElement.clientHeight;
      const abajoEntra = r.bottom + 8 + alto <= altoVista - CAL_MARGEN;
      const arribaEntra = r.top - 8 - alto >= CAL_MARGEN;
      const preferido = (abajoEntra || !arribaEntra) ? r.bottom + 8 : r.top - 8 - alto;
      // En una ventana muy baja no entra de ningún lado: ahí se pega al borde
      const top = Math.max(CAL_MARGEN, Math.min(preferido, altoVista - alto - CAL_MARGEN));
      const left = Math.max(CAL_MARGEN, Math.min(r.left, anchoVista - CAL_ANCHO - CAL_MARGEN));
      setPos({ top: top + window.scrollY, left: left + window.scrollX });
    };
    ubicar();
    // El scroll puede venir de la página o de un contenedor con scroll propio
    window.addEventListener("scroll", ubicar, true);
    window.addEventListener("resize", ubicar);
    return () => { window.removeEventListener("scroll", ubicar, true); window.removeEventListener("resize", ubicar); };
  }, [abierto, alto]);

  // Se cierra al tocar afuera o con Escape, como cualquier menú del panel
  useEffectA(() => {
    if (!abierto) return;
    const fuera = (e) => {
      if (btn.current && btn.current.contains(e.target)) return;
      if (pop.current && pop.current.contains(e.target)) return;
      setAbierto(false);
    };
    const escape = (e) => { if (e.key === "Escape") setAbierto(false); };
    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("mousedown", fuera); document.removeEventListener("keydown", escape); };
  }, [abierto]);

  return pos;
}

/** Huecos del arranque + días del mes. Sin días del mes vecino: ensucian. */
function celdasDelMes(a, m) {
  const arranque = (new Date(a, m, 1).getDay() + 6) % 7;
  const largo = new Date(a, m + 1, 0).getDate();
  return [...Array(arranque).fill(null), ...Array.from({ length: largo }, (_, i) => i + 1)];
}

/**
 * Mini calendario propio. No es un <input type="date"> porque el calendario
 * nativo del navegador se dibuja con los colores del sistema y no acepta CSS:
 * rompía la estética del panel apenas se abría.
 *
 * El desplegable se monta en <body> (portal) y no al lado del botón: los
 * paneles del admin tienen `overflow: hidden`, y ahí adentro el calendario
 * aparecía cortado.
 */
function CalendarioDia({ value, onChange }) {
  const [abierto, setAbierto] = useStateA(false);
  const btn = useRefA(null);
  const pop = useRefA(null);

  const hoy = new Date();
  const hoyYmd = hoyISO();
  const [cursor, setCursor] = useStateA({ a: hoy.getFullYear(), m: hoy.getMonth() });
  const pos = useCalendarioPop(abierto, setAbierto, btn, pop, CAL_ALTO);

  // Al abrir, el calendario se para en el día elegido (o en el mes en curso)
  useEffectA(() => {
    if (!abierto) return;
    if (value) { const [a, m] = value.split("-").map(Number); setCursor({ a, m: m - 1 }); }
    else setCursor({ a: hoy.getFullYear(), m: hoy.getMonth() });
  }, [abierto, value]);

  const celdas = useMemoA(() => celdasDelMes(cursor.a, cursor.m), [cursor]);

  const sinFuturo = cursor.a > hoy.getFullYear() || (cursor.a === hoy.getFullYear() && cursor.m >= hoy.getMonth());
  const mover = (paso) => { const d = new Date(cursor.a, cursor.m + paso, 1); setCursor({ a: d.getFullYear(), m: d.getMonth() }); };
  const elegir = (ymd) => { onChange(ymd); setAbierto(false); };

  return (
    <>
      <button ref={btn} type="button" className={"chip cal__btn" + (value ? " is-active" : "")} onClick={() => setAbierto(!abierto)} title="Elegir un día">
        <IcoCal />
        {value ? dayLabelShort(value) : "Un día"}
      </button>

      {abierto && ReactDOM.createPortal(
        <div
          className="cal__pop"
          ref={pop}
          style={{ top: pos.top, left: pos.left }}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="cal__head">
            <button type="button" className="cal__nav" onClick={() => mover(-1)} title="Mes anterior"><IcoChevron dir="izq"/></button>
            <div className="cal__mes">{MESES_DIA[cursor.m]} {cursor.a}</div>
            <button type="button" className="cal__nav" onClick={() => mover(1)} disabled={sinFuturo} title="Mes siguiente"><IcoChevron dir="der"/></button>
          </div>

          <div className="cal__grid">
            {DIAS_SEMANA.map((d) => <span key={d} className="cal__dow">{d}</span>)}
            {celdas.map((dia, i) => {
              if (dia === null) return <span key={"h" + i} />;
              const ymd = ymdDe(cursor.a, cursor.m, dia);
              return (
                <button
                  key={ymd}
                  type="button"
                  className={"cal__dia" + (ymd === value ? " sel" : "") + (ymd === hoyYmd && ymd !== value ? " hoy" : "")}
                  disabled={ymd > hoyYmd}
                  onClick={() => elegir(ymd)}
                >{dia}</button>
              );
            })}
          </div>

          <div className="cal__foot">
            <button type="button" className="cal__link" onClick={() => elegir(hoyYmd)}>Hoy</button>
            {value && <button type="button" className="cal__link cal__link--der" onClick={() => { onChange(null); setAbierto(false); }}>Quitar</button>}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

/**
 * Calendario de período: primero se toca el día en que arranca y después el día
 * en que termina. Es el mismo desplegable que CalendarioDia —misma navegación,
 * misma regla de no ofrecer días futuros— pero pinta el tramo entero, así se ve
 * de un vistazo qué se está por facturar.
 *
 * `desde`/`hasta` llegan como AAAA-MM-DD (o null) en vez de un objeto: son
 * strings, así el efecto que reposiciona el calendario al abrirlo no se
 * re-dispara solo cada vez que la sección de arriba vuelve a renderizar.
 */
function CalendarioRango({ desde, hasta, onChange }) {
  const [abierto, setAbierto] = useStateA(false);
  const btn = useRefA(null);
  const pop = useRefA(null);

  const hoy = new Date();
  const hoyYmd = hoyISO();
  const [cursor, setCursor] = useStateA({ a: hoy.getFullYear(), m: hoy.getMonth() });
  // Primer día ya tocado en esta pasada: mientras esté puesto, falta el "hasta".
  const [inicio, setInicio] = useStateA(null);
  const [sobre, setSobre] = useStateA(null);   // día bajo el mouse, para previsualizar el tramo
  const pos = useCalendarioPop(abierto, setAbierto, btn, pop, CAL_ALTO_RANGO);

  // Al abrir arranca de cero (se está eligiendo un período nuevo) y se para en
  // el mes del período vigente, o en el mes en curso si todavía no hay ninguno.
  useEffectA(() => {
    if (!abierto) return;
    setInicio(null);
    setSobre(null);
    if (desde) { const [a, m] = desde.split("-").map(Number); setCursor({ a, m: m - 1 }); }
    else setCursor({ a: hoy.getFullYear(), m: hoy.getMonth() });
  }, [abierto, desde, hasta]);

  const celdas = useMemoA(() => celdasDelMes(cursor.a, cursor.m), [cursor]);

  const sinFuturo = cursor.a > hoy.getFullYear() || (cursor.a === hoy.getFullYear() && cursor.m >= hoy.getMonth());
  const mover = (paso) => { const d = new Date(cursor.a, cursor.m + paso, 1); setCursor({ a: d.getFullYear(), m: d.getMonth() }); };

  // Extremos del tramo a pintar: el guardado, o el que se está armando ahora
  // (primer día tocado + día bajo el mouse, en el orden que sea).
  const tramo = inicio
    ? (sobre && sobre < inicio ? { a: sobre, b: inicio } : { a: inicio, b: sobre || inicio })
    : (desde && hasta ? { a: desde, b: hasta } : null);

  const tocar = (ymd) => {
    if (!inicio) { setInicio(ymd); setSobre(ymd); return; }
    // El segundo click cierra el período. Si se eligió al revés, se da vuelta.
    const a = ymd < inicio ? ymd : inicio;
    const b = ymd < inicio ? inicio : ymd;
    setInicio(null);
    setSobre(null);
    onChange(a, b);
    setAbierto(false);
  };

  const resumen = desde && hasta
    ? (desde === hasta ? dayLabelShort(desde) : `${dayLabelShort(desde)} → ${dayLabelShort(hasta)}`)
    : null;

  return (
    <>
      <button ref={btn} type="button" className={"chip cal__btn" + (resumen ? " is-active" : "")} onClick={() => setAbierto(!abierto)} title="Elegir un período">
        <IcoCal />
        {resumen || "Un período"}
      </button>

      {abierto && ReactDOM.createPortal(
        <div
          className="cal__pop"
          ref={pop}
          style={{ top: pos.top, left: pos.left }}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="cal__head">
            <button type="button" className="cal__nav" onClick={() => mover(-1)} title="Mes anterior"><IcoChevron dir="izq"/></button>
            <div className="cal__mes">{MESES_DIA[cursor.m]} {cursor.a}</div>
            <button type="button" className="cal__nav" onClick={() => mover(1)} disabled={sinFuturo} title="Mes siguiente"><IcoChevron dir="der"/></button>
          </div>

          <div className="cal__grid" onMouseLeave={() => { if (inicio) setSobre(inicio); }}>
            {DIAS_SEMANA.map((d) => <span key={d} className="cal__dow">{d}</span>)}
            {celdas.map((dia, i) => {
              if (dia === null) return <span key={"h" + i} />;
              const ymd = ymdDe(cursor.a, cursor.m, dia);
              const extremo = !!tramo && (ymd === tramo.a || ymd === tramo.b);
              const adentro = !!tramo && ymd > tramo.a && ymd < tramo.b;
              return (
                <button
                  key={ymd}
                  type="button"
                  className={"cal__dia"
                    + (extremo ? " sel" : "")
                    + (adentro ? " enrango" : "")
                    + (ymd === hoyYmd && !extremo && !adentro ? " hoy" : "")}
                  disabled={ymd > hoyYmd}
                  onMouseEnter={() => { if (inicio) setSobre(ymd); }}
                  onClick={() => tocar(ymd)}
                >{dia}</button>
              );
            })}
          </div>

          <div className="cal__ayuda">
            {inicio
              ? `Desde el ${dayLabelShort(inicio)} · elegí el último día`
              : (resumen || "Elegí el primer día del período")}
          </div>

          <div className="cal__foot">
            <button type="button" className="cal__link" onClick={() => { setInicio(null); setSobre(null); onChange(mesActualDesde(), hoyISO()); setAbierto(false); }}>Este mes</button>
            {resumen && <button type="button" className="cal__link cal__link--der" onClick={() => { setInicio(null); setSobre(null); onChange(null, null); setAbierto(false); }}>Quitar</button>}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

/** Primer día del mes en curso, en AAAA-MM-DD */
function mesActualDesde() {
  const d = new Date();
  return ymdDe(d.getFullYear(), d.getMonth(), 1);
}

function AdminVentas({ store }) {
  const { periodo, setPeriodo, bounds, activo: periodoActivo, limpiar: limpiarPeriodo } = usePeriodo("mes-actual");
  const [agrupar, setAgrupar] = useStateA("presentacion"); // "producto" | "presentacion"
  const [busqueda, setBusqueda] = useStateA("");

  const meses = useMemoA(() => mesesDePedidos(store.orders), [store.orders]);

  const periodoLabel = () => labelDePeriodo(periodo);

  const data = useMemoA(() => {
    const pedidos = (store.orders || []).filter((o) => {
      if (o.status === "anulado") return false;
      // Los pedidos de consumo interno no son ventas: las unidades que salieron
      // se ven en la plataforma de stock, no acá.
      if (o.consumoInterno) return false;
      return enPeriodo(o.ts, bounds);
    });

    const acc = new Map();       // producto (o producto+presentación) → totales
    const porMes = new Map();    // AAAA-MM → unidades
    const porTipo = { minorista: 0, mayorista: 0, distribuidor: 0 };
    let unidades = 0, monto = 0, lineas = 0;

    pedidos.forEach((o) => {
      const tipo = tipoClienteDe(o);
      const d = new Date(o.ts);
      const ym = isNaN(d.getTime()) ? "—" : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      (o.items || []).forEach((it) => {
        const qty = Number(it.qty) || 0;
        if (!qty) return;
        const importe = (Number(it.price) || 0) * qty;
        const nombre = it.productName || "Sin nombre";
        const pres = it.presLabel || "";
        const key = agrupar === "producto" ? nombre : `${nombre}|||${pres}`;
        const prev = acc.get(key) || { nombre, pres: agrupar === "producto" ? "" : pres, unidades: 0, devueltas: 0, monto: 0, pedidos: new Set(), ultima: 0 };
        prev.unidades += qty;
        prev.monto += importe;
        prev.pedidos.add(o.id);
        if ((Number(o.ts) || 0) > prev.ultima) prev.ultima = Number(o.ts) || 0;
        acc.set(key, prev);

        unidades += qty;
        monto += importe;
        lineas += 1;
        porMes.set(ym, (porMes.get(ym) || 0) + qty);
        porTipo[tipo] += qty;
      });

      // Las notas de crédito son devoluciones: se descuentan de lo vendido.
      (o.creditNotes || []).forEach((n) => {
        (n.lineas || []).forEach((l) => {
          const qty = Number(l.qty) || 0;
          if (!qty || !l.productName) return;
          const key = agrupar === "producto" ? l.productName : `${l.productName}|||${l.presLabel || ""}`;
          const prev = acc.get(key);
          if (prev) prev.devueltas += qty;
        });
      });
    });

    const ranking = Array.from(acc.values())
      .map((r) => ({ ...r, pedidos: r.pedidos.size, netas: r.unidades - r.devueltas }))
      .sort((a, b) => b.unidades - a.unidades);

    const devueltas = ranking.reduce((s, r) => s + r.devueltas, 0);

    // Productos del catálogo que NO se vendieron en el período.
    const vendidos = new Set(ranking.map((r) => r.nombre));
    const sinMovimiento = (store.products || [])
      .filter((p) => p.active !== false && !vendidos.has(p.name))
      .map((p) => p.name);

    return {
      ranking, unidades, devueltas, monto, lineas,
      pedidosCount: pedidos.length,
      porMes: Array.from(porMes.entries()).sort((a, b) => a[0].localeCompare(b[0])),
      porTipo, sinMovimiento,
    };
  }, [store.orders, store.products, bounds, agrupar]);

  const maxUnidades = data.ranking[0]?.unidades || 0;

  // El buscador filtra SOLO la tabla: las tarjetas de arriba siguen mostrando el
  // total del período. El puesto (#) se calcula antes de filtrar, así el número
  // sigue diciendo qué lugar ocupa el producto en el ranking real.
  const rankingVisible = useMemoA(() => {
    const conPuesto = data.ranking.map((r, i) => ({ ...r, puesto: i + 1 }));
    const partes = searchNormalize(busqueda.trim()).split(/\s+/).filter(Boolean);
    if (!partes.length) return conPuesto;
    return conPuesto.filter((r) => {
      const texto = searchNormalize(`${r.nombre} ${r.pres || ""}`);
      return partes.every((p) => texto.includes(p));
    });
  }, [data.ranking, busqueda]);
  const pagRanking = usePaginado(rankingVisible, JSON.stringify([bounds, agrupar, busqueda]));

  const exportar = () => {
    const filas = data.ranking.map((r, i) => `
      <tr>
        <td>${i + 1}</td><td>${r.nombre}</td><td>${r.pres || ""}</td>
        <td>${r.unidades}</td><td>${r.devueltas || 0}</td><td>${r.netas}</td>
        <td>${r.pedidos}</td><td>${Math.round(r.monto)}</td>
        <td>${r.ultima ? new Date(r.ultima).toLocaleDateString("es-AR") : ""}</td>
      </tr>`).join("");
    const html = `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="UTF-8"/>
<style>table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:5px 8px;font-family:Arial;font-size:12px}th{background:#efe8d8;font-weight:700}</style>
</head><body>
<h3>Somos Setas — Productos vendidos (tienda) · ${periodoLabel()}</h3>
<table><thead><tr><th>#</th><th>Producto</th><th>Presentación</th><th>Unidades</th><th>Devueltas</th><th>Netas</th><th>Pedidos</th><th>Monto</th><th>Última venta</th></tr></thead>
<tbody>${filas}</tbody></table></body></html>`;
    const blob = new Blob(["﻿" + html], { type: "application/vnd.ms-excel" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `somos-setas-productos-vendidos-${periodo}.xls`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const card = (label, value, color, sub) => (
    <div className="stat-card">
      <div className="stat-label">{label}</div>
      <div className="stat-val mono" style={{ fontSize: 26, fontFamily: "var(--mono)", color: color || "var(--ink)" }}>{value}</div>
      {sub && <div className="stat-meta">{sub}</div>}
    </div>
  );

  return (
    <div>
      <div className="admin-head">
        <div>
          <h1>Productos vendidos</h1>
          <div className="sub">Cuántas unidades salieron por la tienda y los remitos, y de qué productos.</div>
        </div>
        <button className="btn-ghost" onClick={exportar} disabled={!data.ranking.length}>↓ Descargar Excel</button>
      </div>

      {/* Filtros */}
      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-head" style={{ gap: 10 }}>
          <BarraFiltros
            search={busqueda}
            setSearch={setBusqueda}
            placeholder="Buscar producto…"
            activos={[
              ...(periodoActivo ? [periodoLabel()] : []),
              ...(agrupar === "producto" ? ["Solo producto"] : []),
            ]}
            onLimpiar={() => { limpiarPeriodo(); setAgrupar("presentacion"); }}
          >
            <FiltroPeriodo periodo={periodo} onChange={setPeriodo} meses={meses} defecto="mes-actual" />

            <GrupoFiltro titulo="Agrupar por">
              <button className={"chip" + (agrupar === "presentacion" ? " is-active" : "")} onClick={() => setAgrupar("presentacion")}>Producto y presentación</button>
              <button className={"chip" + (agrupar === "producto" ? " is-active" : "")} onClick={() => setAgrupar("producto")}>Solo producto</button>
            </GrupoFiltro>
          </BarraFiltros>
        </div>
      </div>

      {/* Tarjetas */}
      <div className="stat-grid">
        {card("Unidades vendidas", data.unidades.toLocaleString("es-AR"), "var(--ink)", `${data.pedidosCount} pedidos · ${periodoLabel()}`)}
        {card("Productos distintos", String(data.ranking.length), "var(--ink)", `${data.lineas} líneas de pedido`)}
        {card("Devoluciones", data.devueltas.toLocaleString("es-AR"), data.devueltas > 0 ? "#c0392b" : "#2a9d5c", "unidades con nota de crédito")}
        {card("Promedio por pedido", data.pedidosCount ? (Math.round((data.unidades / data.pedidosCount) * 10) / 10).toLocaleString("es-AR") : "—", "var(--ink)", "unidades por pedido")}
      </div>

      {/* Ranking */}
      <div className="panel" style={{ marginTop: 24 }}>
        <div className="panel-head" style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <h3 style={{ margin: 0 }}>Ranking de productos · {periodoLabel()}</h3>
          {busqueda.trim() && (
            <span style={{ fontSize: 12, color: "var(--ink-3)", marginLeft: "auto" }}>
              {rankingVisible.length} de {data.ranking.length}
            </span>
          )}
        </div>
        <div className="panel-body" style={{ overflowX: "auto" }}>
          {data.ranking.length === 0 ? (
            <div style={{ padding: 24, textAlign: "center", color: "var(--ink-3)", fontSize: 13 }}>
              No hay ventas registradas en el período.
            </div>
          ) : rankingVisible.length === 0 ? (
            <div style={{ padding: 24, textAlign: "center", color: "var(--ink-3)", fontSize: 13 }}>
              Ningún producto coincide con “{busqueda.trim()}”.
            </div>
          ) : (
            <table className="tbl">
              <thead>
                <tr>
                  <th style={{ width: 34 }}>#</th>
                  <th>Producto</th>
                  <th style={{ textAlign: "right" }}>Unidades</th>
                  <th style={{ width: "18%" }}>Participación</th>
                  <th style={{ textAlign: "right" }}>Devueltas</th>
                  <th style={{ textAlign: "right" }}>Netas</th>
                  <th style={{ textAlign: "right" }}>Pedidos</th>
                  <th style={{ textAlign: "right" }}>Monto</th>
                  <th>Última venta</th>
                </tr>
              </thead>
              <tbody>
                {pagRanking.visibles.map((r) => (
                  <tr key={r.nombre + r.pres}>
                    <td style={{ color: "var(--ink-3)" }}>{r.puesto}</td>
                    <td>
                      <strong>{r.nombre}</strong>
                      {r.pres && <div style={{ fontSize: 11, color: "var(--ink-3)" }}>{r.pres}</div>}
                    </td>
                    <td className="mono" style={{ textAlign: "right", fontWeight: 700 }}>{r.unidades.toLocaleString("es-AR")}</td>
                    <td>
                      <div style={{ height: 7, borderRadius: 4, background: "var(--bg-2)", overflow: "hidden", minWidth: 70 }}>
                        <div style={{ height: "100%", borderRadius: 4, background: "#ef7911", width: `${maxUnidades ? (r.unidades / maxUnidades) * 100 : 0}%` }}/>
                      </div>
                      <span style={{ fontSize: 10.5, color: "var(--ink-3)" }}>
                        {data.unidades ? Math.round((r.unidades / data.unidades) * 1000) / 10 : 0}%
                      </span>
                    </td>
                    <td className="mono" style={{ textAlign: "right", color: r.devueltas ? "#c0392b" : "var(--ink-3)" }}>{r.devueltas || "—"}</td>
                    <td className="mono" style={{ textAlign: "right" }}>{r.netas.toLocaleString("es-AR")}</td>
                    <td className="mono" style={{ textAlign: "right", color: "var(--ink-3)" }}>{r.pedidos}</td>
                    <td className="mono" style={{ textAlign: "right" }}>{fmtPrice(r.monto)}</td>
                    <td style={{ fontSize: 11, color: "var(--ink-3)" }}>
                      {r.ultima ? new Date(r.ultima).toLocaleDateString("es-AR", { day: "2-digit", month: "short", year: "2-digit" }) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <Paginador pag={pagRanking}/>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24, marginTop: 24 }}>
        {/* Evolución mensual */}
        <div className="panel">
          <div className="panel-head"><h3>Unidades por mes</h3></div>
          <div className="panel-body">
            {data.porMes.length === 0 ? (
              <div style={{ padding: 24, textAlign: "center", color: "var(--ink-3)", fontSize: 13 }}>Sin datos en el período.</div>
            ) : (
              <table className="tbl">
                <thead><tr><th>Mes</th><th style={{ textAlign: "right" }}>Unidades</th></tr></thead>
                <tbody>
                  {data.porMes.map(([ym, u]) => (
                    <tr key={ym}>
                      <td>{/^\d{4}-\d{2}$/.test(ym) ? mesLabel(ym) : ym}</td>
                      <td className="mono" style={{ textAlign: "right" }}>{u.toLocaleString("es-AR")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Por tipo de cliente */}
        <div className="panel">
          <div className="panel-head"><h3>Unidades por tipo de cliente</h3></div>
          <div className="panel-body">
            <table className="tbl">
              <thead><tr><th>Tipo</th><th style={{ textAlign: "right" }}>Unidades</th><th style={{ textAlign: "right" }}>%</th></tr></thead>
              <tbody>
                {["minorista", "mayorista", "distribuidor"].map((t) => (
                  <tr key={t}>
                    <td>{TIPO_CLIENTE_LABEL[t]}</td>
                    <td className="mono" style={{ textAlign: "right" }}>{data.porTipo[t].toLocaleString("es-AR")}</td>
                    <td className="mono" style={{ textAlign: "right", color: "var(--ink-3)" }}>
                      {data.unidades ? Math.round((data.porTipo[t] / data.unidades) * 1000) / 10 : 0}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Lo que no se movió */}
      {data.sinMovimiento.length > 0 && (
        <div className="panel" style={{ marginTop: 24 }}>
          <div className="panel-head">
            <h3>Sin ventas en el período ({data.sinMovimiento.length})</h3>
          </div>
          <div className="panel-body">
            <div className="chip-row">
              {data.sinMovimiento.map((n) => (
                <span key={n} className="chip" style={{ cursor: "default" }}>{n}</span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// =====================================================================
// USUARIOS — roles y permisos del panel
// =====================================================================
function PermisosPicker({ rol, permisos, onChange }) {
  // Los permisos del ROL vienen fijos (checkbox marcado y bloqueado). Encima se
  // pueden sumar permisos sueltos. Para sacar uno que da el rol hay que pasar el
  // usuario a "Personalizado", que no aporta ninguno de base.
  const base = window.ssRolePerms(rol);
  const esTotal = rol === "superadmin";
  const toggle = (id) => {
    const set = new Set(permisos || []);
    if (set.has(id)) set.delete(id); else set.add(id);
    onChange(Array.from(set));
  };
  return (
    <div style={{ display: "grid", gap: 14 }}>
      {window.SS_PERM_GROUPS.map((g) => (
        <div key={g.id}>
          <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--ink-3)", marginBottom: 6 }}>{g.label}</div>
          <div style={{ display: "grid", gap: 6 }}>
            {g.perms.map((p) => {
              const delRol = esTotal || base.includes(p.id);
              const checked = delRol || (permisos || []).includes(p.id);
              return (
                <label key={p.id} title={p.desc} style={{
                  display: "flex", gap: 8, alignItems: "flex-start",
                  padding: "6px 10px", borderRadius: 6,
                  background: checked ? "var(--primary-soft)" : "var(--bg-2)",
                  cursor: delRol ? "default" : "pointer", opacity: delRol ? 0.75 : 1,
                }}>
                  <input type="checkbox" checked={checked} disabled={delRol} onChange={() => toggle(p.id)} style={{ marginTop: 2 }}/>
                  <span>
                    <span style={{ fontSize: 12, fontWeight: 600 }}>{p.label}</span>
                    {delRol && <span style={{ fontSize: 10, color: "var(--ink-3)", marginLeft: 6 }}>(incluido en el rol)</span>}
                    <div style={{ fontSize: 11, color: "var(--ink-3)", lineHeight: 1.35 }}>{p.desc}</div>
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function UserEditor({ store, user, onClose }) {
  const esNuevo = !user;
  const [email, setEmail]       = useStateA(user?.email || "");
  const [nombre, setNombre]     = useStateA(user?.nombre || "");
  const [password, setPassword] = useStateA("");
  const [rol, setRol]           = useStateA(user?.rol || "ventas");
  const [permisos, setPermisos] = useStateA(() => Array.isArray(user?.permisos) ? user.permisos : []);
  const [notas, setNotas]       = useStateA(user?.notas || "");
  const [err, setErr]           = useStateA("");
  const [msg, setMsg]           = useStateA("");
  const [saving, setSaving]     = useStateA(false);

  useEffectA(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  const rolInfo = window.SS_ROLE_INFO[rol];
  const esSuperadminAjeno = !esNuevo && user.rol === "superadmin" && user.email !== (store.userEmail || "").toLowerCase();

  const guardar = async () => {
    setErr(""); setMsg(""); setSaving(true);
    const res = esNuevo
      ? await store.createUser({ email, password, nombre, rol, permisos })
      : await store.updateUser(user.email, { nombre, rol, permisos, notas });
    setSaving(false);
    if (res?.error) { setErr(res.error); return; }
    if (res?.warning) { setMsg(res.warning); setTimeout(onClose, 2600); return; }
    onClose();
  };

  return (
    <div className="modal-overlay">
      <div className="modal">
        <div className="modal-head">
          <h3>{esNuevo ? "Nuevo usuario" : `Editar — ${user.nombre || user.email}`}</h3>
          <button className="icon-btn" onClick={onClose}><Icon.close width="18" height="18"/></button>
        </div>
        <div className="modal-body">
          {err && <div className="err" style={{ marginBottom: 12 }}>{err}</div>}
          {msg && <div style={{ marginBottom: 12, padding: "10px 12px", background: "#fff4e6", border: "1px solid #f2d0a8", borderRadius: 6, fontSize: 12, color: "#8a5a2b" }}>{msg}</div>}
          {esSuperadminAjeno && (
            <div style={{ marginBottom: 12, padding: "10px 12px", background: "#fff4e6", border: "1px solid #f2d0a8", borderRadius: 6, fontSize: 12, color: "#8a5a2b" }}>
              🔒 Es otro usuario con acceso total: podés ver sus datos pero no cambiar su rol ni sus permisos.
            </div>
          )}

          <div className="field-row" style={{ gap: 10 }}>
            <div className="field">
              <label>Nombre</label>
              <input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. María González" disabled={esSuperadminAjeno}/>
            </div>
            <div className="field">
              <label>Email {esNuevo ? "" : "(no se puede cambiar)"}</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="persona@somossetas.com" disabled={!esNuevo} autoComplete="off"/>
            </div>
          </div>

          {esNuevo && (
            <div className="field">
              <label>Contraseña inicial (mínimo 6 caracteres)</label>
              <input type="text" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="La persona podrá cambiarla después" autoComplete="new-password"/>
              <div style={{ fontSize: 11, color: "var(--ink-3)", marginTop: 4 }}>
                Se crea la cuenta de acceso y se le asignan estos permisos. Pasale el email y la contraseña por un canal privado.
              </div>
            </div>
          )}

          <div className="field">
            <label>Rol</label>
            <select value={rol} onChange={(e) => setRol(e.target.value)} disabled={esSuperadminAjeno}>
              {window.SS_ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
            {rolInfo && <div style={{ fontSize: 11, color: "var(--ink-3)", marginTop: 4 }}>{rolInfo.desc}</div>}
          </div>

          {!esSuperadminAjeno && (
            <div className="field">
              <label>Permisos</label>
              <PermisosPicker rol={rol} permisos={permisos} onChange={setPermisos}/>
            </div>
          )}

          {!esNuevo && (
            <div className="field">
              <label>Notas internas</label>
              <textarea rows="2" value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Ej. Encargada de depósito, turno mañana." disabled={esSuperadminAjeno} style={{ resize: "vertical" }}/>
            </div>
          )}
        </div>
        <div className="modal-foot">
          <button className="btn-ghost" onClick={onClose}>Cancelar</button>
          {!esSuperadminAjeno && (
            <button className="btn-primary" onClick={guardar} disabled={saving}>
              {saving ? "Guardando…" : esNuevo ? "Crear usuario" : "Guardar cambios"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function AdminUsuarios({ store }) {
  const [editing, setEditing] = useStateA(null); // "__new" | email
  const [aviso, setAviso] = useStateA("");

  const users = store.users || [];
  const miEmail = (store.userEmail || "").toLowerCase();
  const soySuperadmin = store.me?.rol === "superadmin";

  const editUser = editing && editing !== "__new" ? users.find((u) => u.email === editing) : null;

  const flash = (t) => { setAviso(t); setTimeout(() => setAviso(""), 3500); };

  const toggleActivo = async (u) => {
    if (u.rol === "superadmin") { flash("Los usuarios con acceso total no se pueden desactivar."); return; }
    const res = await store.updateUser(u.email, { activo: !u.activo });
    if (res?.error) flash(res.error);
  };

  const remove = async (u) => {
    if (u.rol === "superadmin") { flash("Los usuarios con acceso total no se pueden eliminar entre sí."); return; }
    if (u.email === miEmail) { flash("No podés eliminar tu propio usuario."); return; }
    if (!confirm(`¿Eliminar a ${u.nombre || u.email}? Perderá el acceso al panel de inmediato.`)) return;
    const res = await store.deleteUser(u.email);
    if (res?.error) flash(res.error);
  };

  const rolLabel = (id) => window.SS_ROLE_INFO[id]?.label || id;

  return (
    <div>
      <div className="admin-head">
        <div>
          <h1>Usuarios</h1>
          <div className="sub">{users.length} usuario{users.length !== 1 ? "s" : ""} con acceso al panel.</div>
        </div>
        <button className="btn-primary" onClick={() => setEditing("__new")}>
          <Icon.plus width="12" height="12"/> Nuevo usuario
        </button>
      </div>

      {aviso && (
        <div style={{ marginBottom: 14, padding: "10px 14px", background: "#fff4e6", border: "1.5px solid #ef7911", borderRadius: "var(--radius)", fontSize: 13, color: "#8a5a2b" }}>
          {aviso}
        </div>
      )}

      {!soySuperadmin && (
        <div style={{ marginBottom: 14, padding: "10px 14px", background: "var(--bg-2)", border: "1px solid var(--line-2)", borderRadius: "var(--radius)", fontSize: 12, color: "var(--ink-3)" }}>
          Solo los usuarios con acceso total pueden guardar cambios acá. Vos podés consultar la lista.
        </div>
      )}

      <div className="panel">
        {users.length === 0 ? (
          <div style={{ padding: 60, textAlign: "center", color: "var(--ink-3)" }}>
            <p style={{ margin: 0 }}>Todavía no hay usuarios cargados. Creá el primero o ejecutá <span className="mono">ss_users.sql</span> en Supabase.</p>
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Usuario</th><th>Email</th><th>Rol</th><th>Permisos</th><th>Estado</th><th></th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const total = u.rol === "superadmin";
                  const soyYo = u.email === miEmail;
                  // Contamos los permisos del rol aunque esté desactivado: la columna
                  // describe QUÉ tiene asignado, el estado se muestra aparte.
                  const efectivos = window.ssEffectivePerms({ ...u, activo: true }).length;
                  return (
                    <tr key={u.email} style={u.activo === false ? { opacity: 0.55, background: "#f6f6f6" } : undefined}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{u.nombre || "—"}</div>
                        {soyYo && <div style={{ fontSize: 10, color: "var(--primary)", fontWeight: 700, textTransform: "uppercase" }}>Sos vos</div>}
                        {u.notas && <div style={{ fontSize: 11, color: "var(--ink-3)" }}>{u.notas}</div>}
                      </td>
                      <td style={{ fontSize: 12 }}>{u.email}</td>
                      <td>
                        <span style={{
                          display: "inline-block", padding: "2px 8px", borderRadius: 4, fontSize: 10, fontWeight: 700,
                          letterSpacing: "0.04em", textTransform: "uppercase",
                          background: total ? "var(--ink)" : "var(--primary-soft)",
                          color: total ? "white" : "var(--primary)",
                        }}>{rolLabel(u.rol)}</span>
                      </td>
                      <td className="mono" style={{ fontSize: 11 }}>
                        {total ? "Todos" : `${efectivos} de ${window.SS_ALL_PERMS.length}`}
                      </td>
                      <td>
                        <div
                          className={"switch" + (u.activo !== false ? " is-on" : "")}
                          onClick={() => soySuperadmin && toggleActivo(u)}
                          title={total ? "Los accesos totales están siempre activos" : (u.activo !== false ? "Activo — clic para desactivar" : "Desactivado — clic para reactivar")}
                          style={{ opacity: total || !soySuperadmin ? 0.5 : 1, cursor: total || !soySuperadmin ? "not-allowed" : "pointer" }}
                        ></div>
                      </td>
                      <td>
                        <div className="tbl-actions">
                          <button onClick={() => setEditing(u.email)}>{soySuperadmin ? "Editar" : "Ver"}</button>
                          {soySuperadmin && !total && !soyYo && (
                            <button className="danger" onClick={() => remove(u)}>Eliminar</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="spacer-md"></div>

      <div className="panel">
        <div className="panel-head"><h3>Qué puede hacer cada rol</h3></div>
        <div className="panel-body" style={{ display: "grid", gap: 10 }}>
          {window.SS_ROLES.filter((r) => r.id !== "custom").map((r) => (
            <div key={r.id} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
              <span style={{
                flexShrink: 0, minWidth: 150, padding: "2px 8px", borderRadius: 4, fontSize: 10, fontWeight: 700,
                letterSpacing: "0.04em", textTransform: "uppercase", textAlign: "center",
                background: r.id === "superadmin" ? "var(--ink)" : "var(--primary-soft)",
                color: r.id === "superadmin" ? "white" : "var(--primary)",
              }}>{r.label}</span>
              <span style={{ fontSize: 12, color: "var(--ink-2)", lineHeight: 1.45 }}>{r.desc}</span>
            </div>
          ))}
        </div>
      </div>

      {editing && (
        <UserEditor
          store={store}
          user={editing === "__new" ? null : editUser}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function AdminShell({ store, section }) {
  const [sideOpen, setSideOpen] = useStateA(false);
  const panelViejo = usePanelDesactualizado();

  // Pedidos sin gestionar (estado "nuevo") para el badge del menú
  const nuevosCount = (store.orders || []).filter((o) => (o.status || "nuevo") === "nuevo").length;

  const allItems = [
    { id: "dashboard",   label: "Resumen",         href: "#admin" },
    { id: "productos",   label: "Productos",       href: "#admin/productos" },
    { id: "banners",     label: "Banners",         href: "#admin/banners" },
    { id: "pedidos",     label: "Pedidos",         href: "#admin/pedidos", badge: nuevosCount },
    { id: "ventas",      label: "Productos vendidos", href: "#admin/ventas" },
    { id: "facturacion", label: "Facturación",     href: "#admin/facturacion" },
    { id: "clientes",    label: "Clientes",        href: "#admin/clientes" },
    { id: "cuenta",      label: "Control de pagos",href: "#admin/cuenta" },
    { id: "descuentos",  label: "Descuentos",      href: "#admin/descuentos" },
    { id: "usuarios",    label: "Usuarios",        href: "#admin/usuarios" },
    { id: "config",      label: "Configuración",   href: "#admin/config" },
  ];
  // Solo se muestran las secciones para las que el usuario tiene permiso.
  const items = allItems.filter((it) => store.can(window.SS_SECTION_PERM[it.id]));

  const sec = section || "dashboard";
  let content;
  // Además de ocultar el menú, se bloquea el acceso directo por URL (#admin/…).
  if (!store.can(window.SS_SECTION_PERM[sec] || "__desconocido")) {
    content = (
      <div className="panel" style={{ padding: "60px 40px", textAlign: "center" }}>
        <h4 className="display" style={{ fontSize: 26, margin: "0 0 8px" }}>Sección no disponible</h4>
        <p style={{ color: "var(--ink-3)", margin: "0 0 18px" }}>
          Tu usuario no tiene permiso para entrar a esta sección. Pedile acceso a un administrador.
        </p>
        {items[0] && <a href={items[0].href} className="btn-primary" style={{ textDecoration: "none" }}>Ir a {items[0].label}</a>}
      </div>
    );
  }
  else if (sec === "productos")   content = <AdminProducts store={store}/>;
  else if (sec === "banners")     content = <AdminBanners store={store}/>;
  else if (sec === "pedidos")     content = <AdminOrders store={store}/>;
  else if (sec === "ventas")      content = <AdminVentas store={store}/>;
  else if (sec === "facturacion") content = <AdminFacturacion store={store}/>;
  else if (sec === "clientes")    content = <AdminClientes store={store}/>;
  else if (sec === "cuenta")      content = <AdminCuentaCorriente store={store}/>;
  else if (sec === "descuentos")  content = <AdminDescuentos store={store}/>;
  else if (sec === "usuarios")    content = <AdminUsuarios store={store}/>;
  else if (sec === "config")      content = <AdminConfig store={store}/>;
  else content = <AdminDashboard store={store}/>;

  return (
    <div className="admin-shell">
      {/* Overlay mobile */}
      {sideOpen && <div className="admin-side-overlay" onClick={() => setSideOpen(false)}/>}

      <aside className={"admin-side" + (sideOpen ? " is-open" : "")}>
        <div className="admin-side-header">
          <a href="#" aria-label="Somos Setas — Inicio">
            <img src="assets/logo-blanco.png" alt="Somos Setas" className="logo-img small"/>
          </a>
          <button className="admin-side-close icon-btn" onClick={() => setSideOpen(false)} aria-label="Cerrar menú">
            <Icon.close width="18" height="18"/>
          </button>
        </div>
        <nav className="admin-nav">
          {items.map((it) => (
            <a key={it.id} href={it.href} style={{textDecoration: "none"}} onClick={() => setSideOpen(false)}>
              <button className={section === it.id || (!section && it.id === "dashboard") ? "is-active" : ""} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%" }}>
                <span>{it.label}</span>
                {it.badge > 0 && (
                  <span style={{
                    display: "inline-flex", alignItems: "center", justifyContent: "center",
                    minWidth: 20, height: 20, padding: "0 6px", borderRadius: 10,
                    background: "#ef7911", color: "white", fontSize: 11, fontWeight: 700,
                  }}>{it.badge}</span>
                )}
              </button>
            </a>
          ))}
        </nav>
        <div className="footer-user">
          {store.me?.nombre || store.userEmail || "Panel de administración"}
          <br/>
          <span style={{ fontSize: 10, opacity: 0.7 }}>
            {window.SS_ROLE_INFO[store.me?.rol]?.label || "Sin rol asignado"}
          </span>
          <br/>
          <button onClick={() => { window.sb.auth.signOut(); navigate(""); }}>Cerrar sesión</button>
        </div>
      </aside>

      <main className="admin-main">
        {/* Topbar mobile */}
        <div className="admin-topbar">
          <button className="admin-hamburger icon-btn" onClick={() => setSideOpen(true)} aria-label="Menú">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" width="22" height="22">
              <path d="M3 6h18M3 12h18M3 18h18"/>
            </svg>
          </button>
          <span className="admin-topbar-title">Panel Admin</span>
          <a href="#" className="btn-ghost" style={{fontSize: 11}}>↗ Ver sitio</a>
        </div>
        {panelViejo && (
          <div className="panel-viejo" role="alert">
            <span>Hay una versión nueva del panel. Recargá la página para usarla.</span>
            <button className="btn-primary" onClick={() => location.reload()}>Recargar</button>
          </div>
        )}
        {content}
      </main>
    </div>
  );
}

// Export
Object.assign(window, {
  AdminLogin, AdminSinAcceso, AdminDashboard, AdminProducts, ProductEditor,
  AdminBanners, BannerEditor, AdminOrders, AdminConfig,
  AdminVentas, AdminFacturacion, FacturacionResumen, FacturacionCobros, RegistrarCobroModal,
  FacturacionCambios, CambioMedioModal, mediosConCambios,
  BotonDescarga, descargarExcel, facturacionExcel, cobrosExcel,
  AdminDiscountCodes, DiscountCodeEditor, AdminDescuentos, AdminEnvios, AdminShell,
  AdminUsuarios, UserEditor, PermisosPicker,
  AdminClientes, ClienteDetail, ClienteEditor, ClienteNotas, ClienteSearchSelect,
});
