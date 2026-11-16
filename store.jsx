// =====================================================================
// SOMOS SETAS — Storefront components
// =====================================================================

const { useState, useEffect, useMemo, useRef, useCallback } = React;

// ---------- Utilities ----------
const fmtPrice = (n) => "$ " + Math.round(n).toLocaleString("es-AR");
const slug = (s) => s.toString().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
// Normaliza para b\u00fasquedas: min\u00fasculas y SIN tildes ("C\u00e1psulas" == "Capsulas").
// REGLA DEL SITIO: ningún buscador compara texto a mano. Todo campo de búsqueda
// —tienda y panel: productos, pedidos, clientes, control de pagos, cobranzas,
// ventas, remitos— pasa la consulta Y el texto donde busca por acá, así da igual
// cómo se escriba: "gomez" encuentra "Gómez" y "MAIPU" encuentra "Maipú".
// Si aparece un buscador nuevo, usá esto y no un `.toLowerCase()` pelado.
const searchNormalize = (s) => (s == null ? "" : s.toString()).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

// A partir de cu\u00e1ntas unidades disponibles se avisa "\u00faltimas N". Por encima de
// este n\u00famero no se muestra nada: el stock exacto de la empresa no es asunto de
// la web, s\u00f3lo el apuro cuando queda poco.
const AVISO_POCO_STOCK = 5;

// Traduce los errores del alta de usuarios a algo accionable. Los mensajes crudos
// de Supabase ("email rate limit exceeded", "42P17") no le dicen nada a quien est\u00e1
// cargando un usuario, y sin el detalle no se sabe si hay que esperar, revisar
// permisos o correr una migraci\u00f3n. Siempre se conserva el texto original al final.
function explicarErrorAlta(err, contexto) {
  const msg    = String((err && (err.message || err.msg)) || err || "").trim();
  const codigo = String((err && (err.code || err.status)) || "");
  const t      = msg.toLowerCase();

  let ayuda = "";
  if (/rate limit|too many requests/.test(t) || codigo === "429") {
    ayuda = "Supabase limita los mails de confirmaci\u00f3n por hora y ya se alcanz\u00f3 el tope. " +
            "Esper\u00e1 un rato y reintent\u00e1, o desactiv\u00e1 'Confirm email' en Authentication \u2192 Providers \u2192 Email " +
            "(o configur\u00e1 un SMTP propio) para que las altas no dependan del env\u00edo de mails.";
  } else if (/infinite recursion/.test(t) || codigo === "42P17") {
    ayuda = "La pol\u00edtica RLS de la tabla de usuarios se consulta a s\u00ed misma. Hay que corregirla en la base.";
  } else if (/row-level security|violates/.test(t) || codigo === "42501") {
    ayuda = "Tu usuario no figura como superadmin ACTIVO en la tabla ss_users, as\u00ed que la base rechaza la escritura " +
            "aunque el panel te deje entrar por el fallback de SS_SUPERADMINS. Hay que cargar tu fila con rol 'superadmin'.";
  } else if (/schema cache|does not exist|relation .* does not exist/.test(t) || codigo === "42P01") {
    ayuda = "Falta la tabla en la base: hay que correr la migraci\u00f3n de usuarios (ss_users.sql).";
  } else if (/password/.test(t)) {
    ayuda = "Supabase rechaz\u00f3 la contrase\u00f1a: revis\u00e1 el largo m\u00ednimo configurado en Authentication \u2192 Policies.";
  } else if (/invalid|email/.test(t) && /format|valid/.test(t)) {
    ayuda = "El email no tiene un formato v\u00e1lido para Supabase.";
  }

  const detalle = [msg, codigo && `(c\u00f3digo ${codigo})`].filter(Boolean).join(" ");
  return [contexto + ".", ayuda, detalle && "Detalle: " + detalle].filter(Boolean).join(" ");
}

// Normaliza las presentaciones de cada producto:
//  1) Descarta presentaciones basura (sin label) para que no lleguen a la tienda
//     \u2014 protege del bug de datos aunque la DB todav\u00eda tenga la fila vac\u00eda.
//  2) Garantiza ids \u00fanicos dentro del producto (si hay duplicados hist\u00f3ricos,
//     agrega sufijo -2, -3, \u2026) para que la selecci\u00f3n en el detalle no se cruce.
function normalizeProducts(list) {
  if (!Array.isArray(list)) return list;
  return list.map((p) => {
    if (!Array.isArray(p?.presentations)) return p;
    // Filtramos presentaciones sin label; si el filtro dejara el producto sin
    // ninguna, conservamos la lista original (mejor mostrar algo que romper la ficha).
    const usable = p.presentations.filter((pr) => (pr?.label || "").trim() !== "");
    const base = usable.length ? usable : p.presentations;
    const seen = new Map();
    const fixed = base.map((pr, i) => {
      const rawId = String(pr?.id ?? `p${i + 1}`);
      const count = (seen.get(rawId) || 0) + 1;
      seen.set(rawId, count);
      return count === 1 ? pr : { ...pr, id: `${rawId}-${count}` };
    });
    return { ...p, presentations: fixed };
  });
}

// Lo que ve la clienta. Una presentación se puede ocultar sola desde el panel
// (visible: false) sin ocultar el producto; el panel y los remitos siguen
// viendo todas. Un producto con todas sus presentaciones ocultas no se muestra.
const presVisibles = (p) => (p?.presentations || []).filter((pr) => pr?.visible !== false);
const enTienda = (p) => p?.visible !== false && presVisibles(p).length > 0;

// ---------- Video URL parser ----------
// Devuelve { type: "youtube"|"vimeo"|"direct", embed, url } o null
function parseVideoUrl(raw) {
  if (!raw || !raw.trim()) return null;
  const url = raw.trim();
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  if (yt) {
    const id = yt[1];
    return { type: "youtube", embed: `https://www.youtube.com/embed/${id}?autoplay=1&mute=1&loop=1&playlist=${id}&controls=0&playsinline=1` };
  }
  const vm = url.match(/vimeo\.com\/(\d+)/);
  if (vm) {
    return { type: "vimeo", embed: `https://player.vimeo.com/video/${vm[1]}?autoplay=1&muted=1&loop=1&background=1` };
  }
  if (/\.(mp4|webm|ogg)(\?|$)/i.test(url)) {
    return { type: "direct", url };
  }
  return null;
}

// ---------- Catálogo en PDF ----------
// Salió del header por pedido del cliente (confundía la barra de navegación).
// Ahora se descarga desde la portada del catálogo y desde el footer.
const CATALOG_PDF_URL  = "assets/catalogo-somos-setas-2026.pdf";
const CATALOG_PDF_NAME = "Catalogo-Somos-Setas-2026.pdf";

// ---------- Precios y envío ----------
// Escalones de precio, montos de envío (ENVIO_DEFAULT, envioDe, zonaEnvio) y la
// cuenta del pedido viven en precios.js, que se carga antes que este archivo y
// es el mismo que usa el servidor para cobrar por Mercado Pago.

// ---------- Datos para despachar con Andreani ----------
// Andreani pide la dirección en partes (calle, número, piso/depto, localidad,
// provincia, CP), un teléfono del destinatario y el peso y las medidas del bulto.
// El pedido guarda las partes sueltas (calle, numero, pisoDepto, provincia,
// telefono) y además `domicilio` armado en una línea, que es lo que ya leen el
// remito, la ficha del cliente y los mails.
const PROVINCIAS_AR = [
  "Buenos Aires", "Ciudad Autónoma de Buenos Aires", "Catamarca", "Chaco", "Chubut",
  "Córdoba", "Corrientes", "Entre Ríos", "Formosa", "Jujuy", "La Pampa", "La Rioja",
  "Mendoza", "Misiones", "Neuquén", "Río Negro", "Salta", "San Juan", "San Luis",
  "Santa Cruz", "Santa Fe", "Santiago del Estero", "Tierra del Fuego", "Tucumán",
];
function armarDomicilio({ calle, numero, pisoDepto }) {
  const linea = [String(calle || "").trim(), String(numero || "").trim()].filter(Boolean).join(" ");
  const piso = String(pisoDepto || "").trim();
  return piso ? `${linea}, ${piso}` : linea;
}
// CP de 4 dígitos (5500) o CPA completo (M5500ABC).
const cpValido = (cp) => /^\d{4}$/.test(String(cp || "").trim()) || /^[a-z]\d{4}[a-z]{3}$/i.test(String(cp || "").trim());
// Un teléfono argentino tiene 10 dígitos sin el 0 ni el 15; con prefijos
// (+54 9, 0, 15) llega a 13. Menos de 8 no alcanza para llamar a nadie.
const telefonoValido = (t) => { const d = String(t || "").replace(/\D/g, ""); return d.length >= 8 && d.length <= 13; };
// Solo sucursal y domicilio salen por Andreani; el retiro en local o en dietética no.
const seDespachaPorAndreani = (entregaTipo) => entregaTipo === "sucursal" || entregaTipo === "domicilio";
// Peso (g) y medidas (cm) de una presentación, tal como están en el catálogo.
function bultoDe(products, productId, presId) {
  const prod = (products || []).find((p) => p.id === productId);
  const pres = prod && (prod.presentations || []).find((x) => x.id === presId);
  const n = (v) => (Number(v) > 0 ? Number(v) : null);
  return { pesoG: n(pres?.pesoG), altoCm: n(pres?.altoCm), anchoCm: n(pres?.anchoCm), largoCm: n(pres?.largoCm) };
}
// Qué le falta a un pedido para poder generar el envío en Andreani. Lista vacía =
// está completo. El peso se toma del ítem (se copia al comprar) o, para pedidos
// viejos o manuales, del catálogo actual.
function faltantesEnvio(order, products) {
  if (!order || !seDespachaPorAndreani(order.entregaTipo)) return [];
  const f = [];
  if (order.entregaTipo === "domicilio") {
    if (!String(order.calle || "").trim()) f.push("calle");
    if (!String(order.numero || "").trim()) f.push("número");
  }
  if (!String(order.city || "").trim()) f.push("localidad");
  if (!String(order.provincia || "").trim()) f.push("provincia");
  if (!cpValido(order.postalCode)) f.push("código postal");
  if (!telefonoValido(order.telefono)) f.push("teléfono");
  if (order.entregaTipo === "sucursal" && !order.sucursalAndreani) f.push("sucursal");
  const sinPeso = (order.items || []).filter((i) => !(Number(i.pesoG) > 0) && !bultoDe(products, i.productId, i.presId).pesoG);
  if (sinPeso.length) f.push(`peso de ${sinPeso.length === 1 ? "1 producto" : sinPeso.length + " productos"}`);
  return f;
}

// getPricingTier vive en precios.js (lo comparte con el cobro por Mercado Pago).

// ---------- Tipo de cliente (Minorista / Mayorista / Distribuidor) ----------
// PROTOTIPO: al entrar a la web se elige el tipo de cliente y toda la tienda
// muestra la lista de precios correspondiente. Minorista = precio de gondola
// (`price`); Mayorista y Distribuidor = `priceMayorista`. Por ahora Distribuidor
// comparte la lista Mayorista hasta que exista una lista propia.
// Monto minimo a PAGAR por pedido y descuento sobre la lista minorista de cada
// perfil (los mismos numeros que muestran las tarjetas "Beneficios por volumen").
// MIN_PEDIDO y DESC_PCT viven en precios.js.
const minPedidoLabel = (id) => MIN_PEDIDO[id] ? `Compra mínima ${fmtPrice(MIN_PEDIDO[id])}` : "Sin compra mínima";
const descuentoLabel = (id) => DESC_PCT[id] ? `${DESC_PCT[id]}% de descuento` : "Precios de lista";

const CLIENT_TYPES = [
  { id: "minorista",    label: "Minorista",    tagline: "Compro para consumo propio",
    desc: "Precios de venta al publico.", needsReg: false },
  { id: "mayorista",    label: "Mayorista",    tagline: "Revendo o compro por volumen",
    desc: "Lista con precio preferencial en todo el catalogo.", needsReg: true },
  { id: "distribuidor", label: "Distribuidor", tagline: "Distribuyo la marca en mi zona",
    desc: "El mejor precio y acompanamiento comercial en tu zona.", needsReg: true },
];
const clientTypeInfo = (id) => CLIENT_TYPES.find((t) => t.id === id) || null;
// isWholesaleClient y priceForClient viven en precios.js.

// ---------- Inline SVG icons (minimal line set) ----------
const Icon = {
  search: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...p}><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>,
  user:   (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...p}><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-7 8-7s8 3 8 7"/></svg>,
  bag:    (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...p}><path d="M5 7h14l-1 13H6L5 7z"/><path d="M9 7V5a3 3 0 0 1 6 0v2"/></svg>,
  close:  (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...p}><path d="M6 6l12 12M18 6 6 18"/></svg>,
  arrow:  (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...p}><path d="M5 12h14M13 6l6 6-6 6"/></svg>,
  arrowL: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...p}><path d="M19 12H5M11 6l-6 6 6 6"/></svg>,
  whatsapp: (p) => <svg viewBox="0 0 24 24" fill="currentColor" {...p}><path d="M17.5 14.4c-.3-.1-1.7-.8-1.9-.9-.3-.1-.4-.1-.6.1-.2.3-.7.9-.8 1.1-.1.2-.3.2-.6.1-.3-.1-1.2-.4-2.3-1.4-.8-.7-1.4-1.6-1.6-1.9-.2-.3 0-.4.1-.6.1-.1.3-.3.4-.5.1-.2.2-.3.3-.5 0-.2 0-.4-.1-.5-.1-.1-.6-1.5-.9-2.1-.2-.5-.4-.5-.6-.5h-.5c-.2 0-.5.1-.7.3-.2.3-1 .9-1 2.3 0 1.4 1 2.7 1.1 2.9.1.2 2 3.1 4.8 4.3.7.3 1.2.5 1.6.6.7.2 1.3.2 1.8.1.6-.1 1.7-.7 2-1.4.2-.7.2-1.2.2-1.4-.1-.1-.3-.2-.5-.3M12 2C6.5 2 2 6.5 2 12c0 1.8.5 3.5 1.3 4.9L2 22l5.2-1.4c1.4.7 3 1.2 4.8 1.2 5.5 0 10-4.5 10-10 0-2.7-1-5.1-2.9-7C17 3 14.6 2 12 2"/></svg>,
  plus:   (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...p}><path d="M12 5v14M5 12h14"/></svg>,
  edit:   (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...p}><path d="M14 5l5 5L8 21H3v-5L14 5z"/></svg>,
  trash:  (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...p}><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>,
  insta:  (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...p}><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="0.8" fill="currentColor"/></svg>,
  whatsappOutline: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...p}><path d="M12 21c-1.6 0-3.1-.4-4.5-1.2L3 21l1.3-4.4A8.9 8.9 0 0 1 3 12a9 9 0 1 1 9 9z"/><path d="M8.5 9.3c.1-.6.6-1 1.1-1 .3 0 .6.2.7.5l.6 1.5c.1.3.1.6-.1.8l-.5.6c.4.9 1.3 1.8 2.2 2.2l.6-.5c.2-.2.5-.2.8-.1l1.5.6c.3.1.5.4.5.7 0 .5-.4 1-1 1.1-1.6.2-3.4-.6-4.7-1.9s-2.1-3.1-1.9-4.7z"/></svg>,
  pin:    (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...p}><path d="M12 21s7-7 7-12a7 7 0 1 0-14 0c0 5 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>,
  phone:    (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...p}><path d="M5 4h4l2 5-3 2c1 2 3 4 5 5l2-3 5 2v4c0 1-1 2-2 2C9 21 3 15 3 6c0-1 1-2 2-2"/></svg>,
  download: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...p}><path d="M12 3v13M7 11l5 5 5-5"/><path d="M5 21h14"/></svg>,
  info:     (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...p}><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>,
  refresh:  (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...p}><path d="M4 12a8 8 0 0 1 14-5.2M20 12a8 8 0 0 1-14 5.2"/><path d="M18 3v4h-4M6 21v-4h4"/></svg>,
};

// ---------- Hooks ----------
function useLocalState(key, initial) {
  const [val, setVal] = useState(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : initial;
    } catch { return initial; }
  });
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
  }, [key, val]);
  return [val, setVal];
}

function useHashRoute() {
  const [hash, setHash] = useState(window.location.hash || "#");
  useEffect(() => {
    const fn = () => setHash(window.location.hash || "#");
    window.addEventListener("hashchange", fn);
    return () => window.removeEventListener("hashchange", fn);
  }, []);
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  return { hash, parts, raw: hash };
}

const navigate = (h) => { window.location.hash = h; };

// Meta Pixel: el carrito en el formato que piden los eventos de compra.
const pixelContenidos = (items) => ({
  content_type: "product",
  content_ids: [...new Set(items.map((i) => i.productId))],
  contents: items.map((i) => ({ id: i.productId, quantity: i.qty, item_price: i.price })),
  num_items: items.reduce((s, i) => s + i.qty, 0),
});

