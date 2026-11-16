/* =====================================================================
   SOMOS SETAS — Reglas de precio del pedido
   ---------------------------------------------------------------------
   Lo usan la tienda (se carga antes de store.jsx y deja estas funciones como
   globales) y la Edge Function de Mercado Pago (supabase/functions/_shared/
   precios.js es una COPIA IDÉNTICA de este archivo), que recalcula el total en
   el servidor antes de cobrar: el pedido lo arma el navegador y no se puede
   confiar en el total que manda.

   Si cambiás una regla acá, copiá el archivo a supabase/functions/_shared/ y
   volvé a deployar mp-crear-pago. Si quedan distintos, el servidor rechaza el
   pago con "los precios cambiaron" (falla del lado seguro: no cobra de menos).
   ===================================================================== */
(function (g) {
  // ---------- Pricing tiers ----------
  // Minorista: subtotal >= envio.gratisSucursalDesde \u2192 env\u00edo gratis a sucursal, sin descuento
  //   (el monto se edita desde el panel, Descuentos \u2192 Env\u00edos; ver ENVIO_DEFAULT)
  // T_MAYORISTA: total pagado >= $280k con \u221230% \u2192 subtotal >= $280k / 0.70 = $400.000
  // T_DISTRIBUIDOR: total pagado >= $500k con \u221240% \u2192 subtotal >= $500k / 0.60 \u2248 $833.334
  const T_MAYORISTA    = Math.ceil(280000 / 0.70); // 400000 \u2192 paga $280k con \u221230%
  const T_DISTRIBUIDOR = Math.ceil(500000 / 0.60); // 833334 \u2192 paga $500k con \u221240%

  // ---------- Env\u00edo ----------
  // Montos de env\u00edo y de env\u00edo gratis. Viven en ss_store.config.envio y se editan
  // desde el panel (Descuentos \u2192 Env\u00edos); esto es solo el valor de f\u00e1brica, que
  // se usa mientras la config guardada no tenga el dato. Sucursal Andreani es un
  // monto plano; a domicilio var\u00eda por zona. La zona "otra" no se puede borrar:
  // es a la que cae cualquier zona que ya no exista.
  const ENVIO_DEFAULT = {
    gratisSucursalDesde:  200000,
    gratisDomicilioDesde: 300000,
    costoSucursal:        8800,
    zonas: [
      { id: "mendoza-ciudad",        label: "Ciudad de Mendoza",                                          costo: 3000, cps: ["5500", "5502"] },
      { id: "godoy-cruz",            label: "Godoy Cruz",                                                 costo: 3000, cps: ["5501", "5503", "5504", "5547"] },
      { id: "las-heras",             label: "Las Heras (Centro y El Plumerillo)",                         costo: 3500, cps: ["5539", "5540", "5541", "5542"] },
      { id: "las-heras-algarrobal",  label: "Las Heras (Algarrobal, Panquegua, Borboll\u00f3n)",                costo: 4000, cps: ["5539", "5541"] },
      { id: "guaymallen",            label: "Guaymall\u00e9n (Centro y Villanueva)",                           costo: 3500, cps: ["5519", "5521", "5523", "5526"] },
      { id: "guaymallen-corralitos", label: "Guaymall\u00e9n (Corralitos, Rodeo de la Cruz, Corralitos)",       costo: 4000, cps: ["5525", "5527"] },
      { id: "guaymallen-el-sauce",   label: "Guaymall\u00e9n (El Sauce)",                                       costo: 4500, cps: [] },
      { id: "maipu",                 label: "Maip\u00fa (Centro)",                                              costo: 3500, cps: ["5515", "5516"] },
      { id: "maipu-gutierrez",       label: "Maip\u00fa (Guti\u00e9rrez)",                                           costo: 3500, cps: ["5511"] },
      { id: "maipu-barrancas",       label: "Maip\u00fa (Barrancas)",                                           costo: 4000, cps: ["5517"] },
      { id: "maipu-coquimbito",      label: "Maip\u00fa (Coquimbito)",                                          costo: 4000, cps: ["5513", "5522"] },
      { id: "lujan",                 label: "Luj\u00e1n de Cuyo (Centro)",                                     costo: 4000, cps: ["5507"] },
      { id: "lujan-carrodilla",      label: "Luj\u00e1n de Cuyo (Carrodilla)",                                 costo: 3500, cps: ["5505"] },
      { id: "lujan-chacras",         label: "Luj\u00e1n de Cuyo (Chacras)",                                    costo: 4000, cps: ["5505", "5528"] },
      { id: "lujan-vistalba",        label: "Luj\u00e1n de Cuyo (Vistalba, Mayor Drummond)",                   costo: 4500, cps: ["5507", "5508", "5509", "5534"] },
      { id: "perdriel",              label: "Perdriel",                                                    costo: 4500, cps: ["5509", "5544"] },
      { id: "otra",                  label: "Resto de la provincia / pa\u00eds",                                costo: 12000, cps: [] },
    ],
  };
  // Config de env\u00edo efectiva: lo guardado en el panel, completado con los
  // valores de f\u00e1brica para lo que falte.
  function envioDe(config) {
    const e = (config && config.envio) || {};
    const num = (v, d) => (Number.isFinite(Number(v)) && v !== "" && v != null ? Number(v) : d);
    // Una zona guardada antes de que existieran los códigos postales toma los de
    // fábrica de la zona con el mismo id.
    const zonas = (Array.isArray(e.zonas) && e.zonas.length ? e.zonas : ENVIO_DEFAULT.zonas).map((z) => {
      if (Array.isArray(z.cps)) return z;
      const fab = ENVIO_DEFAULT.zonas.find((d) => d.id === z.id);
      return { ...z, cps: fab ? fab.cps : [] };
    });
    return {
      gratisSucursalDesde:  num(e.gratisSucursalDesde,  ENVIO_DEFAULT.gratisSucursalDesde),
      gratisDomicilioDesde: num(e.gratisDomicilioDesde, ENVIO_DEFAULT.gratisDomicilioDesde),
      costoSucursal:        num(e.costoSucursal,        ENVIO_DEFAULT.costoSucursal),
      zonas: zonas.some((z) => z.id === "otra") ? zonas : [...zonas, ENVIO_DEFAULT.zonas.find((z) => z.id === "otra")],
    };
  }
  function zonaEnvio(zonaId, zonas = ENVIO_DEFAULT.zonas) {
    return zonas.find((z) => z.id === zonaId) || zonas.find((z) => z.id === "otra");
  }
  // Zonas que corresponden a un código postal (acepta 5500 o M5500ABC).
  // null = CP incompleto; [] = ninguna zona lo tiene cargado, o sea "Resto de
  // la provincia / país"; más de una = el CP abarca varias zonas y elige la clienta.
  function zonasPorCP(cp, zonas = ENVIO_DEFAULT.zonas) {
    const m = String(cp || "").trim().match(/^[a-z]?(\d{4})/i);
    if (!m) return null;
    return zonas.filter((z) => z.id !== "otra" && (z.cps || []).includes(m[1]));
  }

  function getPricingTier(subtotal, gratisSucursalDesde = ENVIO_DEFAULT.gratisSucursalDesde) {
    const T_MINORISTA = gratisSucursalDesde;
    if (subtotal >= T_DISTRIBUIDOR) {
      return { id: "distribuidor", name: "Distribuidor", discount: 0.40, freeShipping: true, freeToBranch: true, next: null };
    }
    if (subtotal >= T_MAYORISTA) {
      return { id: "mayorista", name: "Mayorista", discount: 0.30, freeShipping: false, freeToBranch: true,
        next: { name: "Distribuidor", threshold: T_DISTRIBUIDOR, label: "precio Distribuidor \u221240% + env\u00edo gratis \ud83c\udfc6" } };
    }
    if (subtotal >= T_MINORISTA) {
      return { id: "minorista", name: null, discount: 0, freeShipping: false, freeToBranch: true,
        next: { name: "Mayorista", threshold: T_MAYORISTA, label: "precio Mayorista \u221230% \ud83c\udf89" } };
    }
    return { id: null, name: null, discount: 0, freeShipping: false, freeToBranch: false,
      next: { name: "Env\u00edo gratis a sucursal", threshold: T_MINORISTA, label: "env\u00edo gratis a sucursal \ud83d\ude9a" } };
  }

  const MIN_PEDIDO = { minorista: 0, mayorista: 280000, distribuidor: 500000 };
  const DESC_PCT   = { minorista: 0, mayorista: 30,     distribuidor: 40 };

  const isWholesaleClient = (id) => id === "mayorista" || id === "distribuidor";

  // Precio de una presentacion segun el tipo de cliente elegido.
  function priceForClient(pres, clientType) {
    if (!pres) return 0;
    if (isWholesaleClient(clientType)) return pres.priceMayorista ?? pres.price ?? 0;
    return pres.price ?? 0;
  }

  // ---------- Cupón ----------
  // Por qué no sirve un código, o null si sirve. Mismas reglas que el carrito.
  // ctx: { clientType, config, reservado }. `reservado` = el pedido ya guardado
  // tiene su uso descontado (lo marca la base al insertarlo, ver
  // supabase/cupones_uso_unico_2026-11-16.sql): ese uso es el suyo y no cuenta
  // como agotado. Un cupón `soloMinorista` no se acumula con ninguna otra
  // promoción: ni lista mayorista/distribuidor, ni descuento por monto, ni el
  // descuento por encargar por WhatsApp (ese lo apaga `cuponExclusivo`).
  function motivoCuponInvalido(dc, subtotal, ahora, ctx) {
    ctx = ctx || {};
    if (!dc) return "Código no válido";
    if (!dc.active) return "Este código no está activo";
    const now = ahora || new Date();
    if (dc.startsAt && new Date(dc.startsAt) > now) return "Este código aún no está vigente";
    if (dc.expiresAt && new Date(dc.expiresAt) < now) return "Este código expiró";
    if (!ctx.reservado && dc.maxUses && (dc.usedCount || 0) >= dc.maxUses) {
      return Number(dc.maxUses) === 1 ? "Este código ya fue utilizado" : "Este código alcanzó su límite de usos";
    }
    if (dc.minSubtotal && subtotal < dc.minSubtotal) return "Monto mínimo: $" + Number(dc.minSubtotal).toLocaleString("es-AR");
    if (dc.soloMinorista) {
      if (isWholesaleClient(ctx.clientType)) return "Este código es solo para compras a precio minorista";
      const tier = getPricingTier(subtotal, envioDe(ctx.config).gratisSucursalDesde);
      if (tier.discount > 0) return "Este código no se acumula con el descuento mayorista por monto";
    }
    return null;
  }
  const cuponExclusivo = (dc) => !!(dc && dc.soloMinorista);

  // ---------- Total del pedido ----------
  // La cuenta completa del carrito: descuento por escalón, cupón, envío y total.
  // subtotal = suma de precio × cantidad con la lista del tipo de cliente.
  function calcularPedido({ subtotal, clientType, cupon, entregaTipo, zonaId, config }) {
    const envio = envioDe(config);
    // Con tipo de cliente mayorista/distribuidor los precios YA vienen con la lista
    // preferencial, asi que no se vuelve a aplicar el descuento por escalon de
    // subtotal (evita el doble descuento). Se conserva envio gratis a sucursal.
    const tier = isWholesaleClient(clientType)
      ? { id: clientType, name: null, discount: 0, freeShipping: false, freeToBranch: true, next: null }
      : getPricingTier(subtotal, envio.gratisSucursalDesde);
    const tierDiscAmt = Math.round(subtotal * tier.discount);
    const afterTier = subtotal - tierDiscAmt;
    const couponDiscAmt = cupon
      ? cupon.type === "fixed"
        ? Math.min(cupon.value, afterTier)
        : Math.round(afterTier * cupon.value / 100)
      : 0;
    const couponFreeShipping = (cupon && cupon.appliesToShipping) || false;
    const isFreeShipping = tier.freeShipping || couponFreeShipping;
    // Sucursal y domicilio se evalúan cada uno por su cuenta, gratis si se cumple
    // CUALQUIERA de sus condiciones (nivel mayorista, o el piso por subtotal).
    // Domicilio varía por zona; sucursal es un monto plano. Local: siempre gratis.
    const isFreeSucursal  = isFreeShipping || tier.freeToBranch || subtotal >= envio.gratisSucursalDesde;
    const isFreeDomicilio = isFreeShipping || subtotal >= envio.gratisDomicilioDesde;
    const zona = zonaEnvio(zonaId, envio.zonas);
    let shippingCost = 0;
    if (entregaTipo === "sucursal") shippingCost = isFreeSucursal ? 0 : envio.costoSucursal;
    else if (entregaTipo === "domicilio") shippingCost = isFreeDomicilio ? 0 : zona.costo;
    const total = afterTier - couponDiscAmt + shippingCost;
    const minPedido = isWholesaleClient(clientType) ? (MIN_PEDIDO[clientType] || 0) : 0;
    return {
      envio, tier, tierDiscAmt, afterTier, couponDiscAmt, couponFreeShipping, isFreeShipping,
      isFreeSucursal, isFreeDomicilio, zona, shippingCost, total,
      minPedido, belowMin: minPedido > 0 && subtotal < minPedido,
    };
  }

  // ---------- Medios de pago ----------
  // Los que ofrece el checkout. `mp: true` se cobra con Mercado Pago (Checkout
  // Pro, limitado a ese medio) y se confirma solo; la transferencia va a la
  // cuenta de la tienda y el cobro se registra a mano, como siempre.
  const MEDIOS_PAGO = [
    { id: "tarjeta",       label: "Tarjeta de crédito o débito",        mp: true },
    { id: "transferencia", label: "Transferencia bancaria",             mp: false },
    { id: "efectivo",      label: "Efectivo",                           mp: true, detalle: "En Rapipago o Pago Fácil" },
    { id: "mercadopago",   label: "Mercado Pago",                       mp: true },
    { id: "cuotas",        label: "Cuotas sin Tarjeta de Mercado Pago", mp: true },
  ];
  const cobraPorMP = (id) => MEDIOS_PAGO.some((m) => m.id === id && m.mp);
  const medioLabel = (id) => (MEDIOS_PAGO.find((m) => m.id === id) || {}).label || "";
  // Qué medios ve la clienta: se eligen en el panel (config.mediosPago). Sin
  // elegir, solo el Checkout de Mercado Pago. Con el cobro apagado, los que
  // pasan por Mercado Pago se esconden igual.
  const MEDIOS_PAGO_DEFAULT = ["mercadopago"];
  const mediosElegidos = (config) =>
    Array.isArray(config && config.mediosPago) ? config.mediosPago : MEDIOS_PAGO_DEFAULT;
  const mediosDisponibles = (config, mpActivo) => {
    const elegidos = mediosElegidos(config);
    return MEDIOS_PAGO.filter((m) => elegidos.includes(m.id) && (mpActivo || !m.mp));
  };

  // ---------- Pedido por WhatsApp ----------
  // Encargar por WhatsApp no pasa por Mercado Pago, así que esos pedidos se
  // ahorran la comisión y la tienda se la descuenta a la clienta. El porcentaje
  // se edita en el panel (Configuración → Cobros y envíos); el de fábrica es el
  // 4,21 % que Mercado Pago cobró en la mayoría de los cobros reales (3,49 % +
  // IVA). Con el cobro por Mercado Pago apagado no hay comisión que ahorrar y
  // no se descuenta nada.
  //
  // Solo toca los PRODUCTOS (después del escalón y el cupón), nunca el envío, y
  // NO entra en calcularPedido: el total que verifica el servidor antes de
  // cobrar por Mercado Pago sigue siendo el de lista. Este descuento existe
  // únicamente en el pedido enviado por WhatsApp.
  const WHATSAPP_PCT_DEFAULT = 4.21;
  function pctWhatsapp(config) {
    if (!config || !config.mercadoPagoActivo) return 0;
    const v = config.descuentoWhatsappPct;
    const n = v === undefined || v === null || v === "" ? WHATSAPP_PCT_DEFAULT : Number(v);
    return Number.isFinite(n) && n > 0 && n < 50 ? n : 0;
  }
  // Redondeo del precio por WhatsApp. El porcentaje exacto deja números como
  // $ 27.013 o $ 12.932; se lleva al número más redondo que haya cerca, para
  // arriba o para abajo: primero un múltiplo de 1.000, si no de 500, si no de
  // 100. Dos límites:
  //   - nunca se aleja más de $ 200 del precio exacto (WHATSAPP_REDONDEO_TOPE);
  //   - nunca mueve el descuento más de la mitad (en un producto barato $ 200
  //     serían más que el descuento entero), y siempre queda debajo de la lista.
  // Si ningún múltiplo de 100 entra en esos límites (montos muy chicos) queda
  // el precio exacto.
  const WHATSAPP_REDONDEO_TOPE = 200;
  function redondeoWhatsapp(exacto, lista) {
    const tolerancia = Math.min(WHATSAPP_REDONDEO_TOPE, (lista - exacto) / 2);
    for (const paso of [1000, 500, 100]) {
      const c = Math.round(exacto / paso) * paso;
      if (c > 0 && c < lista && Math.abs(c - exacto) <= tolerancia) return c;
    }
    return Math.round(exacto);
  }
  // Precio de un producto encargado por WhatsApp.
  const precioWhatsapp = (precio, pct) =>
    (pct > 0 && Number(precio) > 0 ? redondeoWhatsapp(Number(precio) * (1 - pct / 100), Number(precio)) : Number(precio));
  // Descuento de un pedido entero. `productos` = subtotal − escalón − cupón.
  // Se redondea el TOTAL de productos con la misma regla (no la suma de los
  // precios redondeados uno por uno): así el descuento del pedido nunca se
  // aleja más de $ 200 del porcentaje real, lleve los productos que lleve.
  const descuentoWhatsapp = (productos, pct) =>
    (pct > 0 && Number(productos) > 0 ? Math.max(Number(productos) - precioWhatsapp(productos, pct), 0) : 0);

  Object.assign(g, {
    WHATSAPP_PCT_DEFAULT, WHATSAPP_REDONDEO_TOPE, pctWhatsapp, redondeoWhatsapp, precioWhatsapp, descuentoWhatsapp,
    MEDIOS_PAGO, cobraPorMP, medioLabel, MEDIOS_PAGO_DEFAULT, mediosElegidos, mediosDisponibles,
    T_MAYORISTA, T_DISTRIBUIDOR, ENVIO_DEFAULT, envioDe, zonaEnvio, zonasPorCP, getPricingTier,
    MIN_PEDIDO, DESC_PCT, isWholesaleClient, priceForClient, motivoCuponInvalido, cuponExclusivo, calcularPedido,
  });
})(typeof window !== "undefined" ? window : globalThis);