// ---------- App-wide stores ----------
function useStore() {
  const [products,       setProductsState]       = useState(normalizeProducts(window.SS_PRODUCTS));
  const [banners,        setBannersState]        = useState(window.SS_DEFAULT_BANNERS);
  const [config,         setConfigState]         = useState(window.SS_DEFAULT_CONFIG);
  const [orders,         setOrdersState]         = useState([]);
  const [discountCodes,  setDiscountCodesState]  = useState([]);
  const [dbLoading, setDbLoading]    = useState(true);
  const [auth, setAuth]              = useState(false);
  const [userEmail, setUserEmail]    = useState("");
  // Usuario del panel (fila de ss_users) + su lista completa para la sección Usuarios.
  const [me, setMe]                  = useState(null);
  const [meLoading, setMeLoading]    = useState(true);
  const [users, setUsers]            = useState([]);

  // Espejo síncrono de `orders` para poder construir la fila completa a persistir
  // sin releer de la DB (evita el race SELECT→UPDATE y que un guardado pise otro).
  const ordersRef = useRef([]);
  useEffect(() => { ordersRef.current = orders; }, [orders]);

  // ---------- Catálogo (ss_store): guardado con concurrencia optimista ----------
  // Todo el catálogo (products / banners / config / discount_codes) vive en la
  // fila id=1 de ss_store. Para que un guardado hecho con datos viejos NO pise
  // cambios recientes de otra pestaña / dispositivo / usuario, cada escritura:
  //   1. relee la fila real del servidor y re-basa el cambio sobre ella,
  //   2. escribe con compare-and-swap sobre la columna `rev`
  //      (UPDATE ... WHERE id=1 AND rev=<rev leído>), y
  //   3. si otro guardado avanzó `rev` en el medio (0 filas afectadas), relee,
  //      re-aplica y reintenta.
  // El updater se ejecuta UNA sola vez por escritura y siempre sobre el estado
  // fresco del servidor, así "map por id", "filter" y "agregar al final" quedan
  // todos bien. Ver fix_concurrencia_ss_store_2026-09-02.sql.
  const revRef           = useRef(0);
  const productsRef      = useRef(products);
  const bannersRef       = useRef(banners);
  const configRef        = useRef(config);
  const discountCodesRef = useRef(discountCodes);
  useEffect(() => { productsRef.current      = products;      }, [products]);
  useEffect(() => { bannersRef.current       = banners;       }, [banners]);
  useEffect(() => { configRef.current        = config;        }, [config]);
  useEffect(() => { discountCodesRef.current = discountCodes; }, [discountCodes]);
  const storeWriteChain = useRef(Promise.resolve());

  // Vuelca una fila de ss_store al estado local. `skipField` evita repisar el
  // campo que el usuario está editando en este momento (para no hacerle
  // "parpadear" su propio cambio a medio guardar).
  const applyStoreRow = useCallback((row, { skipField } = {}) => {
    if (!row) return;
    if (skipField !== "products" && row.products?.length)
      setProductsState(normalizeProducts(row.products));
    if (skipField !== "banners" && row.banners?.length)
      setBannersState(row.banners);
    if (skipField !== "config" && row.config && Object.keys(row.config).length)
      setConfigState({ ...window.SS_DEFAULT_CONFIG, ...row.config });
    if (skipField !== "discount_codes" && row.discount_codes?.length)
      setDiscountCodesState(row.discount_codes);
  }, []);

  // Lee la fila del catálogo sin que un reject de red rompa el flujo (el builder
  // de supabase-js es "thenable" pero no tiene .catch propio).
  const readStoreRow = useCallback(
    () => Promise.resolve(window.sb.from("ss_store").select("*").eq("id", 1).maybeSingle())
      .then((r) => r, () => ({ data: null, error: true })),
    []);

  // Persiste UN campo del catálogo. `fn(valorActual) => nuevoValor` debe ser puro
  // y re-ejecutable; `baseValue` es solo un respaldo si no se puede releer.
  const persistStoreField = useCallback((field, fn, baseValue, { label } = {}) => {
    const run = async () => {
      // Re-basa: partimos SIEMPRE del estado real del servidor.
      let base = baseValue, expected = revRef.current;
      const srv = await readStoreRow();
      if (srv && srv.data) {
        expected = srv.data.rev ?? expected;
        base = (field in srv.data && srv.data[field] != null) ? srv.data[field] : base;
        revRef.current = expected;
        applyStoreRow(srv.data, { skipField: field });
      }
      for (let attempt = 0; attempt < 6; attempt++) {
        const next = fn(base);
        let res = await window.sb.from("ss_store")
          .update({ [field]: next, rev: expected + 1, updated_at: new Date().toISOString() })
          .eq("id", 1).eq("rev", expected)
          .select("*").maybeSingle();
        // La migración todavía no corrió: guardamos sin control de concurrencia.
        if (res.error && (res.error.code === "42703" || /column .*\b(rev|updated_at)\b/i.test(res.error.message || ""))) {
          console.warn("⚠️ ss_store sin columna rev/updated_at — corré fix_concurrencia_ss_store_2026-09-02.sql. Guardando sin control de concurrencia.");
          res = await window.sb.from("ss_store").update({ [field]: next }).eq("id", 1).select("*").maybeSingle();
          if (!res.error) { applyStoreRow(res.data || { [field]: next }); return; }
        }
        if (res.error) {
          console.error(`❌ Error guardando ${field}:`, res.error.message);
          alert(`⚠️ No se pudo guardar «${label || field}» en el servidor. Revisá tu conexión y volvé a aplicar el cambio: todavía no quedó guardado.`);
          return;
        }
        if (res.data) {                       // ganamos el compare-and-swap
          revRef.current = res.data.rev ?? (expected + 1);
          applyStoreRow(res.data);
          return;
        }
        // Conflicto (0 filas): otro guardado avanzó `rev`. Releemos y reintentamos.
        const fresh = await readStoreRow();
        if (fresh && fresh.data) {
          expected = fresh.data.rev ?? expected;
          base = (field in fresh.data && fresh.data[field] != null) ? fresh.data[field] : base;
          revRef.current = expected;
          applyStoreRow(fresh.data, { skipField: field });
        }
        await new Promise((r) => setTimeout(r, 140 + attempt * 160));
      }
      console.error(`❌ persistStoreField(${field}): agotados los reintentos por conflicto`);
      alert(`⚠️ No se pudo guardar «${label || field}» por conflictos repetidos con otra sesión. Recargá la página y volvé a aplicar el cambio.`);
    };
    storeWriteChain.current = storeWriteChain.current
      .then(run, run)
      .catch((e) => console.error("storeWriteChain:", e?.message || e));
    return storeWriteChain.current;
  }, [applyStoreRow, readStoreRow]);

  // Cart se mantiene en localStorage (es por dispositivo)
  const [cart, setCart] = useLocalState("ss_cart_v1", []);

  // Tipo de cliente elegido al entrar (Minorista / Mayorista / Distribuidor) y
  // los datos de registro de los mayoristas/distribuidores para seguimiento.
  // PROTOTIPO: viven en localStorage; en produccion el registro iria a una tabla
  // en Supabase (o a un mail / planilla del equipo comercial).
  const [clientType, setClientTypeState] = useLocalState("ss_client_type_v1", null);
  const [clientReg,  setClientRegState]  = useLocalState("ss_client_reg_v1", null);
  // Fuerza abrir el modal aunque ya haya un tipo elegido: false | "choose" |
  // "mayorista" | "distribuidor" (estos dos abren directo en el paso de registro).
  const [ctModal, setCtModal] = useState(false);
  const openClientType  = useCallback((step) => setCtModal(step || "choose"), []);
  const closeClientType = useCallback(() => setCtModal(false), []);
  const setClientType = useCallback((tipo, reg) => {
    setClientTypeState(tipo);
    if (reg !== undefined) setClientRegState(reg);
    setCtModal(false);
  }, [setClientTypeState, setClientRegState]);
  const resetClientType = useCallback(() => {
    setClientTypeState(null);
    setCtModal(false);
  }, [setClientTypeState]);

  // Cuando cambia el tipo de cliente (o se recarga el catalogo), re-precia lo que
  // ya estaba en el carrito para que siempre refleje la lista vigente.
  useEffect(() => {
    if (!clientType) return;
    setCart((prev) => {
      let changed = false;
      const next = prev.map((it) => {
        const prod = products.find((p) => p.id === it.productId);
        const pres = prod?.presentations?.find((pr) => pr.id === it.presId);
        if (!pres) return it;
        const np = priceForClient(pres, clientType);
        if (np !== it.price) { changed = true; return { ...it, price: np }; }
        return it;
      });
      return changed ? next : prev;
    });
  }, [clientType, products]); // eslint-disable-line react-hooks/exhaustive-deps

  // Localidad y CP cargados en el carrito, para estimar el envío a domicilio
  // antes del checkout y prellenar el formulario ahí.
  const [shipTo, setShipToState] = useLocalState("ss_ship_v1", { zona: "", cp: "" });
  const setShipping = useCallback((patch) => setShipToState((s) => ({ ...s, ...patch })), [setShipToState]);

  // Auth: derivada de la sesión de Supabase (no localStorage)
  useEffect(() => {
    window.sb.auth.getSession().then(({ data: { session } }) => {
      setAuth(!!session);
      setUserEmail(session?.user?.email || "");
    });
    const { data: { subscription } } = window.sb.auth.onAuthStateChange((_e, session) => {
      setAuth(!!session);
      setUserEmail(session?.user?.email || "");
    });
    return () => subscription.unsubscribe();
  }, []);

  // ---------- Usuario del panel: rol y permisos ----------
  // Al iniciar sesión buscamos la fila de `ss_users` del email logueado. Esa fila
  // define qué puede hacer dentro del panel (ver permissions.js + ss_users.sql).
  //
  // Red de seguridad: si la tabla todavía no existe, la consulta falla o el email
  // no está cargado PERO figura en SS_SUPERADMINS, igual entra como superadmin.
  // Sin eso, un error de base dejaría a los dueños fuera de su propio panel.
  const loadMe = useCallback(async (email) => {
    const mail = (email || "").trim().toLowerCase();
    if (!mail) { setMe(null); setMeLoading(false); return null; }
    const fallback = window.SS_SUPERADMINS.includes(mail)
      ? { email: mail, nombre: "", rol: "superadmin", permisos: [], activo: true, _fallback: true }
      : null;
    setMeLoading(true);
    try {
      const { data, error } = await window.sb.from("ss_users").select("*").eq("email", mail).maybeSingle();
      if (error) {
        console.warn("⚠️ No se pudo leer ss_users:", error.message);
        setMe(fallback);
        return fallback;
      }
      const row = data && data.activo ? data : (data ? null : fallback);
      setMe(row);
      return row;
    } catch (err) {
      console.warn("⚠️ Error consultando ss_users:", err?.message || err);
      setMe(fallback);
      return fallback;
    } finally {
      setMeLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!auth || !userEmail) { setMe(null); setUsers([]); setMeLoading(!!auth); return; }
    loadMe(userEmail);
  }, [auth, userEmail, loadMe]);

  // ¿El usuario actual tiene este permiso?
  const can = useCallback((perm) => window.ssEffectivePerms(me).includes(perm), [me]);

  // Lista completa de usuarios (solo la necesita quien gestiona usuarios).
  const reloadUsers = useCallback(async () => {
    const { data, error } = await window.sb.from("ss_users").select("*").order("created_at", { ascending: true });
    if (error) { console.error("❌ Error cargando usuarios:", error.message); return []; }
    const list = data || [];
    setUsers(list);
    return list;
  }, []);

  useEffect(() => {
    if (me && window.ssEffectivePerms(me).includes("usuarios.gestionar")) reloadUsers();
  }, [me, reloadUsers]);

  // Alta de usuario: crea la cuenta en Supabase Auth y su fila de permisos.
  //
  // El signUp se hace con un cliente APARTE (persistSession:false) porque
  // supabase-js reemplaza la sesión activa al registrar a alguien: sin este
  // aislamiento, el admin que crea el usuario quedaría logueado como el nuevo.
  const createUser = useCallback(async ({ email, password, nombre, rol, permisos }) => {
    const mail = (email || "").trim().toLowerCase();
    if (!mail) return { error: "Falta el email." };
    if (!password || password.length < 6) return { error: "La contraseña debe tener al menos 6 caracteres." };

    let authWarning = "";
    try {
      const tmp = supabase.createClient(window.SB_URL, window.SB_KEY, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      });
      const { error } = await tmp.auth.signUp({ email: mail, password });
      if (error) {
        // "already registered" no es un problema: la persona ya tiene cuenta y
        // solo le estamos dando permisos en el panel.
        if (/already|registered|exists/i.test(error.message)) {
          authWarning = "Ya existía una cuenta con ese email: se mantuvo su contraseña actual y solo se asignaron los permisos.";
        } else {
          console.error("❌ Alta de usuario (signUp):", error);
          return { error: explicarErrorAlta(error, "No se pudo crear la cuenta de acceso") };
        }
      }
    } catch (err) {
      console.error("❌ Alta de usuario (signUp):", err);
      return { error: explicarErrorAlta(err, "No se pudo crear la cuenta de acceso") };
    }

    const { error: rowErr } = await window.sb.from("ss_users").upsert({
      email: mail, nombre: nombre || "", rol: rol || "lectura",
      permisos: permisos || [], activo: true,
    });
    if (rowErr) {
      console.error("❌ Alta de usuario (ss_users):", rowErr);
      return { error: explicarErrorAlta(rowErr, "La cuenta de acceso se creó, pero no se pudieron guardar los permisos") };
    }

    await reloadUsers();
    return { ok: true, warning: authWarning };
  }, [reloadUsers]);

  // Cambia rol, permisos, nombre o estado (activo) de un usuario ya existente.
  const updateUser = useCallback(async (email, fields) => {
    const mail = (email || "").trim().toLowerCase();
    const { error } = await window.sb.from("ss_users").update(fields).eq("email", mail);
    if (error) return { error: "No se pudo guardar: " + error.message };
    await reloadUsers();
    // Si me edité a mí mismo, refresco mis propios permisos.
    if (mail === (userEmail || "").toLowerCase()) await loadMe(mail);
    return { ok: true };
  }, [reloadUsers, userEmail, loadMe]);

  // Baja de usuario: borra su fila de permisos, con lo que pierde el acceso al panel.
  const deleteUser = useCallback(async (email) => {
    const mail = (email || "").trim().toLowerCase();
    const { error } = await window.sb.from("ss_users").delete().eq("email", mail);
    if (error) return { error: "No se pudo eliminar: " + error.message };
    await reloadUsers();
    return { ok: true };
  }, [reloadUsers]);

  // Carga inicial de la tienda (catálogo, banners, config, cupones).
  // Es información pública: la lee cualquier visitante.
  useEffect(() => {
    window.sb.from("ss_store").select("*").eq("id", 1).maybeSingle()
      .then(({ data }) => {
        if (data) {
          revRef.current = data.rev ?? 0;
          const prods  = normalizeProducts(data.products?.length ? data.products : window.SS_PRODUCTS);
          const bans   = data.banners?.length  ? data.banners  : window.SS_DEFAULT_BANNERS;
          const cfg    = data.config && Object.keys(data.config).length
                          ? { ...window.SS_DEFAULT_CONFIG, ...data.config }
                          : window.SS_DEFAULT_CONFIG;
          setProductsState(prods);
          setBannersState(bans);
          setConfigState(cfg);
          if (data.discount_codes?.length) setDiscountCodesState(data.discount_codes);
          if (!data.products?.length) {
            // Fila vacía / recién creada: sembramos los datos por defecto por el
            // camino seguro (con control de `rev`), no con un update crudo.
            persistStoreField("products", () => window.SS_PRODUCTS, window.SS_PRODUCTS, { label: "catálogo" });
            persistStoreField("banners",  () => window.SS_DEFAULT_BANNERS, window.SS_DEFAULT_BANNERS, { label: "banners" });
            persistStoreField("config",   () => window.SS_DEFAULT_CONFIG, window.SS_DEFAULT_CONFIG, { label: "configuración" });
          }
        }
      })
      .finally(() => setDbLoading(false));
  }, [persistStoreField]);

  // Mantiene el catálogo al día en TODAS las pestañas / dispositivos abiertos, así
  // nadie termina guardando encima de una copia vieja:
  //   · Realtime de Postgres sobre la fila id=1 (si está habilitado en el proyecto), y
  //   · como respaldo, una relectura al volver el foco / hacerse visible la pestaña.
  useEffect(() => {
    const pull = (row) => {
      if (!row || (row.rev ?? 0) <= revRef.current) return;
      revRef.current = row.rev ?? 0;
      applyStoreRow(row);
    };
    const ch = window.sb
      .channel("ss_store_live")
      .on("postgres_changes",
          { event: "UPDATE", schema: "public", table: "ss_store", filter: "id=eq.1" },
          ({ new: row }) => pull(row))
      .subscribe();
    const refetch = () => {
      if (document.visibilityState === "hidden") return;
      readStoreRow().then(({ data }) => pull(data));
    };
    window.addEventListener("visibilitychange", refetch);
    window.addEventListener("focus", refetch);
    return () => {
      window.sb.removeChannel(ch);
      window.removeEventListener("visibilitychange", refetch);
      window.removeEventListener("focus", refetch);
    };
  }, [applyStoreRow, readStoreRow]);

  // DISPONIBILIDAD: cuántas unidades quedan de cada presentación según el
  // sistema de stock. Lo devuelve la función ss_disponibilidad, que ya viene
  // recortada en 20 (la web sólo necesita saber si queda poco, no el inventario
  // real de la empresa).
  //
  // Si falla —porque todavía no se conectaron los dos sistemas, o porque la
  // presentación no está vinculada a ningún ítem— la tienda funciona igual: sin
  // dato no se muestra ningún aviso y se puede comprar normalmente. Nunca se
  // pierde una venta por un problema de stock.
  const [stock, setStockState] = useState(null);
  useEffect(() => {
    window.sb.rpc("ss_disponibilidad")
      .then(({ data, error }) => {
        if (error) { console.warn("Sin datos de disponibilidad:", error.message); return; }
        const mapa = {};
        for (const fila of data || []) {
          mapa[`${fila.producto_id}/${fila.pres_id}`] = Number(fila.disponible) || 0;
        }
        setStockState(mapa);
      })
      .catch((err) => console.warn("Sin datos de disponibilidad:", err?.message || err));
  }, []);

  // Unidades disponibles de una presentación.
  // null = no lo sabemos (la disponibilidad está apagada, la presentación no
  // está vinculada al inventario, o todavía no cargó): en ese caso no se
  // muestra nada ni se bloquea nada.
  //
  // El interruptor vive en el panel (Configuración → Mostrar disponibilidad en
  // la web) y arranca APAGADO a propósito: mientras el inventario no esté al
  // día, un producto cargado en cero aparecería agotado y se perdería la venta.
  const stockDe = useCallback((productId, presId) => {
    if (!stock || !config?.mostrarStockWeb) return null;
    const v = stock[`${productId}/${presId}`];
    return v === undefined ? null : v;
  }, [stock, config]);

  // Carga de PEDIDOS: contienen datos personales de clientes (nombre, DNI,
  // dirección, teléfono), así que solo se traen cuando hay un admin autenticado.
  // Se re-ejecuta cuando `auth` cambia: al iniciar sesión, se cargan; al cerrarla,
  // se limpian de memoria. Esto permite restringir la lectura de ss_orders a
  // usuarios autenticados en el RLS sin dejar el panel sin datos.
  //
  // Varias computadoras trabajan a la vez, así que la lista se mantiene al día
  // sola: Realtime de Postgres sobre ss_orders (alta, cambio y borrado, venga de
  // otro panel, de la tienda o de una función) y, de respaldo, una relectura
  // completa al volver a la pestaña. `estadoBaseRef` guarda el último estado que
  // la base confirmó para cada pedido: persistOrder lo usa para no pisar un
  // pedido que otra computadora anuló, avanzó o eliminó.
  const estadoBaseRef = useRef(new Map());
  const filaAPedido = (r) => ({ ...(r.data || {}), status: r.status, id: r.id, ts: r.ts });

  // PostgREST devuelve hasta 1000 filas por pedido: se trae de a tandas.
  const leerTodosLosPedidos = useCallback(async () => {
    const TANDA = 1000;
    let todas = [];
    for (let desde = 0; ; desde += TANDA) {
      const { data, error } = await window.sb.from("ss_orders").select("*")
        .order("ts", { ascending: false }).order("id").range(desde, desde + TANDA - 1);
      if (error) throw error;
      todas = todas.concat(data || []);
      if (!data || data.length < TANDA) return todas;
    }
  }, []);

  useEffect(() => {
    if (!auth) { setOrdersState([]); ordersRef.current = []; estadoBaseRef.current = new Map(); return; }
    let vivo = true;
    let ultimaLectura = 0;
    const cargar = () => {
      ultimaLectura = Date.now();
      return leerTodosLosPedidos()
        .then((filas) => {
          if (!vivo) return;
          estadoBaseRef.current = new Map(filas.map((r) => [r.id, r.status]));
          commitOrders(filas.map(filaAPedido));
        })
        .catch((err) => console.error("❌ Error cargando pedidos:", err?.message || err));
    };
    cargar();

    const ch = window.sb
      .channel("ss_orders_live")
      .on("postgres_changes", { event: "*", schema: "public", table: "ss_orders" }, ({ eventType, new: fila, old }) => {
        if (eventType === "DELETE") {
          const id = old?.id;
          if (!id) return;
          estadoBaseRef.current.delete(id);
          commitOrders(ordersRef.current.filter((o) => o.id !== id));
          return;
        }
        if (!fila?.id) return;
        estadoBaseRef.current.set(fila.id, fila.status);
        const pedido = filaAPedido(fila);
        const lista = ordersRef.current;
        commitOrders(lista.some((o) => o.id === fila.id)
          ? lista.map((o) => (o.id === fila.id ? pedido : o))
          : [pedido, ...lista].sort((a, b) => (Number(b.ts) || 0) - (Number(a.ts) || 0)));
      })
      .subscribe();

    // Respaldo por si Realtime se cortó (la PC se suspendió, se cayó la red):
    // al volver a la pestaña se relee todo, como mucho una vez cada 20 s.
    const alVolver = () => {
      if (document.visibilityState === "hidden" || Date.now() - ultimaLectura < 20000) return;
      cargar();
    };
    window.addEventListener("visibilitychange", alVolver);
    window.addEventListener("focus", alVolver);
    return () => {
      vivo = false;
      window.sb.removeChannel(ch);
      window.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("focus", alVolver);
    };
  }, [auth]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- Avisos por mail al cliente (ss_order_emails) ----------
  // Registro de qué se le avisó a cada cliente y cuándo. Se lee para pintar el
  // estado en el panel; escribirlo es potestad exclusiva de la Edge Function
  // (ver supabase/emails_schema.sql): si el navegador pudiera insertar acá,
  // cualquiera podría marcar como avisado un mail que nunca salió.
  const [orderEmails, setOrderEmails] = useState([]);

  const reloadOrderEmails = useCallback(() => {
    if (!auth) { setOrderEmails([]); return Promise.resolve(); }
    return window.sb.from("ss_order_emails")
      .select("order_id, status, to_email, result, error, sent_by, sent_at")
      .order("sent_at", { ascending: false })
      .then(({ data, error }) => {
        if (error) { console.error("❌ Error cargando avisos por mail:", error.message); return; }
        setOrderEmails(data || []);
      })
      .catch((err) => console.error("❌ Error de red cargando avisos por mail:", err?.message || err));
  }, [auth]);

  useEffect(() => { reloadOrderEmails(); }, [reloadOrderEmails]);

  // sendOrderEmail: le pide a la Edge Function que le avise al cliente.
  //
  // Al navegador NO se le confía ni el destinatario ni el cuerpo del mail: solo
  // manda el id del pedido y el estado. Todo lo demás lo resuelve el servidor
  // leyendo la fila real. Devuelve { ok, skipped?, error? } y NUNCA lanza: el
  // aviso es un efecto secundario del cambio de estado y no puede voltearlo.
  const sendOrderEmail = useCallback(async (orderId, status, { tracking = "", force = false } = {}) => {
    try {
      const { data: sess } = await window.sb.auth.getSession();
      const token = sess?.session?.access_token;
      if (!token) return { ok: false, error: "Sesión vencida. Volvé a entrar." };

      const res = await fetch(`${window.SB_URL}/functions/v1/send-order-email`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "apikey": window.SB_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ orderId, status, tracking, force }),
      });
      const out = await res.json().catch(() => ({}));

      if (!res.ok) {
        console.error("❌ Aviso por mail:", out?.error || res.status);
        return { ok: false, error: out?.error || `Error ${res.status}` };
      }
      // Cada envío (y cada omisión) deja fila: recargamos para que el panel lo muestre.
      reloadOrderEmails();
      if (out?.skipped) console.log(`ℹ️ Aviso no enviado (${out.skipped}) para ${orderId}`);
      else console.log("✅ Aviso enviado a", out?.to);
      return { ok: true, skipped: out?.skipped || null, to: out?.to };
    } catch (err) {
      console.error("❌ Error de red enviando el aviso:", err?.message || err);
      return { ok: false, error: err?.message || "Error de red" };
    }
  }, [reloadOrderEmails]);

  // Último aviso registrado para un pedido en un estado dado.
  const emailDe = useCallback(
    (orderId, status) => orderEmails.find((e) => e.order_id === orderId && e.status === status) || null,
    [orderEmails]
  );

  // Setters del catálogo: actualizan el estado local al instante y persisten en
  // ss_store con concurrencia optimista (persistStoreField). Aceptan un updater
  // funcional `fn(prev) => next`; un valor suelto se envuelve. El updater tiene
  // que ser puro y re-ejecutable: se corre una vez sobre el estado fresco del
  // servidor en cada guardado.
  const setProducts = useCallback((updater) => {
    const fn = typeof updater === "function" ? updater : () => updater;
    const base = productsRef.current;
    const next = fn(base);
    productsRef.current = next;               // espejo síncrono para el próximo setter
    setProductsState(next);
    persistStoreField("products", fn, base, { label: "catálogo" });
  }, [persistStoreField]);

  const setBanners = useCallback((updater) => {
    const fn = typeof updater === "function" ? updater : () => updater;
    const base = bannersRef.current;
    const next = fn(base);
    bannersRef.current = next;
    setBannersState(next);
    persistStoreField("banners", fn, base, { label: "banners" });
  }, [persistStoreField]);

  const setConfig = useCallback((updater) => {
    const fn = typeof updater === "function" ? updater : () => updater;
    const base = configRef.current;
    const next = fn(base);
    configRef.current = next;
    setConfigState(next);
    persistStoreField("config", fn, base, { label: "configuración" });
  }, [persistStoreField]);

  // Persiste una fila COMPLETA de pedido en ss_orders (upsert = insert o update).
  // Escribir la fila entera desde el estado local evita releer de la DB y elimina
  // el race SELECT→UPDATE y el clobbering entre guardados. Mantiene la columna
  // `status` y `data.status` siempre sincronizadas.
  // Devuelve una promesa que SIEMPRE resuelve a { ok, error }: quien guarde algo
  // que no se puede perder (una nota de crédito) puede esperarla y recién ahí
  // avisar que salió bien, en vez de asumirlo.
  //
  // Con varias computadoras abiertas, un guardado hecho sobre una copia vieja no
  // puede revivir un pedido: si la base ya no tiene el estado que esta pantalla
  // conocía (otra PC lo anuló o lo avanzó) o el pedido ya no existe (lo
  // eliminaron), NO se escribe; se avisa y la pantalla toma lo que dice la base.
  // Los guardados de un mismo pedido van en fila, para que el segundo no choque
  // con el estado que acaba de escribir el primero.
  const colaPedidosRef = useRef(new Map());
  const persistOrder = (order, opciones = {}) => {
    const previa = colaPedidosRef.current.get(order.id) || Promise.resolve();
    const esta = previa.then(() => escribirPedido(order, opciones));
    colaPedidosRef.current.set(order.id, esta);
    return esta;
  };
  const escribirPedido = (order, { onError, onOk } = {}) => {
    const status = order.status || "nuevo";
    const fila = { id: order.id, ts: order.ts, status, data: { ...order, status } };
    const conocido = estadoBaseRef.current.get(order.id);
    // Un pedido que esta pantalla nunca vio en la base (recién creado acá) se inserta como siempre.
    const escritura = conocido === undefined
      ? window.sb.from("ss_orders").upsert(fila).select("id")
      : (conocido === null
          ? window.sb.from("ss_orders").update(fila).eq("id", order.id).is("status", null)
          : window.sb.from("ss_orders").update(fila).eq("id", order.id).eq("status", conocido)).select("id");
    return escritura
      .then(async ({ data, error }) => {
        if (error) { console.error("❌ Error guardando pedido:", error.message); onError && onError(error); return { ok: false, error }; }
        if (conocido !== undefined && !(data && data.length)) {
          const { data: real } = await window.sb.from("ss_orders").select("*").eq("id", order.id).maybeSingle();
          const motivo = !real
            ? `El pedido ${order.id} fue eliminado desde otra computadora. No se guardó el cambio.`
            : `El pedido ${order.id} cambió desde otra computadora (ahora está "${real.status}"). No se guardó el cambio: revisalo y volvé a hacerlo si corresponde.`;
          if (real) { estadoBaseRef.current.set(real.id, real.status); commitOrders(ordersRef.current.map((o) => (o.id === real.id ? filaAPedido(real) : o))); }
          else { estadoBaseRef.current.delete(order.id); commitOrders(ordersRef.current.filter((o) => o.id !== order.id)); }
          alert("⚠️ " + motivo);
          const error = { message: motivo, conflicto: true };
          onError && onError(error);
          return { ok: false, error };
        }
        estadoBaseRef.current.set(order.id, status);
        console.log("✅ Pedido guardado:", order.id); onOk && onOk(); return { ok: true };
      })
      // Sin este catch, un fallo de red (no un error de Postgrest sino un reject de
      // la promesa — offline, timeout, CORS) no corre el .then de arriba: no hay
      // console.error NI alert, y el cambio queda solo en el estado local/optimista.
      // Así se perdió una nota de crédito: se descargó el PDF (no depende de red) pero
      // el upsert nunca llegó a la base y nadie se enteró.
      .catch((err) => { console.error("❌ Error de red guardando pedido:", err?.message || err); onError && onError(err); return { ok: false, error: err }; });
  };

  // Reemplaza (o inserta) un pedido en el estado local + espejo + backup localStorage.
  const commitOrders = (nextList) => {
    ordersRef.current = nextList;
    setOrdersState(nextList);
    try { localStorage.setItem("ss_orders_backup", JSON.stringify(nextList)); } catch {}
  };

  // addOrder: inserta UN pedido nuevo — guarda en localStorage como backup Y en ss_orders.
  // Usa fetch con `keepalive: true` (INSERT puro, permitido a anon por RLS).
  //
  // POR QUÉ keepalive: el botón de checkout es un <a href="wa.me/…"> que navega a
  // WhatsApp. En mobile, esa navegación CANCELABA el insert normal en vuelo y el pedido
  // se perdía (quedaba solo en el localStorage del teléfono del cliente, nunca llegaba
  // al panel). keepalive le dice al navegador que mantenga viva la petición aunque la
  // página se descargue, garantizando que el pedido llegue a la base.
  // Devuelve una promesa con { ok }: el pago con Mercado Pago necesita saber que
  // el pedido llegó a la base antes de pedir el cobro. `avisar: false` deja el
  // aviso del error a quien llama.
  const addOrder = useCallback((order, { avisar = true } = {}) => {
    const normalized = { ...order, status: order.status || "nuevo" };
    commitOrders([normalized, ...ordersRef.current]);
    const row = { id: normalized.id, ts: normalized.ts, status: normalized.status, data: normalized };
    return fetch(`${window.SB_URL}/rest/v1/ss_orders`, {
      method: "POST",
      keepalive: true,
      headers: {
        "apikey": window.SB_KEY,
        "Authorization": `Bearer ${window.SB_KEY}`,
        "Content-Type": "application/json",
        "Prefer": "return=minimal",
      },
      body: JSON.stringify(row),
    })
      .then((res) => {
        if (res.ok) { console.log("✅ Pedido guardado:", normalized.id); return { ok: true }; }
        console.error("❌ Error guardando pedido:", res.status);
        // El mensaje de la base viaja hasta el checkout (p. ej. "Cupón X: ya fue utilizado").
        return res.json().catch(() => ({})).then((cuerpo) => {
          const error = cuerpo?.message || "";
          if (avisar) alert(error.startsWith("Cupón ") ? "⚠️ " + error : "⚠️ No se pudo guardar el pedido en el servidor. Quedó una copia local. Revisá tu conexión y volvé a intentarlo.");
          return { ok: false, error };
        });
      })
      // Con keepalive la promesa puede rechazar al descargarse la página aunque el
      // servidor SÍ reciba el insert; por eso acá solo logueamos, no alertamos.
      .catch((err) => { console.warn("Aviso: la respuesta del guardado no se pudo confirmar (posible navegación):", err?.message || err); return { ok: false }; });
  }, []);

  // updateOrderStatus: actualiza el estado de un pedido específico (columna + data.status)
  // `avisar`: si además del cambio de estado hay que mandarle el mail al cliente.
  // El aviso sale DESPUÉS de que el guardado confirma, nunca antes: si el pedido
  // no llegó a la base, avisarle al cliente sería mentirle. Y sale sin esperar —
  // el panel no se queda trabado si Brevo tarda.
  const updateOrderStatus = useCallback((id, status, { avisar = true, tracking = "" } = {}) => {
    const base = ordersRef.current.find((o) => o.id === id);
    if (!base) return;
    // Un pedido de prueba (servidor de pruebas) nunca avanza: confirmarlo
    // descontaría stock de verdad. Se borra desde Configuración → Cobros y envíos.
    if (base.prueba && status !== base.status) {
      alert("Este es un pedido de PRUEBA: no se puede cambiar de estado. Borralo desde Configuración → Cobros y envíos → Pedidos de prueba.");
      return;
    }
    const updated = { ...base, status };
    commitOrders(ordersRef.current.map((o) => o.id === id ? updated : o));
    persistOrder(updated, {
      onOk: () => {
        if (avisar) sendOrderEmail(id, status, { tracking });
        // Confirmado a mano (pedido por WhatsApp): mismo envío automático que el
        // pago por Mercado Pago. Retroceder y desanular llegan con avisar=false.
        if (avisar && (status === "confirmado" || status === "preparacion") && !base.andreani?.pedidoId) envioAndreaniAuto(id);
      },
    });
  }, [sendOrderEmail]);

  // Le pide a la función andreani que cree el envío si el interruptor está
  // encendido y el pedido sale por Andreani (lo decide el servidor). Lo que
  // guarda se refleja en pantalla para que el próximo guardado del pedido no lo
  // pise. Nunca lanza: es un efecto secundario del cambio de estado.
  const envioAndreaniAuto = async (id) => {
    try {
      const { data: sess } = await window.sb.auth.getSession();
      const token = sess?.session?.access_token;
      if (!token) return;
      const res = await fetch(`${window.SB_URL}/functions/v1/andreani`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${token}`, "apikey": window.SB_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ accion: "auto", orderId: id }),
      });
      const out = await res.json().catch(() => ({}));
      if (out?.andreani) commitOrders(ordersRef.current.map((o) => o.id === id ? { ...o, andreani: out.andreani } : o));
    } catch (err) {
      console.error("❌ Envío automático Andreani:", err?.message || err);
    }
  };

  // deleteOrder: elimina un pedido específico
  const deleteOrder = useCallback((id) => {
    commitOrders(ordersRef.current.filter((o) => o.id !== id));
    window.sb.from("ss_orders").delete().eq("id", id)
      .then(({ error }) => { if (error) console.error("❌ Error eliminando pedido:", error.message); })
      .catch((err) => console.error("❌ Error de red eliminando pedido:", err?.message || err));
  }, []);

  // updateOrderRemito: guarda los datos del remito dentro del pedido.
  // orderOverrides: campos de nivel superior del pedido (name, dni, total, items, etc.)
  // que se sincronizan para que el dashboard de pedidos refleje las ediciones del remito.
  const updateOrderRemito = useCallback((id, remitoData, orderOverrides = {}) => {
    const base = ordersRef.current.find((o) => o.id === id);
    if (!base) { console.error("❌ Remito: pedido no encontrado en estado local:", id); return; }
    const updated = { ...base, ...orderOverrides, remito: remitoData };
    commitOrders(ordersRef.current.map((o) => o.id === id ? updated : o));
    persistOrder(updated, { onError: (e) => e?.conflicto || alert("⚠️ No se pudo guardar el remito en el servidor. Revisá tu conexión.") });
  }, []);

  // updateCustomerInfo: los clientes no viven en una tabla propia — se derivan de los
  // pedidos. Para "editar un cliente" hay que reescribir sus datos en TODOS sus
  // pedidos; si no, el próximo agrupamiento volvería a mostrar el dato viejo.
  // fields: { name, dni, email, contact, domicilio, city, postalCode, notasCliente }
  const updateCustomerInfo = useCallback((orderIds, fields) => {
    const ids = new Set(orderIds || []);
    if (!ids.size) return;
    const touched = [];
    const next = ordersRef.current.map((o) => {
      if (!ids.has(o.id)) return o;
      const updated = { ...o, ...fields };
      touched.push(updated);
      return updated;
    });
    commitOrders(next);
    let failed = 0;
    touched.forEach((o) => persistOrder(o, { onError: (e) => {
      if (e?.conflicto) return;
      failed++;
      if (failed === 1) alert("⚠️ No se pudieron guardar todos los pedidos del cliente. Revisá tu conexión y reintentá.");
    } }));
  }, []);

  // patchOrder: escribe cualquier campo de nivel superior del pedido (ts, remito,
  // total…). Lo usa la edición de movimientos del historial de cuenta, que puede
  // corregir la FECHA de un pedido — el único dato del pedido que no se toca ni
  // desde el remito ni desde los pagos.
  const patchOrder = useCallback((id, patch) => {
    const base = ordersRef.current.find((o) => o.id === id);
    if (!base) { console.error("❌ patchOrder: pedido no encontrado en estado local:", id); return; }
    const updated = { ...base, ...patch };
    commitOrders(ordersRef.current.map((o) => o.id === id ? updated : o));
    persistOrder(updated, { onError: (e) => e?.conflicto || alert("⚠️ No se pudo guardar el cambio en el servidor. Revisá tu conexión.") });
  }, []);

  // Cambio que ya guardó el servidor (p. ej. la función andreani): solo se refleja en
  // pantalla, sin volver a escribir el pedido.
  const setOrderLocal = useCallback((id, patch) => {
    commitOrders(ordersRef.current.map((o) => o.id === id ? { ...o, ...patch } : o));
  }, []);

  // updateOrderPayments: guarda los datos de pagos (cuenta corriente) dentro del pedido.
  // Devuelve la promesa de persistOrder ({ok, error}): quien registre un cobro puede
  // esperarla y recién ahí avisar que quedó guardado, en vez de asumirlo — un pago que
  // solo vivió en memoria desaparece al recargar y nadie se entera.
  const updateOrderPayments = useCallback((id, paymentData) => {
    // paymentData: { paymentStatus, payments: [{ ts, monto, metodo, comprobante, notas }], adminNotes }
    const base = ordersRef.current.find((o) => o.id === id);
    if (!base) {
      console.error("❌ Pagos: pedido no encontrado en estado local:", id);
      return Promise.resolve({ ok: false, error: { message: "Pedido no encontrado: " + id } });
    }
    const updated = { ...base, ...paymentData };
    commitOrders(ordersRef.current.map((o) => o.id === id ? updated : o));
    return persistOrder(updated, { onError: (e) => e?.conflicto || alert("⚠️ No se pudieron guardar los pagos en el servidor. Revisá tu conexión.") });
  }, []);

  // updateOrderCreditNotes: guarda las notas de crédito emitidas dentro del pedido.
  // creditNotes: [{ id, numero, ts, fecha, lineas: [{ productName, presLabel, qty, unit, monto }],
  //                 monto, aplicado, remanente, saldoAnterior, saldoPosterior, motivo }]
  // `patch` (opcional) escribe en la MISMA operación los campos del pedido que la nota
  // modifica: el pago con metodo "Nota de crédito" (esCredito:true) que descuenta el
  // saldo pendiente de ESTE pedido y el paymentStatus resultante. Va junto para que no
  // queden la nota y su descuento en dos guardados separados.
  // Si la nota supera el saldo, el remanente queda como crédito disponible del cliente
  // y se aplica a otro pedido con "Aplicar crédito" en el panel de control de pagos.
  // Devuelve la promesa del guardado ({ ok, error }) para que el modal espere la
  // confirmación de la base antes de decir "emitida" y cerrarse. Antes esto era
  // fire-and-forget: el PDF se descargaba igual (no depende de la red) y el
  // modal se cerraba a los 1400 ms, así que si el upsert fallaba o tardaba, la
  // nota quedaba SOLO en el estado local y desaparecía al recargar la página.
  const updateOrderCreditNotes = useCallback((id, creditNotes, patch) => {
    const base = ordersRef.current.find((o) => o.id === id);
    if (!base) {
      console.error("❌ Nota de crédito: pedido no encontrado en estado local:", id);
      return Promise.resolve({ ok: false, error: { message: "El pedido no está cargado en el panel." } });
    }
    const updated = { ...base, ...(patch || {}), creditNotes };
    commitOrders(ordersRef.current.map((o) => o.id === id ? updated : o));
    return persistOrder(updated);
  }, []);

  const setDiscountCodes = useCallback((updater) => {
    const fn = typeof updater === "function" ? updater : () => updater;
    const base = discountCodesRef.current;
    const next = fn(base);
    discountCodesRef.current = next;
    setDiscountCodesState(next);
    persistStoreField("discount_codes", fn, base, { label: "códigos de descuento" });
  }, [persistStoreField]);

  const addToCart = useCallback((product, presId, qty = 1) => {
    const presPx = product.presentations.find((p) => p.id === presId);
    const precioPx = priceForClient(presPx, clientType);
    window.MetaPixel?.track("AddToCart", {
      content_type: "product", content_ids: [product.id], content_name: product.name,
      contents: [{ id: product.id, quantity: qty, item_price: precioPx }],
      value: precioPx * qty,
    });
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === product.id && i.presId === presId);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + qty };
        return next;
      }
      const pres = product.presentations.find((p) => p.id === presId);
      return [...prev, {
        productId: product.id,
        productName: product.name,
        productImage: product.image || "",
        presId,
        presLabel: pres?.label || "",
        price: priceForClient(pres, clientType),
        qty,
      }];
    });
  }, [setCart, clientType]);

  const updateQty = useCallback((productId, presId, delta) => {
    setCart((prev) => prev
      .map((i) => i.productId === productId && i.presId === presId ? { ...i, qty: Math.max(0, i.qty + delta) } : i)
      .filter((i) => i.qty > 0)
    );
  }, [setCart]);

  const removeItem = useCallback((productId, presId) => {
    setCart((prev) => prev.filter((i) => !(i.productId === productId && i.presId === presId)));
  }, [setCart]);

  const clearCart = useCallback(() => setCart([]), [setCart]);

  return {
    products, setProducts,
    banners, setBanners,
    config, setConfig,
    cart, setCart, addToCart, updateQty, removeItem, clearCart,
    clientType, clientReg, setClientType, resetClientType,
    ctModal, openClientType, closeClientType,
    stock, stockDe,
    shipTo, setShipping,
    orders, addOrder, updateOrderStatus, deleteOrder, updateOrderRemito, updateOrderPayments, updateOrderCreditNotes, patchOrder, setOrderLocal,
    orderEmails, sendOrderEmail, emailDe, reloadOrderEmails,
    updateCustomerInfo,
    discountCodes, setDiscountCodes,
    auth, userEmail,
    me, meLoading, can, users, reloadUsers, createUser, updateUser, deleteUser,
    dbLoading,
  };
}

// =====================================================================
// HEADER / NAV
// =====================================================================
function Header({ store, currentRoute, onCartOpen, onSearchOpen }) {
  const itemCount = store.cart.reduce((s, i) => s + i.qty, 0);
  const isAt = (path) => currentRoute === path;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Cerrar menú al cambiar de ruta
  useEffect(() => { setMobileMenuOpen(false); }, [currentRoute]);

  // Hongos y Sinérgicos salieron del nav: ya viven dentro del catálogo. En su
  // lugar entran los dos atajos comerciales (perfiles de compra y los pasos del
  // pedido). El Catálogo PDF y el acceso al panel también salieron de acá: el
  // PDF vive ahora en la portada del catálogo y en el footer, y el panel sólo
  // en el footer, porque confundían a quien entra a comprar.
  const navLinks = (
    <>
      <a href="#"             className={isAt("home")    ? "active" : ""} onClick={() => setMobileMenuOpen(false)}>Inicio</a>
      <a href="#catalogo"     className={isAt("catalogo")? "active" : ""} onClick={() => setMobileMenuOpen(false)}>Catálogo</a>
      <a href="#beneficios"   onClick={() => setMobileMenuOpen(false)}>Beneficios</a>
      <a href="#como-comprar" onClick={() => setMobileMenuOpen(false)}>Cómo comprar</a>
      <a href="#filosofia"    onClick={() => setMobileMenuOpen(false)}>Filosofía</a>
    </>
  );

  return (
    <React.Fragment>
      <div className="announcement">
        Envíos a todo el país<span className="dot"></span>{store.config.mercadoPagoActivo ? "Pagá online con Mercado Pago" : "Pedidos por WhatsApp"}<span className="dot"></span>Mendoza · Argentina
      </div>
      <header className="header">
        <div className="container">
          <div className="header-inner">
            <a href="#" className="header-logo" aria-label="Somos Setas — Inicio">
              <img src="assets/isotipo.png" alt="Somos Setas" className="header-logo-img"/>
            </a>
            <nav className={"header-nav" + (mobileMenuOpen ? " is-open" : "")}>
              {navLinks}
              <button className="mobile-nav-close icon-btn" aria-label="Cerrar menú" onClick={() => setMobileMenuOpen(false)}>
                <Icon.close width="20" height="20"/>
              </button>
            </nav>
            {mobileMenuOpen && <div className="mobile-nav-overlay" onClick={() => setMobileMenuOpen(false)}/>}
            <div className="header-actions">
              {/* Antes era un ícono suelto de 18px y los clientes no lo encontraban
                  (pedido de Frani, 26-09-2026): ahora se ve como un campo de
                  búsqueda, con borde, fondo blanco y la palabra "Buscar". */}
              <button className="search-pill" aria-label="Buscar productos" onClick={onSearchOpen}>
                <Icon.search width="18" height="18" strokeWidth="2.2"/>
                <span className="search-pill-label">Buscar<span className="search-pill-more"> productos</span></span>
              </button>
              <button className="cart-pill" onClick={onCartOpen}>
                <Icon.bag width="16" height="16"/>
                <span className="cart-label">Carrito</span> <span className="count">({itemCount})</span>
              </button>
              <button className="hamburger icon-btn" aria-label="Menú" onClick={() => setMobileMenuOpen(true)}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" width="22" height="22">
                  <path d="M3 6h18M3 12h18M3 18h18"/>
                </svg>
              </button>
            </div>
          </div>
        </div>
      </header>
    </React.Fragment>
  );
}

// =====================================================================
// SEARCH MODAL
// =====================================================================
function SearchModal({ open, store, onClose }) {
  const [query, setQuery] = useState("");
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  useEffect(() => {
    const handler = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  const q = searchNormalize(query.trim());
  // Resultados a nivel PRESENTACIÓN: cada presentación del producto es una fila
  // propia, así el cliente ve directo "Tremella — Polvo", "Tremella — Cápsulas", etc.
  // La búsqueda ignora tildes: "capsulas" encuentra "Cápsulas".
  const results = q.length < 2 ? [] : store.products
    .filter(enTienda)
    .filter((p) => {
      const cat = window.SS_CATEGORIES.find((c) => c.id === p.category);
      return (
        searchNormalize(p.name).includes(q) ||
        searchNormalize(p.tagline).includes(q) ||
        searchNormalize(p.description).includes(q) ||
        searchNormalize(cat?.name).includes(q) ||
        presVisibles(p).some((pr) => searchNormalize(pr.label).includes(q))
      );
    })
    .flatMap((p) => {
      const cat = window.SS_CATEGORIES.find((c) => c.id === p.category);
      return presVisibles(p).map((pr) => ({
        product: p, pres: pr, catName: cat?.name || "",
      }));
    })
    .slice(0, 40);

  if (!open) return null;

  return (
    <div className="search-overlay" onClick={onClose}>
      <div className="search-box" onClick={(e) => e.stopPropagation()}>
        <div className="search-input-row">
          <Icon.search width="18" height="18" style={{flexShrink: 0, color: "var(--ink-3)"}}/>
          <input
            ref={inputRef}
            type="text"
            placeholder="Buscar productos…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="search-input"
          />
          <button className="icon-btn" onClick={onClose}><Icon.close width="18" height="18"/></button>
        </div>
        {q.length >= 2 ? (
          <div className="search-results">
            {results.length === 0 ? (
              <div className="search-empty">Sin resultados para "<strong>{query}</strong>"</div>
            ) : results.map(({ product: p, pres: pr, catName }) => (
              <a key={p.id + "::" + pr.id} href={`#producto/${p.id}/${pr.id}`} className="search-result-item" onClick={onClose}>
                <div className={"search-result-img" + (p.image ? "" : " empty")}>
                  {p.image && <img src={p.image} alt={p.name}/>}
                </div>
                <div className="search-result-info">
                  <div className="search-result-name">{p.name} — {pr.label}</div>
                  <div className="search-result-meta">{catName}{priceForClient(pr, store.clientType) ? ` · ${fmtPrice(priceForClient(pr, store.clientType))}` : ""}</div>
                </div>
                <Icon.arrow width="16" height="16" style={{color: "var(--ink-3)", flexShrink: 0}}/>
              </a>
            ))}
          </div>
        ) : (
          <div className="search-hint">Escribí al menos 2 caracteres para buscar</div>
        )}
      </div>
    </div>
  );
}

// =====================================================================
// BANNER CAROUSEL
// =====================================================================
function BannerCarousel({ banners }) {
  const active = banners.filter((b) => b.active);
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    if (active.length <= 1) return;
    const t = setInterval(() => setIdx((i) => (i + 1) % active.length), 6000);
    return () => clearInterval(t);
  }, [active.length]);
  if (!active.length) return null;
  const go = (d) => setIdx((i) => (i + d + active.length) % active.length);

  return (
    <section className="banner" aria-label="Promociones">
      {active.map((b, i) => {
        const bgImage = b.gallery?.[0] || b.image || "";
        // Banner "solo imagen": sin textos ni botón, toda la imagen es el link.
        if (b.soloImagen && bgImage) {
          return (
            <a
              key={b.id}
              href={b.ctaHref || "#catalogo"}
              className={"banner-slide banner-slide--img" + (i === idx ? " is-active" : "")}
              style={{ background: b.bg }}
              aria-label={b.title || "Ver promoción"}
              tabIndex={i === idx ? 0 : -1}
            >
              <picture>
                {b.imageMobile && <source media="(max-width: 720px)" srcSet={b.imageMobile}/>}
                <img src={bgImage} alt={b.title || ""} className="banner-img-full"/>
              </picture>
            </a>
          );
        }
        const video = parseVideoUrl(b.video);
        return (
          <div
            key={b.id}
            className={"banner-slide" + (i === idx ? " is-active" : "")}
            style={{ background: b.bg, color: b.fg }}
          >
            {/* Fondo: video o imagen */}
            {video ? (
              video.type === "direct"
                ? <video src={video.url} autoPlay muted loop playsInline className="banner-bg-video"/>
                : <iframe src={video.embed} className="banner-bg-video" frameBorder="0"
                    allow="autoplay; muted" title="Banner video"/>
            ) : bgImage ? (
              <img src={bgImage} alt="" style={{
                position: "absolute", inset: 0, width: "100%", height: "100%",
                objectFit: "cover", opacity: 0.35, pointerEvents: "none",
              }}/>
            ) : null}

            <div className="banner-slide-content">
              <span className="eyebrow" style={{color: b.fg}}>{b.eyebrow}</span>
              <h1>{b.title}</h1>
              <p>{b.subtitle}</p>
              <a href={b.ctaHref} className="banner-cta">
                {b.ctaLabel}
                <Icon.arrow width="14" height="14"/>
              </a>
            </div>
          </div>
        );
      })}
      {active.length > 1 && (
        <React.Fragment>
          <button className="banner-arrow left" onClick={() => go(-1)} aria-label="Anterior"><Icon.arrowL width="18" height="18" stroke="white"/></button>
          <button className="banner-arrow right" onClick={() => go(1)} aria-label="Siguiente"><Icon.arrow width="18" height="18" stroke="white"/></button>
          <div className="banner-dots">
            {active.map((_, i) => (
              <button key={i} className={"banner-dot" + (i === idx ? " is-active" : "")} onClick={() => setIdx(i)} aria-label={`Slide ${i+1}`}/>
            ))}
          </div>
        </React.Fragment>
      )}
    </section>
  );
}

// =====================================================================
// PRODUCT CARD
// =====================================================================
function ProductCard({ product, onQuickAdd, store }) {
  const presentaciones = presVisibles(product);
  const minPrice = Math.min(...presentaciones.map((p) => priceForClient(p, store?.clientType)));
  const cat = window.SS_CATEGORIES.find((c) => c.id === product.category)?.name;
  // Agotado = TODAS las presentaciones vinculadas al inventario están en cero.
  // Si de alguna no sabemos nada, no se marca nada: ante la duda, se vende.
  const disponibles = store
    ? presentaciones.map((p) => store.stockDe(product.id, p.id))
    : [];
  const agotado =
    disponibles.length > 0 &&
    disponibles.every((d) => d === 0);
  return (
    <a href={`#producto/${product.id}`} className={"card" + (agotado ? " is-out" : "")}>
      <div className={"card-img" + (product.image ? "" : " empty")} data-label="Producto">
        {product.image && <img src={product.image} alt={product.name}/>}
        {agotado && <span className="card-badge is-out">Sin stock</span>}
        {!agotado && product.promoted && <span className="card-badge is-promo">Promo</span>}
        {!agotado && !product.promoted && product.featured && <span className="card-badge">Destacado</span>}
        {!agotado && (
          <div className="card-quick">
            <button onClick={(e) => { e.preventDefault(); onQuickAdd && onQuickAdd(product); }}>
              + Agregar
            </button>
          </div>
        )}
      </div>
      <div className="card-cat">{cat}</div>
      <h3 className="card-title">{product.name}</h3>
      {product.scientific && <div className="card-sub">{product.scientific}</div>}
      <div className="card-price"><small>Desde </small>{fmtPrice(minPrice)}</div>
      {store && pctWhatsapp(store.config) > 0 && (
        <div className="precio-wa">Encargando a través de WhatsApp: <b>{fmtPrice(precioWhatsapp(minPrice, pctWhatsapp(store.config)))}</b></div>
      )}
    </a>
  );
}

// =====================================================================
// HOMEPAGE
// =====================================================================
function HomePage({ store, onQuickAdd }) {
  // Destacados: los productos marcados a mano en el panel, como maximo 5. Si
  // alguna vez quedan marcados de mas, la home igual muestra solo los primeros.
  const featured = store.products.filter((p) => p.featured && enTienda(p)).slice(0, 5);
  const hongos = store.products.filter((p) => p.category === "hongos" && enTienda(p)).slice(0, 8);

  // Cambiar de perfil desde la home, con la misma lógica que el modal / la barra:
  // si el perfil pide registro y todavía no hay datos, se abre el modal en ese paso.
  const pickTier = (id) => {
    if (store.clientType === id) return;
    const t = clientTypeInfo(id);
    if (t.needsReg && !store.clientReg) { store.openClientType(id); return; }
    store.setClientType(id);
  };

  return (
    <main>
      <BannerCarousel banners={store.banners}/>

      {/* Pricing tiers */}
      <section className="section tiers-section" id="beneficios">
        <div className="container">
          <div className="section-header">
            <div>
              <span className="eyebrow">Cómo querés comprar</span>
              <h2>Perfiles de compra</h2>
            </div>
            <a href="#catalogo" className="section-link">Ir al catálogo →</a>
          </div>
          <div className="tiers-grid">
            {CLIENT_TYPES.map((t) => {
              const isCurrent = store.clientType === t.id;
              // Cada perfil trae su propio color base; el CSS los define por clase.
              const variant = " is-" + t.id;
              const badge = isCurrent ? "Tu perfil ✓"
                : t.id === "mayorista" ? "Más popular"
                : t.id === "distribuidor" ? "Mejor precio" : null;
              return (
                <div key={t.id} className={"tier-card" + variant + (isCurrent ? " is-current" : "")}>
                  {badge && <div className={"tier-card-badge" + (isCurrent ? " is-current" : "")}>{badge}</div>}
                  <h3 className="tier-card-title">{t.label}</h3>
                  <p className="tier-card-sub">{t.tagline}</p>
                  <ul className="tier-card-perks">
                    <li>✔ <strong>{minPedidoLabel(t.id)}</strong></li>
                    <li>✔ <strong>{descuentoLabel(t.id)}</strong></li>
                    {t.id !== "minorista" && <li>✔ <strong>Envío gratis</strong> a sucursal Andreani</li>}
                    {t.id === "distribuidor" && <li>✔ <strong>Envío gratis</strong> a domicilio también</li>}
                  </ul>
                  <button className="tier-card-cta" onClick={() => pickTier(t.id)} disabled={isCurrent}>
                    {isCurrent ? "Perfil activo"
                      : t.needsReg && !store.clientReg ? "Elegir y registrarme →"
                      : "Elegir este perfil →"}
                  </button>
                </div>
              );
            })}
          </div>
          <p className="tiers-note">
            Envío gratis a sucursal Andreani desde {fmtPrice(envioDe(store.config).gratisSucursalDesde)} en cualquier perfil. Los descuentos se aplican sobre la lista minorista.
          </p>
        </div>
      </section>

      <div className="container">
        <nav className="cat-strip">
          {window.SS_CATEGORIES.map((c, i) => (
            <a key={c.id} href={`#catalogo/${c.slug}`}>
              <span className="num">0{i+1}</span>
              <span className="nm">{c.name}</span>
            </a>
          ))}
        </nav>
      </div>

      {/* Featured */}
      <section className="section">
        <div className="container">
          <div className="section-header">
            <div>
              <span className="eyebrow">Selección de la casa</span>
              <h2>Destacados</h2>
            </div>
            <a href="#catalogo" className="section-link">Ver todo el catálogo →</a>
          </div>
          <div className={"grid " + (featured.length === 5 ? "grid-5" : "grid-4")}>
            {featured.map((p) => <ProductCard key={p.id} product={p} onQuickAdd={onQuickAdd} store={store}/>)}
          </div>
        </div>
      </section>

      {/* Philosophy */}
      <section className="philo" id="filosofia">
        <img src="assets/local-somos-setas.jpg" alt="Local Somos Setas" className="philo-bg-img"/>
        <div className="container" style={{position:"relative", zIndex:1}}>
          <div className="philo-grid">
            <blockquote>
              <span className="philo-line">Somos <em>el bosque en una gota.</em></span>
              <span className="philo-line">Somos ciencia de vanguardia.</span>
              <span className="philo-line">Somos equilibrio sistémico.</span>
              <span className="philo-line">Somos evolución.</span>
              <span className="philo-line">Somos pureza.</span>
              <span className="philo-line"><em>Somos Setas.</em></span>
            </blockquote>
            <div className="philo-side">
              <span className="eyebrow">Nuestra filosofía</span>
              <p>Trabajamos con hongos adaptógenos: sustancias naturales que ayudan al cuerpo a adaptarse y hacer frente a las afecciones de la salud. Ancestralmente utilizados para mejorar la calidad de vida.</p>
              <p>Nuestros extractos provienen de una tecnología de vanguardia: cavitación molecular por ultrasonido. Una mayor cantidad de moléculas bioactivas, extractos más sanos, más seguros y con menor impacto ambiental.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Hongos */}
      <section className="section">
        <div className="container">
          <div className="section-header">
            <div>
              <span className="eyebrow">Línea principal</span>
              <h2>Hongos Adaptógenos</h2>
            </div>
            <a href="#catalogo/hongos" className="section-link">Ver todos →</a>
          </div>
          <div className="grid grid-4">
            {hongos.map((p) => <ProductCard key={p.id} product={p} onQuickAdd={onQuickAdd} store={store}/>)}
          </div>
        </div>
      </section>

      {/* Facts */}
      <section>
        <div className="container">
          <div className="facts">
            <div className="fact"><h4>Ratio 10:1</h4><p>Extracciones concentradas: 10 g de materia para 1 g de extracto.</p></div>
            <div className="fact"><h4>Cavitación</h4><p>Tecnología por ultrasonido: más moléculas bioactivas disponibles.</p></div>
            <div className="fact"><h4>Sin Azúcar</h4><p>Formulaciones sin azúcares añadidos, para una alimentación consciente y saludable.</p></div>
            <div className="fact"><h4>Mendoza</h4><p>Producido en Godoy Cruz, Mendoza. Envíos a todo el país.</p></div>
          </div>
        </div>
      </section>


      {/* How to buy */}
      <section className="section" id="como-comprar">
        <div className="container">
          <div className="section-header">
            <div>
              <span className="eyebrow">Cómo comprar</span>
              <h2>{store.config.mercadoPagoActivo ? "Comprá en tres pasos" : "Tu pedido por WhatsApp"}</h2>
            </div>
          </div>
          {/* Con el cobro encendido se paga en la tienda; apagado, el pedido se
              coordina por WhatsApp como antes. Los textos siguen al interruptor. */}
          <div className="steps">
            <div className="step">
              <div className="num">01 / Elegí</div>
              <h3>Armá tu carrito</h3>
              <p>Navegá el catálogo, leé los beneficios de cada producto y agregá las presentaciones que necesites.</p>
            </div>
            {store.config.mercadoPagoActivo ? (
              <div className="step">
                <div className="num">02 / Pagá</div>
                <h3>Pagá online</h3>
                <p>Completá tus datos, elegí el envío y pagá con Mercado Pago de forma segura. Si preferís, también podés enviarnos el pedido por WhatsApp.</p>
              </div>
            ) : (
              <div className="step">
                <div className="num">02 / Coordiná</div>
                <h3>Confirmá por WhatsApp</h3>
                <p>Al finalizar, tu pedido se arma como mensaje y se envía a nuestro WhatsApp para coordinar pago y envío.</p>
              </div>
            )}
            <div className="step">
              <div className="num">03 / Recibí</div>
              <h3>Envíos a todo el país</h3>
              <p>{store.config.mercadoPagoActivo
                ? "Despachamos a todo el país y te avisamos por mail cada paso del pedido. En Mendoza también podés retirarlo o recibirlo según tu zona."
                : "Despachamos a todo el país. En Mendoza coordinamos retiro o entrega según tu zona."}</p>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

// =====================================================================
// CATALOG PAGE
// =====================================================================
function CatalogPage({ store, onQuickAdd, slug: catSlug }) {
  const currentCat = window.SS_CATEGORIES.find((c) => c.slug === catSlug);
  const [filter, setFilter] = useState(catSlug || "all");

  useEffect(() => { setFilter(catSlug || "all"); }, [catSlug]);

  const products = useMemo(() => {
    return store.products.filter((p) => {
      if (!enTienda(p)) return false;
      if (filter === "all") return true;
      // Compatibilidad con IDs antiguos almacenados en Supabase
      if (filter === "suplementos") return ["suplementos", "capsulas", "polvos"].includes(p.category);
      return p.category === filter;
    });
  }, [filter, store.products]);

  return (
    <main>
      <div className="cat-head">
        <div className="container">
          <span className="eyebrow">Catálogo 2026</span>
          <h1>{currentCat ? currentCat.name : "Todo el catálogo"}</h1>
          <p>
            {currentCat
              ? "Explorá los beneficios, presentaciones y modo de consumo de cada producto."
              : "Hongos adaptógenos, sinérgicos, aceites comestibles, suplementos y raíces/plantas."}
          </p>
          <a href={CATALOG_PDF_URL} download={CATALOG_PDF_NAME} className="cat-head-pdf">
            <Icon.download width="15" height="15"/>
            <span>Descargar catálogo en PDF</span>
          </a>
        </div>
      </div>

      <div className="container">
        <div className="cat-toolbar">
          <div className="chip-row">
            <a href="#catalogo" className={"chip" + (filter === "all" ? " is-active" : "")}>Todos</a>
            {window.SS_CATEGORIES.map((c) => (
              <a key={c.id} href={`#catalogo/${c.slug}`} className={"chip" + (filter === c.id ? " is-active" : "")}>{c.name}</a>
            ))}
          </div>
          <span className="mono" style={{fontSize: 12, color: "var(--ink-3)"}}>{products.length} productos</span>
        </div>
        <div className="grid grid-4" style={{paddingBottom: 88}}>
          {products.map((p) => <ProductCard key={p.id} product={p} onQuickAdd={onQuickAdd} store={store}/>)}
        </div>
      </div>
    </main>
  );
}

// =====================================================================
// PRODUCT DETAIL
// =====================================================================
function ProductDetailPage({ store, productId, initialPres }) {
  // Sin ninguna presentación a la vista no hay nada para comprar: no existe.
  const product = store.products.find((p) => p.id === productId && presVisibles(p).length > 0);
  const [selections, setSelections] = useState({});
  const [added, setAdded] = useState(false);
  const [mediaIdx, setMediaIdx] = useState(0);

  // Al entrar (o cambiar de producto/presentación): si venimos desde el buscador
  // con una presentación en la URL y existe en el producto, la dejamos ya marcada.
  useEffect(() => {
    setMediaIdx(0);
    const prod = store.products.find((p) => p.id === productId);
    if (initialPres && presVisibles(prod).some((pr) => pr.id === initialPres)) {
      setSelections({ [initialPres]: 1 });
    } else {
      setSelections({});
    }
  }, [productId, initialPres]);

  // Meta Pixel: una vista por producto (no por cada re-render ni recarga del catálogo).
  const productoVisto = !!product;
  useEffect(() => {
    if (!product) return;
    const precios = presVisibles(product).map((p) => priceForClient(p, store.clientType)).filter((n) => n > 0);
    window.MetaPixel?.track("ViewContent", {
      content_type: "product", content_ids: [product.id], content_name: product.name,
      content_category: product.category, value: precios.length ? Math.min(...precios) : undefined,
    });
  }, [productId, productoVisto]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!product) {
    return (
      <main className="container" style={{padding: "80px 0", textAlign: "center"}}>
        <h2 className="display" style={{fontSize: 48}}>Producto no encontrado</h2>
        <a href="#catalogo" className="section-link" style={{marginTop: 24, display: "inline-block"}}>Volver al catálogo</a>
      </main>
    );
  }

  // Construir lista de medios: imágenes de galería + video al final
  const gallery = product.gallery?.length ? product.gallery : (product.image ? [product.image] : []);
  const video = parseVideoUrl(product.video);
  const mediaItems = [
    ...gallery.map((url) => ({ type: "image", url })),
    ...(video ? [{ type: "video", video }] : []),
  ];
  const currentMedia = mediaItems[mediaIdx] || null;

  const cat = window.SS_CATEGORIES.find((c) => c.id === product.category);
  const total = Object.entries(selections).reduce((sum, [pid, qty]) => {
    const pres = product.presentations.find((p) => p.id === pid);
    return sum + priceForClient(pres, store.clientType) * qty;
  }, 0);
  const hasSelections = Object.keys(selections).length > 0;

  const togglePres = (pid) => {
    if (store.stockDe(product.id, pid) === 0) return;  // agotada: no se puede elegir
    setSelections((prev) => {
      if (prev[pid]) { const n = {...prev}; delete n[pid]; return n; }
      return {...prev, [pid]: 1};
    });
  };
  const changeQty = (pid, delta) => {
    // No se deja pedir más de lo que hay. Si no sabemos cuánto hay (presentación
    // sin vincular al inventario), no se limita nada.
    const disponible = store.stockDe(product.id, pid);
    setSelections((prev) => {
      let next = Math.max(1, (prev[pid] || 1) + delta);
      if (disponible !== null && disponible > 0) next = Math.min(next, disponible);
      return {...prev, [pid]: next};
    });
  };
  const handleAdd = () => {
    Object.entries(selections).forEach(([pid, qty]) => store.addToCart(product, pid, qty));
    setAdded(true);
    setTimeout(() => { setAdded(false); setSelections({}); }, 1800);
  };

  return (
    <main className="pd">
      <div className="container">
        <div className="breadcrumb">
          <a href="#">Inicio</a>
          <span className="sep">/</span>
          <a href={`#catalogo/${cat?.slug}`}>{cat?.name}</a>
          <span className="sep">/</span>
          {product.name}
        </div>

        <div className="pd-grid">
          {/* Galería de medios */}
          <div className="pd-media">
            <div className={"pd-img" + (!currentMedia ? " empty" : "")} data-label={`Foto · ${product.name}`}>
              {currentMedia?.type === "image" && (
                <img src={currentMedia.url} alt={product.name}/>
              )}
              {currentMedia?.type === "video" && (
                currentMedia.video.type === "direct"
                  ? <video src={currentMedia.video.url} controls playsInline style={{width:"100%",height:"100%",objectFit:"cover"}}/>
                  : <iframe src={currentMedia.video.embed} frameBorder="0" allow="autoplay; fullscreen"
                      allowFullScreen style={{width:"100%",height:"100%",border:"none"}} title="Video del producto"/>
              )}
              {!currentMedia && <span style={{color:"var(--ink-3)",fontSize:12}}>Sin imagen</span>}

              {/* Flechas de navegación */}
              {mediaItems.length > 1 && (
                <React.Fragment>
                  <button
                    className="pd-arrow pd-arrow-left"
                    onClick={() => setMediaIdx((i) => (i - 1 + mediaItems.length) % mediaItems.length)}
                    aria-label="Anterior"
                  >
                    <Icon.arrowL width="18" height="18"/>
                  </button>
                  <button
                    className="pd-arrow pd-arrow-right"
                    onClick={() => setMediaIdx((i) => (i + 1) % mediaItems.length)}
                    aria-label="Siguiente"
                  >
                    <Icon.arrow width="18" height="18"/>
                  </button>
                  <div className="pd-dots">
                    {mediaItems.map((_, i) => (
                      <button key={i} className={"pd-dot" + (i === mediaIdx ? " is-active" : "")} onClick={() => setMediaIdx(i)} aria-label={`Media ${i+1}`}/>
                    ))}
                  </div>
                </React.Fragment>
              )}
            </div>
            {/* Miniaturas cuando hay más de un medio */}
            {mediaItems.length > 1 && (
              <div className="pd-thumbs">
                {mediaItems.map((item, i) => (
                  <button
                    key={i}
                    className={"pd-thumb" + (i === mediaIdx ? " is-active" : "")}
                    onClick={() => setMediaIdx(i)}
                    aria-label={item.type === "video" ? "Ver video" : `Foto ${i + 1}`}
                  >
                    {item.type === "video"
                      ? <span className="pd-thumb-play">▶</span>
                      : <img src={item.url} alt=""/>}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <h1 className="pd-title">{product.name}</h1>
            {product.scientific && <div className="pd-sci">{product.scientific}</div>}
            <div className="pd-tag">{product.tagline}</div>
            <p className="pd-desc">{product.description}</p>

            <div className="pd-section">
              <h3>Beneficios principales</h3>
              <ul className="pd-benefits">
                {product.benefits.map((b, i) => (
                  <li key={i}><span className="b-num">{String(i+1).padStart(2, "0")}</span><span>{b}</span></li>
                ))}
              </ul>
            </div>

            <div className="pd-section">
              <h3>Presentaciones disponibles</h3>
              <div className="pres-list">
                {presVisibles(product).map((p) => {
                  const selected = !!selections[p.id];
                  // Cuántas quedan según el sistema de stock. null = no lo
                  // sabemos: la presentación se comporta como siempre.
                  const disponible = store.stockDe(product.id, p.id);
                  const agotada = disponible === 0;
                  const quedanPocas = disponible !== null && disponible > 0 && disponible <= AVISO_POCO_STOCK;
                  return (
                    <div key={p.id}
                         className={"pres-row" + (selected ? " is-selected" : "") + (agotada ? " is-out" : "")}
                         onClick={() => togglePres(p.id)}
                         style={{cursor: agotada ? "default" : "pointer"}}>
                      <span className="checkbox">{selected ? "✓" : ""}</span>
                      <span className="pres-label">
                        {p.label}
                        {agotada && <span className="pres-stock is-out">Sin stock</span>}
                        {quedanPocas && (
                          <span className="pres-stock">
                            {disponible === 1 ? "Última unidad" : `Últimas ${disponible} unidades`}
                          </span>
                        )}
                      </span>
                      {selected && (
                        <div className="pres-qty" onClick={(e) => e.stopPropagation()}>
                          <button onClick={() => changeQty(p.id, -1)}>−</button>
                          <span>{selections[p.id]}</span>
                          <button onClick={() => changeQty(p.id, 1)}>+</button>
                        </div>
                      )}
                      <span className="pres-price">
                        {isWholesaleClient(store.clientType) && p.priceMayorista && p.priceMayorista !== p.price && (
                          <span className="pres-price-was">{fmtPrice(p.price)}</span>
                        )}
                        {fmtPrice(priceForClient(p, store.clientType))}
                        {pctWhatsapp(store.config) > 0 && (
                          <span className="precio-wa">Encargando a través de WhatsApp: <b>{fmtPrice(precioWhatsapp(priceForClient(p, store.clientType), pctWhatsapp(store.config)))}</b></span>
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="qty-row">
                <button
                  className={"btn-add" + (added ? " is-added" : "") + (!hasSelections ? " is-disabled" : "")}
                  onClick={handleAdd} disabled={!hasSelections}
                >
                  {added ? "✓ Agregado al carrito"
                    : hasSelections ? <>Agregar — {fmtPrice(total)}</>
                    : "Seleccioná una presentación"}
                </button>
              </div>
            </div>

            <div className="pd-section">
              <h3>Modo de consumo</h3>
              <p style={{margin: 0, fontSize: 14, color: "var(--ink-2)", lineHeight: 1.6}}>
                Se recomienda siempre seguir las instrucciones del envase. <strong>Importante:</strong> personas con enfermedades autoinmunes (lupus, artritis, esclerosis múltiple), hipertiroidismo, problemas de tiroides, embarazadas o en lactancia, y quienes toman sedantes, antidepresivos o medicamentos para la presión/diabetes deben solicitar asesoría médica.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Productos similares */}
      {(() => {
        const similar = store.products.filter((p) => enTienda(p) && p.id !== product.id && p.category === product.category).slice(0, 5);
        if (!similar.length) return null;
        return (
          <div className="container" style={{paddingTop: 0, paddingBottom: 48}}>
            <div className="section-header" style={{marginBottom: 20}}>
              <div>
                <span className="eyebrow">Del mismo tipo</span>
                <h3 style={{margin: 0}}>Productos similares</h3>
              </div>
            </div>
            <div className="grid grid-4">
              {similar.map((p) => <ProductCard key={p.id} product={p} store={store}/>)}
            </div>
          </div>
        );
      })()}
    </main>
  );
}

// =====================================================================
// CART DRAWER
// =====================================================================
// Los montos de envío salen de la config (envioDe / ENVIO_DEFAULT, arriba).
function CartDrawer({ open, store, onClose, onCheckout }) {
  const [codeInput, setCodeInput] = useState("");
  const [appliedCode, setAppliedCode] = useState(null);
  const [codeError, setCodeError] = useState("");
  const [deliveryType, setDeliveryType] = useState("sucursal"); // "sucursal" | "domicilio" | "local"

  const applyCode = () => {
    setCodeError("");
    const raw = codeInput.trim().toUpperCase();
    if (!raw) return;
    const dc = (store.discountCodes || []).find((c) => c.code.toUpperCase() === raw);
    const motivo = motivoCuponInvalido(dc, subtotal, null, { clientType: store.clientType, config: store.config });
    if (motivo) { setCodeError(motivo); return; }
    setAppliedCode(dc);
    setCodeInput("");
  };

  const removeCode = () => { setAppliedCode(null); setCodeError(""); setCodeInput(""); };

  const subtotal = store.cart.reduce((s, i) => s + i.price * i.qty, 0);
  // La cuenta del pedido sale de precios.js: la misma que rehace el servidor
  // antes de cobrar por Mercado Pago.
  // El cupón se revisa en cada cambio, con su versión al día: si el carrito
  // cruza al descuento por monto, si cambia el perfil o si el código se usó en
  // otro pedido, queda en pausa con el motivo a la vista.
  const cuponAlDia = appliedCode ? ((store.discountCodes || []).find((c) => c.id === appliedCode.id) || appliedCode) : null;
  const cuponMotivo = cuponAlDia ? motivoCuponInvalido(cuponAlDia, subtotal, null, { clientType: store.clientType, config: store.config }) : null;
  const cuponValido = cuponAlDia && !cuponMotivo ? cuponAlDia : null;
  const calc = calcularPedido({
    subtotal, clientType: store.clientType, cupon: cuponValido,
    entregaTipo: deliveryType, zonaId: store.shipTo.zona, config: store.config,
  });
  const { envio, tier, tierDiscAmt, couponDiscAmt, couponFreeShipping, isFreeSucursal, isFreeDomicilio, zona, shippingCost, total } = calc;
  const zonasLista = useZonaPorCP(store.shipTo.cp, envio.zonas, store.shipTo.zona, (z) => store.setShipping({ zona: z }));
  const pctWA = cuponExclusivo(cuponValido) ? 0 : pctWhatsapp(store.config);
  const discountAmt = tierDiscAmt;
  const nextThreshold = tier.next ? tier.next.threshold : null;
  const progress = nextThreshold ? Math.min(subtotal / nextThreshold, 1) : 1;
  const remaining = nextThreshold ? nextThreshold - subtotal : 0;

  // Mínimo a pagar según el perfil mayorista/distribuidor elegido. Si el pedido
  // no lo alcanza se bloquea el checkout y se ofrece cambiar de modo de compra o
  // cancelar el pedido (vaciar el carrito).
  const { minPedido, belowMin } = calc;
  const faltaMin = Math.max(minPedido - subtotal, 0);
  const cancelarPedido = () => { store.clearCart(); onClose(); };

  return (
    <React.Fragment>
      <div className={"cart-overlay" + (open ? " is-open" : "")} onClick={onClose}></div>
      <aside className={"cart-drawer" + (open ? " is-open" : "")}>
        <div className="cart-head">
          <h3>Tu carrito</h3>
          <button className="icon-btn" onClick={onClose}><Icon.close width="18" height="18"/></button>
        </div>

        {store.cart.length === 0 ? (
          <div className="cart-empty">
            <h4>Tu carrito está vacío</h4>
            <p>{store.config.mercadoPagoActivo ? "Explorá el catálogo y agregá productos para armar tu pedido." : "Explorá el catálogo y agregá productos para coordinar tu pedido por WhatsApp."}</p>
            <a href="#catalogo" className="btn-primary" onClick={onClose} style={{marginTop: 16}}>Ir al catálogo</a>
          </div>
        ) : (
          <React.Fragment>
            <div className="cart-body">
              {store.cart.map((item) => {
                // Imagen: guardada en el item (nuevos) o buscada en productos (items viejos del localStorage)
                const imgSrc = item.productImage || store.products.find((p) => p.id === item.productId)?.image || "";
                return (
                <div key={item.productId + item.presId} className="cart-item">
                  <div className="cart-item-img">
                    {imgSrc
                      ? <img src={imgSrc} alt={item.productName}/>
                      : null}
                  </div>
                  <div className="cart-item-info">
                    <h4>{item.productName}</h4>
                    <div className="pres">{item.presLabel}</div>
                    <div className="qty-mini">
                      <button onClick={() => store.updateQty(item.productId, item.presId, -1)}>−</button>
                      <span className="v">{item.qty}</span>
                      <button onClick={() => store.updateQty(item.productId, item.presId, 1)}>+</button>
                    </div>
                  </div>
                  <div>
                    <div className="cart-item-price">{fmtPrice(item.price * item.qty)}</div>
                    <button className="cart-item-remove" onClick={() => store.removeItem(item.productId, item.presId)}>Quitar</button>
                  </div>
                </div>
                );
              })}
            </div>
            <div className="cart-foot">
              {/* Tier progress indicator */}
              {isWholesaleClient(store.clientType) ? (
                belowMin ? (
                  <div className="cart-min-alert" role="alert">
                    <p className="cart-min-alert-msg">
                      No llegás al mínimo de compra {clientTypeInfo(store.clientType)?.label}.
                      {" "}Te faltan <strong>{fmtPrice(faltaMin)}</strong> para el mínimo de{" "}
                      <strong>{fmtPrice(minPedido)}</strong>.
                    </p>
                    <p className="cart-min-alert-sub">
                      Sumá más productos, cambiá el modo de compra o cancelá el pedido.
                    </p>
                    <div className="cart-min-alert-actions">
                      <button className="cart-min-alert-btn is-primary" onClick={() => store.openClientType("choose")}>
                        Cambiar modo de compra
                      </button>
                      <button className="cart-min-alert-btn" onClick={cancelarPedido}>
                        Cancelar pedido
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="tier-reached">
                    🏷 Estás viendo precios de {clientTypeInfo(store.clientType)?.label} — ya aplicados en cada producto
                  </div>
                )
              ) : tier.next ? (
                <div className="tier-progress">
                  <div className="tier-progress-bar">
                    <div className="tier-progress-fill" style={{width: `${progress * 100}%`}}></div>
                  </div>
                  <p className="tier-progress-msg">
                    Te faltan <strong>{fmtPrice(remaining)}</strong> para {tier.next.label}
                  </p>
                </div>
              ) : (
                <div className="tier-reached">
                  🏆 Precio Distribuidor activo — 40% de descuento + envío gratis
                </div>
              )}

              {/* Campo de código de descuento */}
              <div className="coupon-row">
                {appliedCode ? (
                  <div className="coupon-applied">
                    <span>🏷 <strong>{appliedCode.code}</strong> {cuponMotivo ? <em>— {cuponMotivo}</em> : "aplicado"}</span>
                    <button onClick={removeCode} className="coupon-remove">Quitar</button>
                  </div>
                ) : (
                  <div className="coupon-input-row">
                    <input
                      type="text" value={codeInput}
                      onChange={(e) => { setCodeInput(e.target.value.toUpperCase()); setCodeError(""); }}
                      onKeyDown={(e) => e.key === "Enter" && applyCode()}
                      placeholder="Código de descuento"
                      className="coupon-input"
                    />
                    <button className="coupon-btn" onClick={applyCode}>Aplicar</button>
                  </div>
                )}
                {codeError && <p className="coupon-error">{codeError}</p>}
              </div>

              <div className="cart-row" style={{fontSize: 13, color: "var(--ink-3)"}}>
                <span>Subtotal</span>
                <span className="mono">{fmtPrice(subtotal)}</span>
              </div>
              {tier.discount > 0 && (
                <div className="cart-row" style={{fontSize: 13, color: "#2a9d5c", fontWeight: 600}}>
                  <span>Descuento {tier.name} ({Math.round(tier.discount * 100)}%)</span>
                  <span className="mono">− {fmtPrice(tierDiscAmt)}</span>
                </div>
              )}
              {couponDiscAmt > 0 && (
                <div className="cart-row" style={{fontSize: 13, color: "#2a9d5c", fontWeight: 600}}>
                  <span>Cupón {appliedCode.code} ({appliedCode.type === "fixed" ? fmtPrice(appliedCode.value) : `${appliedCode.value}%`})</span>
                  <span className="mono">− {fmtPrice(couponDiscAmt)}</span>
                </div>
              )}
              {/* Toggle de tipo de envío */}
              <div className="shipping-toggle-block">
                <div className="shipping-toggle-label">
                  <img src="assets/andreani.png" alt="Andreani" className="andreani-logo"/>
                  <span>Tipo de envío</span>
                </div>
                <div className="shipping-opts">
                  <button
                    className={"shipping-opt" + (deliveryType === "sucursal" ? " is-active" : "")}
                    onClick={() => setDeliveryType("sucursal")}
                  >
                    <span className="shipping-opt-title">Sucursal Andreani</span>
                    <span className="shipping-opt-price">
                      {isFreeSucursal ? "✓ Gratis" : fmtPrice(envio.costoSucursal)}
                    </span>
                  </button>
                  <button
                    className={"shipping-opt" + (deliveryType === "domicilio" ? " is-active" : "")}
                    onClick={() => setDeliveryType("domicilio")}
                  >
                    <span className="shipping-opt-title">A domicilio</span>
                    <span className="shipping-opt-price">
                      {isFreeDomicilio ? "✓ Gratis" : (store.shipTo.zona ? fmtPrice(zona.costo) : "Según zona")}
                    </span>
                  </button>
                  <button
                    className={"shipping-opt" + (deliveryType === "local" ? " is-active" : "")}
                    onClick={() => setDeliveryType("local")}
                  >
                    <span className="shipping-opt-title">Retiro en local</span>
                    <span className="shipping-opt-price">✓ Gratis</span>
                  </button>
                </div>
                {deliveryType === "domicilio" && !isFreeDomicilio && (
                  <div className="shipping-zona-row">
                    <input type="text" inputMode="numeric" value={store.shipTo.cp} aria-label="Código postal"
                      onChange={(e) => store.setShipping({ cp: e.target.value })}
                      placeholder="CP" maxLength={8} autoComplete="postal-code"/>
                    <select value={store.shipTo.zona} aria-label="Zona de envío" onChange={(e) => store.setShipping({ zona: e.target.value })}>
                      <option value="">{zonasLista !== envio.zonas ? "Tu CP abarca varias zonas: elegí" : "Elegí tu localidad"}</option>
                      {zonasLista.map((z) => <option key={z.id} value={z.id}>{z.label}</option>)}
                    </select>
                  </div>
                )}
                <p className="shipping-zona-nota">El costo de envío puede variar según la zona de destino.</p>
              </div>
              <div className="cart-row total">
                <span>Total</span>
                <span className="val">{fmtPrice(total)}</span>
              </div>
              {pctWA > 0 && (
                <div className="precio-wa precio-wa--total">Encargando a través de WhatsApp: <b>{fmtPrice(total - descuentoWhatsapp(calc.afterTier - couponDiscAmt, pctWA))}</b></div>
              )}
              <button className="btn-checkout" disabled={belowMin}
                onClick={() => { if (belowMin) return; onCheckout({ appliedCode, couponDiscAmt, couponFreeShipping, deliveryType, shippingCost, zona: zona.id, zonaLabel: zona.label, total }); }}>
                <Icon.bag width="20" height="20"/>
                {belowMin ? "Falta llegar al mínimo" : "Finalizar compra"}
              </button>
            </div>
          </React.Fragment>
        )}
      </aside>
    </React.Fragment>
  );
}

// =====================================================================
// ZONA DE ENVÍO SEGÚN EL CÓDIGO POSTAL
// =====================================================================
// Cada vez que cambia el CP elige la zona sola, con los CP cargados en cada zona
// (Descuentos → Envíos). Si el CP abarca varias zonas deja elegir solo entre
// esas; si ninguna lo tiene, es "Resto de la provincia / país". La clienta
// siempre puede cambiarla a mano. Devuelve las zonas a mostrar en la lista.
function useZonaPorCP(cp, zonas, zonaActual, setZona) {
  const coinciden = useMemo(() => zonasPorCP(cp, zonas), [cp, zonas]);
  useEffect(() => {
    if (!coinciden) return;
    if (coinciden.length === 0) setZona("otra");
    // Varias: queda la elegida si es una de esas; si no, la primera (la principal del CP).
    else if (!coinciden.some((z) => z.id === zonaActual)) setZona(coinciden[0].id);
  }, [cp]); // eslint-disable-line react-hooks/exhaustive-deps
  return coinciden && coinciden.length > 1 ? coinciden : zonas;
}

// =====================================================================
// SELECTOR DE SUCURSAL ANDREANI
// =====================================================================
// Con el CP de la clienta sugiere la sucursal que Andreani le asigna y ofrece
// las más cercanas. Si Andreani no responde, avisa y deja seguir: la sucursal
// se coordina por WhatsApp (onEstado("error")), nunca se bloquea la venta.
function SelectorSucursal({ cp, value, onChange, onEstado }) {
  const [estado, setEstado] = useState("idle"); // idle | cargando | ok | error | cp-invalido | cp-inexistente
  const [lista, setLista] = useState([]);
  const [sugeridaId, setSugeridaId] = useState(null);
  const [verMas, setVerMas] = useState(false);
  const [reintento, setReintento] = useState(0);

  useEffect(() => {
    const api = window.AndreaniSucursales;
    const c = api && api.cp4(cp);
    if (!api || !c) { setEstado(String(cp || "").trim() ? "cp-invalido" : "idle"); setLista([]); onChange(null); return; }
    let vivo = true;
    setEstado("cargando");
    // Espera a que termine de escribir el CP antes de consultar.
    const t = setTimeout(() => {
      api.paraCP(c, 6).then((r) => {
        if (!vivo) return;
        setEstado(r.estado);
        setLista(r.sucursales);
        setSugeridaId(r.sugeridaId);
        setVerMas(false);
        // Conserva la elegida si sigue en la lista; si no, propone la sugerida.
        const sigue = value && r.sucursales.find((s) => s.id === value.id);
        onChange(sigue || r.sucursales[0] || null);
      }).catch(() => { if (vivo) { setEstado("error"); setLista([]); onChange(null); } });
    }, 400);
    return () => { vivo = false; clearTimeout(t); };
  }, [cp, reintento]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { onEstado && onEstado(estado); }, [estado]); // eslint-disable-line react-hooks/exhaustive-deps

  if (estado === "idle") return <p className="suc-nota">Completá el código postal y te mostramos las sucursales más cercanas.</p>;
  if (estado === "cp-invalido") return null; // el campo de CP ya muestra el error
  if (estado === "cp-inexistente") return <p className="suc-nota suc-nota--error">Andreani no reconoce ese código postal. Revisalo.</p>;
  if (estado === "cargando") return <p className="suc-nota">Buscando sucursales…</p>;
  if (estado === "error") return (
    <p className="suc-nota">
      No pudimos consultar las sucursales de Andreani. Podés seguir igual: la coordinamos por WhatsApp.{" "}
      <button type="button" className="suc-link" onClick={() => setReintento((n) => n + 1)}>Reintentar</button>
    </p>
  );

  const visibles = verMas ? lista : lista.slice(0, 3);
  return (
    <div className="suc-list" role="radiogroup" aria-label="Sucursal Andreani">
      {visibles.map((s) => {
        const activa = value && value.id === s.id;
        return (
          <button type="button" key={s.id} role="radio" aria-checked={!!activa}
            className={"suc-opt" + (activa ? " is-active" : "")} onClick={() => onChange(s)}>
            <span className="suc-radio" aria-hidden="true"></span>
            <span className="suc-body">
              <span className="suc-nombre">
                {s.nombre}
                {s.id === sugeridaId && <span className="suc-badge">Sugerida para tu CP</span>}
              </span>
              <span className="suc-dir">{[s.calle, s.localidad, s.provincia].filter(Boolean).join(", ")}</span>
              {s.horario && <span className="suc-horario">{s.horario}</span>}
            </span>
          </button>
        );
      })}
      {lista.length > 3 && (
        <button type="button" className="suc-link" onClick={() => setVerMas((v) => !v)}>
          {verMas ? "Ver menos" : `Ver ${lista.length - 3} sucursales más`}
        </button>
      )}
    </div>
  );
}

// =====================================================================
// WHATSAPP CHECKOUT MODAL
// =====================================================================
function WhatsAppCheckout({ open, store, onClose, cartSummary }) {
  const [name, setName] = useState("");
  const [dni, setDni] = useState("");
  const [email, setEmail] = useState("");
  const [calle, setCalle] = useState("");
  const [numero, setNumero] = useState("");
  const [pisoDepto, setPisoDepto] = useState("");
  const [city, setCity] = useState("");
  const [provincia, setProvincia] = useState("Mendoza");
  const [postalCode, setPostalCode] = useState("");
  const [contactType, setContactType] = useState("whatsapp");
  const [contact, setContact] = useState("");
  const [telefonoEnvio, setTelefonoEnvio] = useState("");
  const [notes, setNotes] = useState("");
  const [sucursal, setSucursal] = useState(null);
  const [sucursalEstado, setSucursalEstado] = useState("idle");
  const [pagando, setPagando] = useState(false);
  const [errorPago, setErrorPago] = useState("");
  // Si el cobro falla después de guardar el pedido, reintentar usa el mismo
  // pedido en vez de crear otro.
  const pedidoMpRef = useRef(null);
  const [medioPago, setMedioPago] = useState("");
  // Pedido por transferencia ya guardado: el modal pasa a mostrar los datos.
  const [pedidoTransferencia, setPedidoTransferencia] = useState(null);
  // Pago con tarjeta en la misma tienda: { pedido, publicKey, total, email }.
  const [pagoTarjeta, setPagoTarjeta] = useState(null);
  // Se enciende desde el panel (Configuración) cuando las funciones de cobro
  // están deployadas; apagado, el checkout es el de siempre por WhatsApp.
  const mpActivo = !!store.config.mercadoPagoActivo;
  const mediosVisibles = mediosDisponibles(store.config, mpActivo);
  const datosTransferencia = {
    alias: store.config.transferAlias || "ECOANDINO",
    cbu: store.config.transferCbu || "", titular: store.config.transferTitular || "", banco: store.config.transferBanco || "",
  };
  const domicilio = armarDomicilio({ calle, numero, pisoDepto });

  // Trae el CP que la clienta ya cargó en el carrito, sin pisar lo que haya escrito acá.
  useEffect(() => {
    if (!open) return;
    if (!postalCode && store.shipTo.cp) setPostalCode(store.shipTo.cp);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const subtotal = store.cart.reduce((s, i) => s + i.price * i.qty, 0);
  const tier = isWholesaleClient(store.clientType)
    ? { id: store.clientType, name: null, discount: 0, freeShipping: false, freeToBranch: true, next: null }
    : getPricingTier(subtotal, envioDe(store.config).gratisSucursalDesde);
  const tierDiscAmt = Math.round(subtotal * tier.discount);
  const afterTier = subtotal - tierDiscAmt;

  const clientInfo = clientTypeInfo(store.clientType);
  const reg = store.clientReg;

  // Datos del código aplicado que vienen del carrito
  const appliedCode    = cartSummary?.appliedCode    || null;
  const couponDiscAmt  = cartSummary?.couponDiscAmt  || 0;
  const couponFreeShip = cartSummary?.couponFreeShipping || false;
  const deliveryType   = cartSummary?.deliveryType   || "sucursal";
  const shippingCost   = cartSummary?.shippingCost   || 0;
  const zonaLabel      = cartSummary?.zonaLabel      || "";
  const freeShipping   = tier.freeShipping || couponFreeShip;
  const total          = cartSummary?.total ?? (afterTier - couponDiscAmt);
  // Pedido por WhatsApp: sin comisión de Mercado Pago, con descuento sobre los
  // productos. Vale SOLO para el botón de WhatsApp; "Realizar pedido" (Mercado
  // Pago o transferencia) cobra el total de lista, que es el que verifica el servidor.
  const pctWA   = pctWhatsapp(store.config);
  const descWA  = descuentoWhatsapp(afterTier - couponDiscAmt, pctWA);
  const totalWA = total - descWA;
  const pctWATxt = pctWA.toLocaleString("es-AR", { maximumFractionDigits: 2 });

  const contactLabel = { whatsapp: "WhatsApp", telefono: "Teléfono", email: "Email", instagram: "Instagram" }[contactType];
  // Andreani necesita un teléfono del destinatario. Si la clienta eligió que la
  // contactemos por WhatsApp o teléfono, ese número sirve; si eligió email o
  // Instagram, se lo pedimos aparte (solo cuando el pedido se despacha).
  const contactoEsTelefono = contactType === "whatsapp" || contactType === "telefono";
  const despacha = seDespachaPorAndreani(deliveryType);
  const telefono = contactoEsTelefono ? contact : telefonoEnvio;

  // El mensaje armado para enviar por WhatsApp (paraWhatsapp=true, con el
  // descuento) o para acompañar el comprobante de una transferencia (total de lista).
  const armarMensaje = (paraWhatsapp) => {
    const lines = [
      "*🍄 Pedido — SOMOS SETAS*",
      "",
      clientInfo ? `*Tipo de cliente:* ${clientInfo.label}` : null,
      isWholesaleClient(store.clientType) && reg
        ? `*Registro ${clientInfo.label}:* ${reg.nombre || "—"} · ${reg.negocio || "—"} · ${reg.telefono || "—"} · ${reg.email || "—"}${reg.localidad ? " · " + reg.localidad : ""}`
        : null,
      `*Cliente:* ${name || "—"}`,
      `*DNI:* ${dni || "—"}`,
      `*Email:* ${email || "—"}`,
      `*Domicilio:* ${domicilio || "—"}`,
      `*Localidad:* ${[city, provincia].filter(Boolean).join(", ") || "—"}`,
      postalCode ? `*Código postal:* ${postalCode}` : null,
      despacha && !contactoEsTelefono && telefonoEnvio ? `*Teléfono para el envío:* ${telefonoEnvio}` : null,
      `*Entrega:* ${deliveryType === "local" ? "Retiro en local" : deliveryType === "domicilio" ? "A domicilio"
        : sucursal ? `Retiro en sucursal Andreani ${window.AndreaniSucursales.texto(sucursal)}` : "Retiro en sucursal Andreani (a coordinar)"}`,
      `*Contacto (${contactLabel}):* ${contact || "—"}`,
      // Por WhatsApp el pago se coordina en el chat: un medio de Mercado Pago
      // elegido en el formulario no corresponde a un pedido sin comisión.
      medioPago && (!paraWhatsapp || !cobraPorMP(medioPago)) ? `*Medio de pago:* ${medioLabel(medioPago)}` : null,
      "",
      "*Productos:*",
      ...store.cart.map((i) => `• ${i.qty}× ${i.productName} — ${i.presLabel}  (${fmtPrice(i.price * i.qty)})`),
      "",
      `*Subtotal:* ${fmtPrice(subtotal)}`,
    ].filter((l) => l !== null);
    if (tierDiscAmt > 0) lines.push(`*Descuento ${tier.name} (${Math.round(tier.discount * 100)}%):* − ${fmtPrice(tierDiscAmt)}`);
    if (couponDiscAmt > 0) lines.push(`*Cupón ${appliedCode?.code}:* − ${fmtPrice(couponDiscAmt)}`);
    if (paraWhatsapp && descWA > 0) lines.push(`*Descuento por encargar por WhatsApp (${pctWATxt}%):* − ${fmtPrice(descWA)}`);
    const zonaSufijo = deliveryType === "domicilio" && zonaLabel ? ` (${zonaLabel})` : "";
    const shippingLabel = shippingCost === 0
      ? `Gratis ✓${zonaSufijo}`
      : deliveryType === "domicilio"
        ? `A domicilio${zonaSufijo} — ${fmtPrice(shippingCost)}`
        : `Sucursal Andreani — ${fmtPrice(shippingCost)}`;
    lines.push(`*Envío:* ${shippingLabel}`);
    lines.push(`*TOTAL:* ${fmtPrice(paraWhatsapp ? totalWA : total)}`);
    if (notes.trim()) lines.push("", `*Notas:* ${notes}`);
    lines.push("", "_Pedido generado desde la web somossetas.com.ar_");
    return lines.join("\n");
  };
  const message = armarMensaje(true);

  if (!open) return null;

  const contactPlaceholder = {
    whatsapp: "Ej. +54 261 555-0000",
    telefono: "Ej. +54 261 555-0000",
    email: "Ej. nombre@email.com",
    instagram: "Ej. @usuario",
  }[contactType];

  // El CP y el teléfono solo son obligatorios si el pedido sale por Andreani; para
  // retirar en el local alcanza con lo de siempre.
  const cpMal  = postalCode.trim() !== "" && !cpValido(postalCode);
  const telMal = telefono.trim() !== "" && !telefonoValido(telefono);
  const canSend = name.trim() && dni.trim() && email.trim() && calle.trim() && numero.trim()
    && city.trim() && provincia && contact.trim() && !cpMal
    && (!despacha || (cpValido(postalCode) && telefonoValido(telefono)))
    // A sucursal hay que elegir una, salvo que Andreani no haya respondido: ahí
    // se deja seguir y la sucursal se coordina por WhatsApp.
    && (deliveryType !== "sucursal" || !!sucursal || sucursalEstado === "error");

  // URL de WhatsApp — se calcula en cada render con el mensaje actual.
  const waUrl = `https://wa.me/${store.config.whatsapp}?text=${encodeURIComponent(message)}`;

  // El botón es un <a href={waUrl}>: la apertura de WhatsApp la hace el navegador
  // de forma nativa (acción directa del usuario), evitando que los bloqueadores de
  // pop-ups móviles la cancelen — que era la causa de pedidos que no llegaban a WhatsApp.
  // El pedido tal como se guarda, para WhatsApp o para Mercado Pago.
  const armarPedido = (extra = {}) => ({
      id: "ORD-" + Date.now().toString(36).toUpperCase() + "-" + Math.random().toString(36).slice(2, 6).toUpperCase(),
      ts: Date.now(),
      name, dni, email, domicilio, city, postalCode: postalCode.trim(),
      calle: calle.trim(), numero: numero.trim(), pisoDepto: pisoDepto.trim(), provincia,
      telefono: despacha || contactoEsTelefono ? telefono.trim() : "",
      clientType: store.clientType || null,
      clientReg: isWholesaleClient(store.clientType) ? (store.clientReg || null) : null,
      entregaTipo: deliveryType, zonaEnvio: zonaLabel, zonaId: cartSummary?.zona || "",
      sucursalAndreani: deliveryType === "sucursal" && sucursal ? window.AndreaniSucursales.paraPedido(sucursal) : null,
      contact: `${contactLabel}: ${contact}`, notes,
      // Cada ítem se lleva el peso y las medidas de su presentación al momento de
      // comprar: si después se corrige el catálogo, el bulto ya despachado no cambia.
      items: store.cart.map((i) => ({ ...i, ...bultoDe(store.products, i.productId, i.presId) })),
      subtotal, tierDiscAmt, tierName: tier.name,
      couponCode: appliedCode?.code || null, couponDiscAmt,
      shippingCost,
      total,
      status: "nuevo",
      ...extra,
  });

  const sumarUsoCupon = () => {
    if (!appliedCode) return;
    window.sb.rpc("increment_coupon_use", { p_code: appliedCode.code })
      .then(({ error }) => { if (error) console.error("Error incrementando uso de cupón:", error.message); });
  };

  // Pagar con Mercado Pago: se guarda el pedido, el servidor recalcula el total
  // y crea el cobro, y la clienta sigue en el checkout de Mercado Pago. Cuando
  // el pago se acredita, mp-webhook lo registra en el pedido y lo confirma.
  const pagarConMP = async (medio) => {
    if (!canSend || pagando) return;
    setPagando(true); setErrorPago("");
    let pedido = pedidoMpRef.current;
    // Si cambió de medio después de un intento fallido, es otro pedido.
    if (pedido && pedido.pagoMetodo !== medio) pedido = null;
    if (!pedido) {
      pedido = armarPedido({ pagoMetodo: medio, payments: [], paymentStatus: "pendiente" });
      const { ok } = await store.addOrder(pedido, { avisar: false });
      if (!ok) { setErrorPago("No pudimos guardar el pedido. Revisá tu conexión y volvé a intentar."); setPagando(false); return; }
      pedidoMpRef.current = pedido;
    }
    // Tarjeta: si hay Public Key cargada, se paga acá mismo con el formulario de
    // Mercado Pago embebido. Si no, sigue como los demás medios (checkout de MP).
    if (medio === "tarjeta") {
      const prep = await window.sb.functions.invoke("mp-crear-pago", { body: { accion: "tarjeta-preparar", orderId: pedido.id } });
      if (prep.error) {
        let msg = "No pudimos conectar con Mercado Pago. Probá de nuevo o finalizá por WhatsApp.";
        try { const j = await prep.error?.context?.json(); if (j?.error) msg = j.error; } catch {}
        setErrorPago(msg); setPagando(false); return;
      }
      if (prep.data?.publicKey) {
        setPagoTarjeta({ pedido, publicKey: prep.data.publicKey, total: prep.data.total, email: prep.data.email || email });
        setPagando(false);
        return;
      }
    }
    const { data, error } = await window.sb.functions.invoke("mp-crear-pago", { body: { orderId: pedido.id } });
    if (error || !data?.url) {
      let msg = "No pudimos conectar con Mercado Pago. Probá de nuevo o finalizá por WhatsApp.";
      try { const j = await error?.context?.json(); if (j?.error) msg = j.error; } catch {}
      setErrorPago(msg); setPagando(false); return;
    }
    // Meta Pixel: la compra se cuenta cuando Mercado Pago la devuelve aprobada
    // (PagoResultado); acá se guarda lo necesario para armar ese evento.
    window.MetaPixel?.track("AddPaymentInfo", { ...pixelContenidos(pedido.items), value: pedido.total }, { eventID: pedido.id + "-pago" });
    try { localStorage.setItem("ss_pixel_mp", JSON.stringify({ id: pedido.id, value: pedido.total, ...pixelContenidos(pedido.items) })); } catch {}
    // El cupón se cuenta recién ahora: el servidor lo valida antes de cobrar, y
    // contarlo antes podía dejarlo "sin usos" para el mismo pedido.
    sumarUsoCupon();
    store.clearCart();
    window.location.href = data.url;
  };

  // Transferencia: se guarda el pedido y se muestran los datos para transferir.
  // El cobro se confirma a mano en Control de pagos cuando llega el comprobante.
  const pedirConTransferencia = async () => {
    if (!canSend || pagando) return;
    setPagando(true); setErrorPago("");
    const pedido = armarPedido({ pagoMetodo: "transferencia", payments: [], paymentStatus: "pendiente" });
    const { ok } = await store.addOrder(pedido, { avisar: false });
    setPagando(false);
    if (!ok) { setErrorPago("No pudimos guardar el pedido. Revisá tu conexión y volvé a intentar."); return; }
    sumarUsoCupon();
    // Meta Pixel: como el pedido por WhatsApp, cuenta como compra al realizarlo.
    window.MetaPixel?.identificar({ email, telefono: telefono || (contactoEsTelefono ? contact : "") });
    window.MetaPixel?.track("Purchase", { ...pixelContenidos(pedido.items), value: pedido.total }, { eventID: pedido.id });
    store.clearCart();
    setPedidoTransferencia({ id: pedido.id, total: pedido.total, mensaje: armarMensaje(false) });
  };

  const realizarPedido = () => {
    if (!medioPago) return;
    if (medioPago === "transferencia") pedirConTransferencia();
    else pagarConMP(medioPago);
  };

  // Lo llama el formulario de tarjeta. Aprobado o en proceso: la clienta vuelve
  // a la tienda con el mismo cartel que cuando paga en Mercado Pago. Rechazado:
  // se tira el error para que el formulario deje probar con otra tarjeta.
  const pagarTarjeta = async (form) => {
    const pedido = pagoTarjeta.pedido;
    const { data, error } = await window.sb.functions.invoke("mp-crear-pago", {
      body: { accion: "tarjeta-pagar", orderId: pedido.id, tarjeta: form },
    });
    if (error) {
      let msg = "No pudimos procesar la tarjeta. Probá de nuevo o elegí otro medio.";
      try { const j = await error?.context?.json(); if (j?.error) msg = j.error; } catch {}
      throw new Error(msg);
    }
    if (data.estado === "rejected" || data.estado === "cancelled") throw new Error(motivoRechazo(data.detalle));
    const estado = data.estado === "approved" ? "approved" : "in_process";
    try { localStorage.setItem("ss_pixel_mp", JSON.stringify({ id: pedido.id, value: pedido.total, ...pixelContenidos(pedido.items) })); } catch {}
    sumarUsoCupon();
    store.clearCart();
    window.location.href = `${window.location.pathname}?pago=${encodeURIComponent(pedido.id)}&status=${estado}`;
  };

  const cerrarTransferencia = () => { setPedidoTransferencia(null); setMedioPago(""); onClose(); };

  const handleSendClick = (e) => {
    if (!canSend) { e.preventDefault(); return; }
    // 1. Guardar el pedido SIEMPRE (independiente de si WhatsApp abre o no)
    // Pedido por WhatsApp: total con el descuento y marcado como tal. El medio
    // de pago queda vacío si se había elegido uno de Mercado Pago, así el panel no
    // lo muestra como un cobro online pendiente (y el servidor tampoco lo cobraría:
    // su total no es el de lista).
    const pedido = armarPedido({
      pagoMetodo: medioPago && !cobraPorMP(medioPago) ? medioPago : "",
      canal: "whatsapp",
      whatsappPct: pctWA, whatsappDescAmt: descWA, totalSinWhatsapp: total,
      total: totalWA,
    });
    store.addOrder(pedido);
    // Meta Pixel: el pedido enviado por WhatsApp cuenta como compra (el pago se
    // coordina después). El eventID es el número de pedido del panel.
    window.MetaPixel?.identificar({ email, telefono: telefono || (contactoEsTelefono ? contact : "") });
    window.MetaPixel?.track("Purchase", { ...pixelContenidos(pedido.items), value: pedido.total }, { eventID: pedido.id });
    // 2. Incrementar contador de usos del cupón de forma ATÓMICA en el servidor.
    //    Antes se reescribía todo el array de cupones desde el navegador del cliente,
    //    lo que (a) fallaba en silencio por RLS y (b) permitía que dos compras
    //    simultáneas se pisaran. La RPC hace usedCount = usedCount + 1 del lado del
    //    servidor, sin importar cuántas compras ocurran a la vez.
    sumarUsoCupon();
    // 3. Limpiar carrito y cerrar el modal DESPUÉS de que el navegador inicie la
    //    navegación al link (target=_blank). Se difiere para no interferir con la apertura.
    setTimeout(() => { store.clearCart(); onClose(); }, 250);
  };

  if (pagoTarjeta) {
    return (
      <div className="modal-overlay">
        <div className="modal modal-tarjeta" onClick={(e) => e.stopPropagation()}>
          <div className="modal-head">
            <h3>Pagá con tarjeta</h3>
            <button className="icon-btn" onClick={() => setPagoTarjeta(null)} aria-label="Volver"><Icon.close width="18" height="18"/></button>
          </div>
          <div className="modal-body">
            <div className="tarjeta-resumen">
              <span>Pedido <span className="mono">{pagoTarjeta.pedido.id}</span></span>
              <strong>{fmtPrice(pagoTarjeta.total)}</strong>
            </div>
            <TarjetaMP publicKey={pagoTarjeta.publicKey} total={pagoTarjeta.total} email={pagoTarjeta.email} onPagar={pagarTarjeta}/>
            <p className="tarjeta-seguro">Los datos de la tarjeta los procesa Mercado Pago de forma segura: Somos Setas no los ve ni los guarda.</p>
          </div>
          <div className="modal-foot">
            <button className="btn-ghost" onClick={() => setPagoTarjeta(null)}>Volver y elegir otro medio</button>
          </div>
        </div>
      </div>
    );
  }

  if (pedidoTransferencia) {
    const t = datosTransferencia;
    const waComprobante = `https://wa.me/${store.config.whatsapp}?text=${encodeURIComponent(
      `${pedidoTransferencia.mensaje}\n\n*Pago por transferencia* — pedido ${pedidoTransferencia.id}. Te adjunto el comprobante.`)}`;
    const copiar = (v) => { try { navigator.clipboard.writeText(v); } catch {} };
    return (
      <div className="modal-overlay" onClick={cerrarTransferencia}>
        <div className="modal" onClick={(e) => e.stopPropagation()}>
          <div className="modal-head">
            <h3>¡Pedido recibido!</h3>
            <button className="icon-btn" onClick={cerrarTransferencia}><Icon.close width="18" height="18"/></button>
          </div>
          <div className="modal-body">
            <p>Para confirmarlo, transferí el total y mandanos el comprobante por WhatsApp.</p>
            <div className="transf-datos">
              <div className="transf-fila transf-total"><span>Total a transferir</span><strong>{fmtPrice(pedidoTransferencia.total)}</strong></div>
              <div className="transf-fila"><span>Alias</span><strong className="mono">{t.alias}</strong>
                <button type="button" className="transf-copiar" onClick={() => copiar(t.alias)}>Copiar</button></div>
              {t.cbu && <div className="transf-fila"><span>CBU / CVU</span><strong className="mono">{t.cbu}</strong>
                <button type="button" className="transf-copiar" onClick={() => copiar(t.cbu)}>Copiar</button></div>}
              {t.titular && <div className="transf-fila"><span>Titular</span><strong>{t.titular}</strong></div>}
              {t.banco && <div className="transf-fila"><span>Banco</span><strong>{t.banco}</strong></div>}
              <div className="transf-fila"><span>Pedido</span><strong className="mono">{pedidoTransferencia.id}</strong></div>
            </div>
          </div>
          <div className="modal-foot">
            <button className="btn-ghost" onClick={cerrarTransferencia}>Cerrar</button>
            <a href={waComprobante} target="_blank" rel="noopener noreferrer" className="btn-primary"
              style={{ background: "#25D366", display: "inline-flex", alignItems: "center", gap: 8, textDecoration: "none" }}>
              <img src="assets/whatsapp-logo.png" alt="" style={{width:16,height:16,display:"block"}}/> Enviar comprobante
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>Finalizar pedido</h3>
          <button className="icon-btn" onClick={onClose}><Icon.close width="18" height="18"/></button>
        </div>
        <div className="modal-body wa-modal-body">
          <p>Completá tus datos, elegí el medio de pago y realizá el pedido. Si preferís, también podés enviarnos el pedido por WhatsApp y lo coordinamos.</p>
          <div className="field-row">
            <div className="field">
              <label>Nombre completo <span style={{color:"var(--primary)"}}>*</span></label>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. María González" required/>
            </div>
            <div className="field">
              <label>DNI <span style={{color:"var(--primary)"}}>*</span></label>
              <input type="text" value={dni} onChange={(e) => setDni(e.target.value)} placeholder="Ej. 30.123.456" required/>
            </div>
          </div>
          <div className="field">
            <label>Email <span style={{color:"var(--primary)"}}>*</span></label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Ej. nombre@email.com" required/>
          </div>
          <div className="field-row-3 wa-dir">
            <div className="field">
              <label>Calle <span style={{color:"var(--primary)"}}>*</span></label>
              <input type="text" value={calle} onChange={(e) => setCalle(e.target.value)} placeholder="Ej. San Martín" autoComplete="address-line1" required/>
            </div>
            <div className="field">
              <label>Número <span style={{color:"var(--primary)"}}>*</span></label>
              <input type="text" inputMode="numeric" value={numero} onChange={(e) => setNumero(e.target.value)} placeholder="Ej. 1234" required/>
            </div>
            <div className="field">
              <label>Piso / depto</label>
              <input type="text" value={pisoDepto} onChange={(e) => setPisoDepto(e.target.value)} placeholder="Ej. 2° B" autoComplete="address-line2"/>
            </div>
          </div>
          <div className="field-row-3">
            <div className="field">
              <label>Localidad <span style={{color:"var(--primary)"}}>*</span></label>
              <input type="text" value={city} onChange={(e) => setCity(e.target.value)} placeholder="Ej. Godoy Cruz" autoComplete="address-level2" required/>
            </div>
            <div className="field">
              <label>Provincia <span style={{color:"var(--primary)"}}>*</span></label>
              <select value={provincia} onChange={(e) => setProvincia(e.target.value)} autoComplete="address-level1">
                {PROVINCIAS_AR.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Código postal {despacha && <span style={{color:"var(--primary)"}}>*</span>}</label>
              <input type="text" value={postalCode} onChange={(e) => setPostalCode(e.target.value)} placeholder="Ej. 5500" autoComplete="postal-code"/>
              {cpMal && <span className="field-error">Son 4 números (ej. 5500) o el CP completo (ej. M5500ABC).</span>}
            </div>
          </div>
          <div className="field-row">
            <div className="field">
              <label>Tipo de envío</label>
              <div style={{padding: "8px 12px", background: "var(--bg-2)", borderRadius: "var(--radius)", fontSize: 13, color: "var(--ink-2)", fontWeight: 500}}>
                {deliveryType === "local" ? "🏪 Retiro en local" : deliveryType === "domicilio" ? "🏠 A domicilio" : "📦 Retiro en sucursal Andreani"}
                {deliveryType === "domicilio" && zonaLabel ? ` (${zonaLabel})` : ""}
                {shippingCost > 0 ? ` — ${fmtPrice(shippingCost)}` : " — Gratis ✓"}
              </div>
            </div>
          </div>
          {deliveryType === "sucursal" && (
            <div className="field">
              <label>Sucursal Andreani donde retirás <span style={{color:"var(--primary)"}}>*</span></label>
              <SelectorSucursal cp={postalCode} value={sucursal} onChange={setSucursal} onEstado={setSucursalEstado}/>
            </div>
          )}
          <div className="field">
            <label>Medio de contacto <span style={{color:"var(--primary)"}}>*</span></label>
            <div style={{display: "flex", gap: 8, marginBottom: 8, flexWrap: "wrap"}}>
              {["whatsapp","email"].map((t) => (
                <button key={t} onClick={() => setContactType(t)}
                  style={{padding: "5px 14px", borderRadius: 999, fontSize: 12, fontWeight: 600,
                    border: "1.5px solid " + (contactType === t ? "var(--primary)" : "var(--line-2)"),
                    background: contactType === t ? "var(--primary-soft)" : "transparent",
                    color: contactType === t ? "var(--primary)" : "var(--ink-3)",
                    cursor: "pointer", textTransform: "capitalize", letterSpacing: "0.04em"}}>
                  {{ whatsapp:"WhatsApp", telefono:"Teléfono", email:"Email", instagram:"Instagram" }[t]}
                </button>
              ))}
            </div>
            <input type={contactType === "email" ? "email" : contactoEsTelefono ? "tel" : "text"} value={contact}
              onChange={(e) => setContact(e.target.value)} placeholder={contactPlaceholder}/>
            {contactoEsTelefono && telMal && <span className="field-error">Revisá el número: tiene que tener la característica, ej. 261 555-0000.</span>}
          </div>
          {despacha && !contactoEsTelefono && (
            <div className="field">
              <label>Teléfono para el envío <span style={{color:"var(--primary)"}}>*</span></label>
              <input type="tel" value={telefonoEnvio} onChange={(e) => setTelefonoEnvio(e.target.value)} placeholder="Ej. +54 261 555-0000" autoComplete="tel"/>
              <span className="field-hint">Andreani lo usa para avisarte cuando llega tu pedido.</span>
              {telMal && <span className="field-error">Revisá el número: tiene que tener la característica, ej. 261 555-0000.</span>}
            </div>
          )}
          <div className="field">
            <label>Notas (opcional)</label>
            <textarea rows="2" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Alergias, preferencias, horario de entrega…"></textarea>
          </div>
          <div className="field">
            <label>Medio de pago <span style={{color:"var(--primary)"}}>*</span></label>
            <div className="medios-pago" role="radiogroup" aria-label="Medio de pago">
              {mediosVisibles.map((m) => (
                <button type="button" key={m.id} role="radio" aria-checked={medioPago === m.id}
                  className={"medio-opt" + (medioPago === m.id ? " is-active" : "")}
                  onClick={() => { setMedioPago(m.id); setErrorPago(""); }}>
                  <span className="medio-radio" aria-hidden="true"></span>
                  <span className="medio-txt">
                    <span className="medio-label">{m.label}</span>
                    {m.detalle && <span className="medio-detalle">{m.detalle}</span>}
                  </span>
                  <MedioIcono id={m.id}/>
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <label>Vista previa del mensaje de WhatsApp</label>
            <div className="wa-preview">{message}</div>
          </div>
        </div>
        {errorPago && <div className="pago-error" role="alert">{errorPago}</div>}
        {descWA > 0 && (
          <div className="checkout-wa-nota">
            <span>Realizar pedido: <strong>{fmtPrice(total)}</strong></span>
            <span className="precio-wa">Encargando a través de WhatsApp: <strong>{fmtPrice(totalWA)}</strong></span>
          </div>
        )}
        <div className="modal-foot checkout-foot">
          <button className="btn-ghost" onClick={onClose}>Cancelar</button>
          <button type="button" className="btn-primary btn-realizar" onClick={realizarPedido} disabled={!canSend || !medioPago || pagando}
            title={!canSend ? "Completá los campos obligatorios (*)" : !medioPago ? "Elegí un medio de pago" : ""}>
            {pagando ? (cobraPorMP(medioPago) ? "Conectando con Mercado Pago…" : "Guardando…") : "Realizar pedido"}
          </button>
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-primary"
            onClick={handleSendClick}
            aria-disabled={!canSend}
            title={!canSend ? "Completá los campos obligatorios (*)" : ""}
            style={{
              background: canSend ? "#25D366" : "var(--line)",
              cursor: canSend ? "pointer" : "not-allowed",
              pointerEvents: canSend ? "auto" : "none",
              display: "inline-flex", alignItems: "center", gap: 8,
              textDecoration: "none",
            }}
          >
            <img src="assets/whatsapp-logo.png" alt="" style={{width:16,height:16,display:"block"}}/> Enviar por WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}

// Motivo de rechazo de una tarjeta, en palabras de la clienta (status_detail de Mercado Pago).
function motivoRechazo(detalle) {
  const m = {
    cc_rejected_insufficient_amount: "La tarjeta no tiene fondos suficientes.",
    cc_rejected_bad_filled_security_code: "Revisá el código de seguridad.",
    cc_rejected_bad_filled_date: "Revisá la fecha de vencimiento.",
    cc_rejected_bad_filled_card_number: "Revisá el número de la tarjeta.",
    cc_rejected_bad_filled_other: "Revisá los datos de la tarjeta.",
    cc_rejected_call_for_authorize: "Tu banco pide que autorices el pago: llamalo y volvé a intentar.",
    cc_rejected_card_disabled: "La tarjeta está inactiva: llamá a tu banco para activarla.",
    cc_rejected_duplicated_payment: "Ya hiciste un pago por este monto. Si necesitás pagar de nuevo, usá otra tarjeta.",
    cc_rejected_high_risk: "El pago fue rechazado por seguridad. Probá con otra tarjeta u otro medio.",
    cc_rejected_max_attempts: "Llegaste al límite de intentos. Probá con otra tarjeta.",
  };
  return (m[detalle] || "La tarjeta fue rechazada.") + " Podés probar con otra o volver y elegir otro medio.";
}

// Formulario de tarjeta PROPIO, con el diseño de la tienda (como Tiendanube).
// Número, vencimiento y código van en "campos seguros" de Mercado Pago (Secure
// Fields): se ven como nuestros inputs pero el dato de la tarjeta nunca toca
// Somos Setas. Con la tarjeta, Mercado Pago dice la marca, el banco y las
// cuotas (con su interés); al pagar devuelve un token de un solo uso, que es lo
// único que va a nuestro servidor (mp-crear-pago), que cobra el total recalculado.
let sdkMP = null;
const cargarSdkMP = () => sdkMP || (sdkMP = new Promise((ok, mal) => {
  const s = document.createElement("script");
  s.src = "https://sdk.mercadopago.com/js/v2";
  s.onload = () => ok(window.MercadoPago);
  s.onerror = () => { sdkMP = null; mal(new Error("sdk")); };
  document.head.appendChild(s);
}));

// Estilo de lo que se escribe dentro de los campos seguros (van en un iframe).
const ESTILO_CAMPO = { height: "100%", padding: "0 13px", fontSize: "14px", fontFamily: "Bricolage Grotesque, Helvetica, Arial, sans-serif", color: "#2E2D2C", placeholderColor: "#9a9893" };
// La letra de la tienda se carga adentro de los campos seguros (no heredan la de la página).
const FUENTE_CAMPO = [{ src: "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@400&display=swap" }];

function TarjetaMP({ publicKey, total, email, onPagar }) {
  const ref = useRef(null);
  const mpRef = useRef(null);
  const [estado, setEstado] = useState("cargando"); // cargando | listo | error
  const [error, setError] = useState("");
  const [marca, setMarca] = useState(null);         // { id, nombre, tipo, logo, issuerId }
  const [cuotas, setCuotas] = useState([]);         // payer_costs de Mercado Pago
  const [cuota, setCuota] = useState(1);
  const [titular, setTitular] = useState("");
  const [docTipo, setDocTipo] = useState("DNI");
  const [docTipos, setDocTipos] = useState([{ id: "DNI", name: "DNI" }]);
  const [doc, setDoc] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [intento, setIntento] = useState(false);
  const onPagarRef = useRef(onPagar);
  onPagarRef.current = onPagar;
  const usaDemo = !!window.__demoTarjeta;

  useEffect(() => {
    let vivo = true, desmontar = null;
    // Servidor de pruebas / demo: formulario simulado, sin Mercado Pago.
    if (usaDemo) {
      const enviar = async (form) => {
        setError("");
        try { await onPagarRef.current(form); }
        catch (e) { if (vivo) setError(e.message || "No se pudo procesar el pago."); throw e; }
      };
      desmontar = window.__demoTarjeta(ref.current, { total, onSubmit: enviar });
      setEstado("listo");
      return () => { vivo = false; desmontar && desmontar(); };
    }
    cargarSdkMP().then(async (MercadoPago) => {
      if (!vivo) return;
      const mp = new MercadoPago(publicKey, { locale: "es-AR" });
      mpRef.current = mp;
      const numero = mp.fields.create("cardNumber", { placeholder: "1234 1234 1234 1234", style: ESTILO_CAMPO, customFonts: FUENTE_CAMPO }).mount("ck-tj-numero");
      const venc = mp.fields.create("expirationDate", { placeholder: "MM/AA", style: ESTILO_CAMPO, customFonts: FUENTE_CAMPO }).mount("ck-tj-venc");
      const cvv = mp.fields.create("securityCode", { placeholder: "123", style: ESTILO_CAMPO, customFonts: FUENTE_CAMPO }).mount("ck-tj-cvv");
      numero.on("ready", () => vivo && setEstado("listo"));

      // Con los primeros 6 dígitos, Mercado Pago dice marca, banco y cuotas.
      numero.on("binChange", async ({ bin }) => {
        if (!vivo) return;
        if (!bin) { setMarca(null); setCuotas([]); setCuota(1); return; }
        try {
          const { results } = await mp.getPaymentMethods({ bin });
          const pm = results && results[0];
          if (!pm) { setMarca({ desconocida: true }); setCuotas([]); return; }
          let issuerId = pm.issuer && pm.issuer.id;
          if ((pm.additional_info_needed || []).includes("issuer_id") || !issuerId) {
            const bancos = await mp.getIssuers({ paymentMethodId: pm.id, bin }).catch(() => []);
            if (bancos && bancos[0]) issuerId = bancos[0].id;
          }
          const largoCvv = pm.settings && pm.settings[0] && pm.settings[0].security_code && pm.settings[0].security_code.length;
          if (largoCvv) cvv.update({ settings: pm.settings[0].security_code });
          setMarca({ id: pm.id, nombre: pm.name, tipo: pm.payment_type_id, logo: pm.secure_thumbnail || pm.thumbnail, issuerId });
          const inst = await mp.getInstallments({ amount: String(total), bin, paymentTypeId: pm.payment_type_id }).catch(() => []);
          const costos = (inst && inst[0] && inst[0].payer_costs) || [];
          if (!vivo) return;
          setCuotas(costos);
          setCuota(costos[0] ? costos[0].installments : 1);
        } catch (e) { console.error("Mercado Pago (tarjeta):", e); }
      });

      mp.getIdentificationTypes().then((t) => { if (vivo && Array.isArray(t) && t.length) setDocTipos(t); }).catch(() => {});
      desmontar = () => { try { numero.unmount(); venc.unmount(); cvv.unmount(); } catch {} };
    }).catch(() => vivo && setEstado("error"));
    return () => { vivo = false; desmontar && desmontar(); };
  }, [publicKey, total, usaDemo]); // eslint-disable-line react-hooks/exhaustive-deps

  const faltaTitular = !titular.trim();
  const faltaDoc = doc.replace(/\D/g, "").length < 7;

  const pagar = async (e) => {
    e.preventDefault();
    setIntento(true); setError("");
    if (!marca || marca.desconocida) { setError("Revisá el número de la tarjeta."); return; }
    if (faltaTitular || faltaDoc) return;
    setEnviando(true);
    try {
      const token = await mpRef.current.fields.createCardToken({
        cardholderName: titular.trim(), identificationType: docTipo, identificationNumber: doc.replace(/\D/g, ""),
      });
      await onPagarRef.current({
        token: token.id, installments: Number(cuota) || 1, payment_method_id: marca.id, issuer_id: marca.issuerId,
        payer: { email, identification: { type: docTipo, number: doc.replace(/\D/g, "") } },
      });
    } catch (err) {
      // Errores de los campos (número incompleto, vencida, código) llegan como lista.
      const campos = Array.isArray(err) ? err : (err && err.cause) || null;
      setError(campos ? "Revisá el número, el vencimiento y el código de seguridad." : (err && err.message) || "No se pudo procesar el pago.");
      setEnviando(false);
    }
  };

  const cuotaSel = cuotas.find((c) => c.installments === Number(cuota));
  const tipoTxt = marca && !marca.desconocida ? (marca.tipo === "debit_card" ? "Débito" : marca.tipo === "prepaid_card" ? "Prepaga" : "Crédito") : "";

  if (usaDemo) {
    return (
      <div>
        {error && <div className="pago-error" role="alert" style={{ margin: "0 0 12px" }}>{error}</div>}
        <div ref={ref}></div>
      </div>
    );
  }
  return (
    <form className="ck-tj" onSubmit={pagar} noValidate ref={ref}>
      {estado === "cargando" && <p className="tarjeta-cargando">Preparando el pago con tarjeta…</p>}
      {estado === "error" && <div className="pago-error" style={{ margin: "0 0 12px" }}>No pudimos cargar el pago con tarjeta. Elegí otro medio o enviá el pedido por WhatsApp.</div>}
      <div style={{ display: estado === "listo" ? "block" : "none" }}>
        <div className="field">
          <label>Número de tarjeta</label>
          <div className="ck-tj-campo-fila">
            <div id="ck-tj-numero" className="ck-tj-campo"></div>
            {marca && marca.logo && <img className="ck-tj-marca" src={marca.logo} alt={marca.nombre}/>}
          </div>
          {marca && !marca.desconocida && <span className="field-hint">{marca.nombre} · {tipoTxt}</span>}
          {marca && marca.desconocida && <span className="field-error">No reconocemos esta tarjeta. Revisá el número.</span>}
        </div>
        <div className="field-row">
          <div className="field">
            <label>Vencimiento</label>
            <div id="ck-tj-venc" className="ck-tj-campo"></div>
          </div>
          <div className="field">
            <label>Código de seguridad</label>
            <div id="ck-tj-cvv" className="ck-tj-campo"></div>
          </div>
        </div>
        <div className="field">
          <label>Nombre del titular (como figura en la tarjeta)</label>
          <input type="text" value={titular} onChange={(e) => setTitular(e.target.value)} placeholder="Ej. María González" autoComplete="cc-name"
            className={intento && faltaTitular ? "ck-input-error" : ""}/>
          {intento && faltaTitular && <span className="field-error">Falta el nombre del titular.</span>}
        </div>
        <div className="field-row">
          <div className="field">
            <label>Documento del titular</label>
            <div className="ck-tj-doc">
              <select value={docTipo} onChange={(e) => setDocTipo(e.target.value)}>
                {docTipos.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              <input type="text" inputMode="numeric" value={doc} onChange={(e) => setDoc(e.target.value)} placeholder="12345678"
                className={intento && faltaDoc ? "ck-input-error" : ""}/>
            </div>
            {intento && faltaDoc && <span className="field-error">Revisá el número de documento.</span>}
          </div>
          <div className="field">
            <label>Cuotas</label>
            <select value={cuota} onChange={(e) => setCuota(Number(e.target.value))} disabled={!cuotas.length}>
              {!cuotas.length && <option value="1">Ingresá la tarjeta para ver las cuotas</option>}
              {cuotas.map((c) => <option key={c.installments} value={c.installments}>{c.recommended_message}</option>)}
            </select>
          </div>
        </div>
        {cuotaSel && cuotaSel.installments > 1 && (
          <p className="field-hint" style={{ margin: "-8px 0 14px" }}>
            Total en cuotas: {fmtPrice(cuotaSel.total_amount)}. El interés lo cobra el banco o Mercado Pago; Somos Setas recibe {fmtPrice(total)}.
          </p>
        )}
        {error && <div className="pago-error" role="alert" style={{ margin: "0 0 12px" }}>{error}</div>}
        <button type="submit" className="btn-primary ck-pagar" disabled={enviando || estado !== "listo"}>
          {enviando ? "Procesando el pago…" : `Pagar ${fmtPrice(total)}`}
        </button>
      </div>
    </form>
  );
}

// Ícono de cada medio de pago, a la derecha de la opción (como el checkout de
// Tiendanube). Mercado Pago lleva su isotipo oficial.
function MedioIcono({ id }) {
  const p = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6, className: "medio-ico", "aria-hidden": true };
  if (id === "tarjeta") return <svg {...p}><rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M2.5 9.5h19M6 15h4"/></svg>;
  if (id === "transferencia") return <svg {...p}><rect x="2.5" y="6" width="19" height="12" rx="1.5"/><path d="M12 9v6M13.8 10.2c-.4-.5-1-.7-1.8-.7-1 0-1.7.5-1.7 1.2 0 1.6 3.6.8 3.6 2.5 0 .7-.8 1.3-1.9 1.3-.8 0-1.5-.3-1.9-.8"/></svg>;
  // Logos oficiales: el de Rapipago es blanco y va sobre su violeta de marca.
  if (id === "efectivo") return (
    <span className="medio-logos" aria-hidden="true">
      <span className="logo-rapipago"><img src="assets/rapipago.png" alt=""/></span>
      <img className="logo-pagofacil" src="assets/pagofacil.svg" alt=""/>
    </span>
  );
  if (id === "mercadopago") return <img src="assets/mercadopago.svg" alt="" className="medio-ico medio-ico--mp"/>;
  if (id === "cuotas") return <svg {...p}><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>;
  return null;
}

// =====================================================================
// VUELTA DE MERCADO PAGO
// =====================================================================
// Mercado Pago devuelve a la clienta a "/?pago=<pedido>&status=…". El estado de
// la URL solo sirve para el mensaje: lo que vale es lo que registra mp-webhook
// en el pedido (la clienta no puede leer pedidos desde la tienda).
function PagoResultado({ store }) {
  const [info, setInfo] = useState(() => {
    try {
      const q = new URLSearchParams(window.location.search);
      const pedido = q.get("pago");
      if (!pedido) return null;
      return { pedido, estado: q.get("collection_status") || q.get("status") || "", efectivo: q.get("payment_type") === "ticket" };
    } catch { return null; }
  });
  useEffect(() => {
    if (!info) return;
    // Meta Pixel: la compra con Mercado Pago se cuenta al volver aprobada, una sola vez.
    if (info.estado === "approved") {
      try {
        const px = JSON.parse(localStorage.getItem("ss_pixel_mp") || "null");
        if (px && px.id === info.pedido) {
          const { id, ...datos } = px;
          window.MetaPixel?.track("Purchase", datos, { eventID: id });
          localStorage.removeItem("ss_pixel_mp");
        }
      } catch {}
    }
    // Limpia la URL para que recargar no vuelva a mostrar el cartel.
    try { window.history.replaceState(null, "", window.location.pathname + window.location.hash); } catch {}
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!info) return null;
  const aprobado = info.estado === "approved";
  const pendiente = info.estado === "pending" || info.estado === "in_process";
  const cupon = pendiente && info.efectivo;
  const titulo = aprobado ? "¡Gracias! Tu pago fue aprobado" : cupon ? "¡Listo! Ya tenés tu cupón de pago" : pendiente ? "Tu pago está en proceso" : "El pago no se completó";
  const texto = aprobado
    ? "Ya estamos preparando tu pedido. Te avisamos cuando salga."
    : cupon
      ? "Pagalo en efectivo en cualquier Rapipago o Pago Fácil mostrando el código del cupón. Apenas se acredite, confirmamos tu pedido."
      : pendiente
        ? "Mercado Pago está terminando de procesarlo. Apenas se acredite, confirmamos tu pedido."
        : "No se hizo ningún cobro. Si querés, escribinos por WhatsApp y lo resolvemos.";
  return (
    <div className="modal-overlay" onClick={() => setInfo(null)}>
      <div className="modal pago-resultado" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{titulo}</h3>
          <button className="icon-btn" onClick={() => setInfo(null)}><Icon.close width="18" height="18"/></button>
        </div>
        <div className="modal-body">
          <p>{texto}</p>
          <p className="pago-resultado-num">Pedido <span className="mono">{info.pedido}</span></p>
        </div>
        <div className="modal-foot">
          {!aprobado && !pendiente && (
            <a className="btn-ghost" href={`https://wa.me/${store.config.whatsapp}?text=${encodeURIComponent(`Hola! Quise pagar el pedido ${info.pedido} con Mercado Pago y no se completó.`)}`}
              target="_blank" rel="noopener noreferrer">Escribir por WhatsApp</a>
          )}
          <button className="btn-primary" onClick={() => setInfo(null)}>Seguir en la tienda</button>
        </div>
      </div>
    </div>
  );
}

// =====================================================================
// BOTÓN CRUZADO → VCORE (con los colores de esa marca)
// =====================================================================
function CrossBrandVcore() {
  return (
    <a className="xbrand" href="https://vcore.com.ar" target="_blank" rel="noopener"
       aria-label="Ir a Vcore — Suplementación deportiva">
      <img className="xbrand-logo" src="assets/vcore-wordmark-white.png" alt="Vcore"/>
      <span className="xbrand-bar"/>
      <span className="xbrand-txt">
        <span className="xbrand-eyebrow">También te puede interesar</span>
        <span className="xbrand-cta">Suplementación deportiva</span>
      </span>
      <span className="xbrand-arrow">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" width="18" height="18">
          <path d="M5 12h14M13 6l6 6-6 6"/>
        </svg>
      </span>
    </a>
  );
}

// =====================================================================
// FOOTER
// =====================================================================
function Footer({ store }) {
  const { config } = store;
  return (
    <footer className="footer">
      <div className="container">
        <CrossBrandVcore />
        <div className="footer-grid">
          <div>
            <a href="#" aria-label="Somos Setas — Inicio" style={{display: "inline-block", marginBottom: 14}}>
              <img src="assets/logo-blanco.png" alt="Somos Setas" className="logo-img icon"/>
            </a>
            <p className="footer-tag">Hongos adaptógenos y suplementos naturales. La sabiduría de mil millones de años, en una gota.</p>
            <div style={{display: "flex", gap: 12, marginTop: 12}}>
              <a href={`https://instagram.com/${config.instagram}`} target="_blank" rel="noopener" className="icon-btn" style={{background: "rgba(255,255,255,0.06)", color: "white"}}><Icon.insta width="16" height="16"/></a>
              <a href={`https://wa.me/${config.whatsapp}`} target="_blank" rel="noopener" className="icon-btn" style={{background: "rgba(255,255,255,0.06)", color: "white"}}><Icon.whatsappOutline width="16" height="16"/></a>
            </div>
          </div>
          <div>
            <h5>Catálogo</h5>
            <ul>
              {window.SS_CATEGORIES.map((c) => <li key={c.id}><a href={`#catalogo/${c.slug}`}>{c.name}</a></li>)}
            </ul>
          </div>
          <div>
            <h5>Ayuda</h5>
            <ul>
              <li><a href="#como-comprar">Cómo comprar</a></li>
              <li><a href="#filosofia">Filosofía</a></li>
              <li><a href={`https://wa.me/${config.whatsapp}`} target="_blank">Atención por WhatsApp</a></li>
              <li><a href={CATALOG_PDF_URL} download={CATALOG_PDF_NAME}>Descargar catálogo PDF</a></li>
              <li><a href="#admin">Panel admin</a></li>
            </ul>
          </div>
          <div>
            <h5>Contacto</h5>
            <ul>
              <li className="footer-contact-item">
                <Icon.pin width="14" height="14"/>
                <a href={`https://maps.google.com/?q=${encodeURIComponent(config.address)}`} target="_blank" rel="noopener">{config.address}</a>
              </li>
              <li className="footer-contact-item">
                <Icon.phone width="14" height="14"/>
                <a href={`tel:+${config.whatsapp}`}>{config.whatsappDisplay}</a>
              </li>
              <li className="footer-contact-item">
                <Icon.insta width="14" height="14"/>
                <a href={`https://instagram.com/${config.instagram}`} target="_blank" rel="noopener">@{config.instagram}</a>
              </li>
            </ul>
          </div>
        </div>
        <div className="footer-andreani">
          <img src="assets/andreani.png" alt="Andreani" className="footer-andreani-logo"/>
          <span>Envío garantizado</span>
        </div>
        <div className="footer-bottom">
          <span>© 2026 Somos Setas — Mendoza, Argentina</span>
          <span>Los productos no reemplazan tratamientos médicos. Consultá con un profesional.</span>
        </div>
      </div>
    </footer>
  );
}

// =====================================================================
// MODAL DE TIPO DE CLIENTE (se muestra al entrar a la web y al cambiar de perfil)
// =====================================================================
function ClientTypeModal({ store }) {
  // Se puede abrir forzado desde la barra superior directo en el paso de registro
  // de un perfil mayorista/distribuidor.
  const forced = isWholesaleClient(store.ctModal) ? store.ctModal : null;
  const [tipo, setTipo] = useState(forced);
  const [form, setForm] = useState(() => {
    const r = store.clientReg || {};
    return { nombre: r.nombre || "", negocio: r.negocio || "", telefono: r.telefono || "", email: r.email || "", localidad: r.localidad || "" };
  });
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  // Vacía el formulario (sin tocar lo ya guardado hasta que confirmen) para poder
  // tipear datos nuevos en vez de corregir los que quedaron precargados.
  const formVacio = { nombre: "", negocio: "", telefono: "", email: "", localidad: "" };
  const formTieneDatos = Object.values(form).some((v) => v.trim());
  const vaciarForm = () => setForm(formVacio);

  // Se puede cerrar sin elegir solo si ya hay un perfil activo (es un cambio, no la
  // primera entrada). En la primera entrada el modal es obligatorio.
  const dismissable = !!store.clientType;
  const cerrar = () => { if (dismissable) store.closeClientType(); };

  const elegir = (t) => {
    if (t.needsReg) { setTipo(t.id); return; }
    store.setClientType(t.id);
  };

  const regValida = form.nombre.trim() && form.negocio.trim() && form.telefono.trim() && form.email.trim() && form.localidad.trim();
  const confirmarRegistro = () => {
    if (!regValida) return;
    store.setClientType(tipo, { tipo, ...form, ts: Date.now() });
  };

  const info = clientTypeInfo(tipo);

  return (
    <div className="modal-overlay ct-overlay" onClick={cerrar}>
      <div className="modal ct-modal" onClick={(e) => e.stopPropagation()}>
        {!tipo ? (
          <React.Fragment>
            <div className="modal-head ct-head">
              <div>
                <h3>¿Cómo querés comprar?</h3>
                <p className="ct-sub">Elegí tu perfil y te mostramos la lista de precios que te corresponde.</p>
              </div>
              {dismissable && (
                <button className="icon-btn" onClick={cerrar} aria-label="Cerrar"><Icon.close width="18" height="18"/></button>
              )}
            </div>
            <div className="modal-body ct-body">
              <div className="ct-cards">
                {CLIENT_TYPES.map((t) => (
                  <button key={t.id} className={"ct-card" + (t.id === store.clientType ? " is-current" : "")} onClick={() => elegir(t)}>
                    <span className="ct-card-label">{t.label}</span>
                    <span className="ct-card-tag">{t.tagline}</span>
                    <span className="ct-card-desc">{t.desc}</span>
                    <span className="ct-card-facts">
                      <span className="ct-fact">{minPedidoLabel(t.id)}</span>
                      <span className="ct-fact is-disc">{descuentoLabel(t.id)}</span>
                    </span>
                    <span className="ct-card-cta">
                      {t.id === store.clientType ? "Perfil actual" : t.needsReg ? "Registrarme y ver precios" : "Ver precios"}
                      <Icon.arrow width="16" height="16"/>
                    </span>
                  </button>
                ))}
              </div>
              <p className="ct-foot-note">
                Los montos son el mínimo a pagar por pedido. El descuento se calcula sobre la lista minorista.
                {" "}Prototipo: Distribuidor usa por ahora la lista Mayorista.
              </p>
            </div>
          </React.Fragment>
        ) : (
          <React.Fragment>
            <div className="modal-head ct-head">
              <div>
                <h3>Registro {info?.label}</h3>
                <p className="ct-sub">
                  Con estos datos te contactamos y te hacemos seguimiento por WhatsApp o mail.
                  {" "}{minPedidoLabel(tipo)} · {descuentoLabel(tipo)}.
                </p>
              </div>
              <button className="icon-btn" onClick={() => (forced && dismissable ? cerrar() : setTipo(null))} aria-label="Volver">
                <Icon.arrowL width="18" height="18"/>
              </button>
            </div>
            <div className="modal-body ct-body">
              {formTieneDatos && (
                <div className="ct-form-reset-row">
                  <button type="button" className="ct-form-reset" onClick={vaciarForm}>
                    <Icon.refresh width="12" height="12"/><span>Vaciar y escribir de nuevo</span>
                  </button>
                </div>
              )}
              <div className="field-row">
                <div className="field">
                  <label>Nombre y apellido <span style={{color:"var(--primary)"}}>*</span></label>
                  <input type="text" value={form.nombre} onChange={set("nombre")} placeholder="Ej. María González"/>
                </div>
                <div className="field">
                  <label>Comercio / emprendimiento <span style={{color:"var(--primary)"}}>*</span></label>
                  <input type="text" value={form.negocio} onChange={set("negocio")} placeholder="Ej. Dietética La Semilla"/>
                </div>
              </div>
              <div className="field-row">
                <div className="field">
                  <label>WhatsApp / celular <span style={{color:"var(--primary)"}}>*</span></label>
                  <input type="text" value={form.telefono} onChange={set("telefono")} placeholder="Ej. +54 261 555-0000"/>
                </div>
                <div className="field">
                  <label>Email <span style={{color:"var(--primary)"}}>*</span></label>
                  <input type="email" value={form.email} onChange={set("email")} placeholder="Ej. nombre@email.com"/>
                </div>
              </div>
              <div className="field">
                <label>Localidad <span style={{color:"var(--primary)"}}>*</span></label>
                <input type="text" value={form.localidad} onChange={set("localidad")} placeholder="Ej. Godoy Cruz, Mendoza"/>
              </div>
            </div>
            <div className="modal-foot ct-modal-foot">
              <button className="btn-ghost" onClick={() => (forced && dismissable ? cerrar() : setTipo(null))}>
                {forced && dismissable ? "Cancelar" : "Volver"}
              </button>
              <button className="btn-primary" onClick={confirmarRegistro} disabled={!regValida}
                style={{opacity: regValida ? 1 : 0.5, cursor: regValida ? "pointer" : "not-allowed"}}>
                Confirmar y ver precios {info?.label}
              </button>
            </div>
          </React.Fragment>
        )}
      </div>
    </div>
  );
}

// Barra fina, fija bajo el header en todo el scroll: switch de perfil siempre a
// mano + aviso del mínimo de compra y el descuento del perfil activo.
function PricingModeBar({ store }) {
  const info = clientTypeInfo(store.clientType);
  if (!info) return null;

  const pick = (id) => {
    if (id === store.clientType) return;
    const t = clientTypeInfo(id);
    if (t.needsReg && !store.clientReg) { store.openClientType(id); return; }
    store.setClientType(id);
  };

  return (
    <div className={"pricing-mode-bar is-" + info.id}>
      <span className="pmb-label">Precios</span>
      <div className="pmb-switch" role="group" aria-label="Tipo de cliente">
        {CLIENT_TYPES.map((t) => (
          <button key={t.id} className={"pmb-opt" + (t.id === store.clientType ? " is-active" : "")}
            onClick={() => pick(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="pmb-meta">
        <span className="pmb-txt">
          {MIN_PEDIDO[info.id] ? <>mín. <strong>{fmtPrice(MIN_PEDIDO[info.id])}</strong> · </> : null}
          {DESC_PCT[info.id] ? <><strong>{DESC_PCT[info.id]}%</strong> de descuento</> : "precios de lista"}
        </span>
        {isWholesaleClient(store.clientType) && store.clientReg && (
          <button className="pmb-change" onClick={() => store.openClientType(store.clientType)}>
            <Icon.edit width="12" height="12"/><span className="pmb-change-txt">Editar mis datos</span>
          </button>
        )}
      </div>
    </div>
  );
}

// =====================================================================
// EXPORT TO WINDOW
// =====================================================================
Object.assign(window, {
  fmtPrice, slug, Icon, getPricingTier, parseVideoUrl, envioDe, ENVIO_DEFAULT, zonaEnvio,
  presVisibles, enTienda,
  useLocalState, useHashRoute, useStore, navigate,
  Header, BannerCarousel, ProductCard, HomePage, CatalogPage,
  ProductDetailPage, CartDrawer, WhatsAppCheckout, SearchModal, Footer,
  ClientTypeModal, PricingModeBar,
});
