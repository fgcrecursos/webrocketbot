// =====================================================================
// SOMOS SETAS — Plantillas de los mails de estado de pedido
// =====================================================================
// Las plantillas viven ACÁ, en el servidor, y no en el navegador. El panel solo
// manda { orderId, status }: nunca el destinatario ni el cuerpo del mail. Si el
// contenido se armara en el front, cualquiera con la consola abierta podría
// mandar el mail que quisiera desde el dominio de Somos Setas.
//
// Maquetado con tablas y estilos en línea a propósito: Gmail, Outlook y la app de
// iOS descartan <style> en el head y no entienden flexbox ni grid.
// =====================================================================

const MARCA = {
  naranja: "#ef7911",
  naranjaOscuro: "#c75e08",
  crema: "#F6F4E6",
  cremaSuave: "#EDEAD8",
  tinta: "#2E2D2C",
  tintaSuave: "#55534F",
  tintaTenue: "#6E6C66",
  linea: "#E0DCC6",
  verde: "#2a9d5c",
};

const SITIO = "https://somossetas.com.ar";
const LOGO = `${SITIO}/assets/logo-horizontal.png`;
const WHATSAPP_LINK = "https://wa.me/5492615509004";
const WHATSAPP_TEXTO = "+54 9 2615 50-9004";
const INSTAGRAM = "https://instagram.com/somos.setas";

export type Estado = "confirmado" | "preparacion" | "enviado" | "entregado";

export interface ItemPedido {
  productName?: string;
  presLabel?: string;
  price?: number;
  qty?: number;
}

export interface Pedido {
  id: string;
  ts?: number;
  name?: string;
  email?: string;
  domicilio?: string;
  city?: string;
  postalCode?: string;
  entregaTipo?: string;
  zonaEnvio?: string;
  items?: ItemPedido[];
  subtotal?: number;
  tierDiscAmt?: number;
  tierName?: string | null;
  couponCode?: string | null;
  couponDiscAmt?: number;
  // Pedido enviado por WhatsApp: descuento de la comisión de Mercado Pago.
  whatsappPct?: number;
  whatsappDescAmt?: number;
  shippingCost?: number;
  total?: number;
  remito?: { numero?: string } | null;
}

const plata = (n: unknown) =>
  "$ " + (Number(n) || 0).toLocaleString("es-AR", { maximumFractionDigits: 0 });

// Escapa lo que viene cargado por una persona (nombre, domicilio, seguimiento).
// Sin esto, un nombre con "<" rompe la maqueta del mail.
const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// El nombre de pila alcanza y suena mejor que el nombre completo en el saludo.
const primerNombre = (nombre?: string) => {
  const limpio = String(nombre || "").trim();
  if (!limpio) return "";
  return limpio.split(/\s+/)[0];
};

const numeroVisible = (p: Pedido) => esc(p.remito?.numero || p.id);

const entregaTexto = (p: Pedido) => {
  if (p.entregaTipo === "local") return "Retiro en el local";
  if (p.entregaTipo === "domicilio") return `Envío a domicilio${p.zonaEnvio ? ` — ${esc(p.zonaEnvio)}` : ""}`;
  if (p.entregaTipo === "dietetica") return "Retiro en dietética";
  return "Retiro en sucursal Andreani";
};

const domicilioTexto = (p: Pedido) => {
  const partes = [p.domicilio, p.city, p.postalCode ? `CP ${p.postalCode}` : ""].filter(Boolean);
  return partes.map(esc).join(", ");
};

// ---------------------------------------------------------------------
// Piezas de la maqueta
// ---------------------------------------------------------------------

const filaItem = (item: ItemPedido) => {
  const cant = Number(item.qty) || 0;
  const precio = Number(item.price) || 0;
  return `
  <tr>
    <td style="padding:10px 0;border-bottom:1px solid ${MARCA.linea};font-size:14px;color:${MARCA.tinta};line-height:1.4">
      ${esc(item.productName)}
      ${item.presLabel ? `<br><span style="font-size:12px;color:${MARCA.tintaTenue}">${esc(item.presLabel)}</span>` : ""}
    </td>
    <td style="padding:10px 0;border-bottom:1px solid ${MARCA.linea};font-size:14px;color:${MARCA.tintaSuave};text-align:center;white-space:nowrap">${cant}</td>
    <td style="padding:10px 0;border-bottom:1px solid ${MARCA.linea};font-size:14px;color:${MARCA.tinta};text-align:right;white-space:nowrap">${plata(precio * cant)}</td>
  </tr>`;
};

const filaTotal = (label: string, valor: string, opts: { fuerte?: boolean; color?: string } = {}) => `
  <tr>
    <td colspan="2" style="padding:${opts.fuerte ? "12px 0 0" : "6px 0 0"};font-size:${opts.fuerte ? "15px" : "13px"};font-weight:${opts.fuerte ? "700" : "400"};color:${opts.color || MARCA.tintaSuave};text-align:right">${label}</td>
    <td style="padding:${opts.fuerte ? "12px 0 0" : "6px 0 0"};font-size:${opts.fuerte ? "17px" : "13px"};font-weight:700;color:${opts.color || MARCA.tinta};text-align:right;white-space:nowrap">${valor}</td>
  </tr>`;

const bloqueDetalle = (p: Pedido) => {
  const items = (p.items || []).map(filaItem).join("");
  const tier = Number(p.tierDiscAmt) || 0;
  const cupon = Number(p.couponDiscAmt) || 0;
  const whatsapp = Number(p.whatsappDescAmt) || 0;
  const envio = Number(p.shippingCost) || 0;

  return `
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse">
    <tr>
      <th align="left"  style="padding:0 0 8px;font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:${MARCA.tintaTenue};font-weight:700;border-bottom:2px solid ${MARCA.tinta}">Producto</th>
      <th align="center" style="padding:0 0 8px;font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:${MARCA.tintaTenue};font-weight:700;border-bottom:2px solid ${MARCA.tinta}">Cant.</th>
      <th align="right" style="padding:0 0 8px;font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:${MARCA.tintaTenue};font-weight:700;border-bottom:2px solid ${MARCA.tinta}">Importe</th>
    </tr>
    ${items || `<tr><td colspan="3" style="padding:14px 0;text-align:center;color:${MARCA.tintaTenue};font-size:13px">Sin ítems cargados</td></tr>`}
    ${filaTotal("Subtotal", plata(p.subtotal))}
    ${tier > 0 ? filaTotal(`Descuento${p.tierName ? ` ${esc(p.tierName)}` : ""}`, "− " + plata(tier), { color: MARCA.verde }) : ""}
    ${cupon > 0 ? filaTotal(`Cupón${p.couponCode ? ` ${esc(p.couponCode)}` : ""}`, "− " + plata(cupon), { color: MARCA.verde }) : ""}
    ${whatsapp > 0 ? filaTotal(`Descuento por pedir por WhatsApp${p.whatsappPct ? ` (${Number(p.whatsappPct).toLocaleString("es-AR")}%)` : ""}`, "− " + plata(whatsapp), { color: MARCA.verde }) : ""}
    ${envio > 0 ? filaTotal("Envío", plata(envio)) : ""}
    ${filaTotal("Total", plata(p.total), { fuerte: true })}
  </table>`;
};

const bloqueEntrega = (p: Pedido, seguimiento?: string) => {
  const dom = domicilioTexto(p);
  const filas: string[] = [
    `<tr><td style="padding:2px 0;font-size:13px;color:${MARCA.tintaTenue};width:110px;vertical-align:top">Entrega</td>
         <td style="padding:2px 0;font-size:13px;color:${MARCA.tinta};font-weight:600">${entregaTexto(p)}</td></tr>`,
  ];
  if (dom && p.entregaTipo !== "local") {
    filas.push(`<tr><td style="padding:2px 0;font-size:13px;color:${MARCA.tintaTenue};vertical-align:top">Dirección</td>
                    <td style="padding:2px 0;font-size:13px;color:${MARCA.tinta}">${dom}</td></tr>`);
  }
  if (seguimiento) {
    filas.push(`<tr><td style="padding:2px 0;font-size:13px;color:${MARCA.tintaTenue};vertical-align:top">Seguimiento</td>
                    <td style="padding:2px 0;font-size:13px;color:${MARCA.tinta};font-weight:600">${esc(seguimiento)}</td></tr>`);
  }
  return `
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
         style="border-collapse:collapse;background:${MARCA.cremaSuave};border-radius:10px">
    <tr><td style="padding:14px 16px">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${filas.join("")}</table>
    </td></tr>
  </table>`;
};

// El envoltorio: cabecera con logo, cuerpo y pie. Todo lo que cambia entre
// estados entra por `cuerpo`; el resto es igual en los cuatro mails.
const envoltorio = (opts: {
  titulo: string;
  bajada: string;
  pedido: Pedido;
  cuerpo: string;
}) => `<!DOCTYPE html>
<html lang="es"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(opts.titulo)}</title>
</head>
<body style="margin:0;padding:0;background:${MARCA.crema};-webkit-font-smoothing:antialiased">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:${MARCA.crema}">
  <tr><td align="center" style="padding:28px 14px">

    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
           style="max-width:580px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid ${MARCA.linea}">

      <!-- Cabecera -->
      <tr><td align="center" style="padding:26px 24px 20px;background:${MARCA.crema};border-bottom:1px solid ${MARCA.linea}">
        <img src="${LOGO}" alt="Somos Setas" width="150"
             style="display:block;width:150px;max-width:60%;height:auto;border:0">
      </td></tr>

      <!-- Título -->
      <tr><td style="padding:28px 28px 0">
        <h1 style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:24px;line-height:1.25;color:${MARCA.tinta};font-weight:700">${opts.titulo}</h1>
        <p style="margin:10px 0 0;font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.55;color:${MARCA.tintaSuave}">${opts.bajada}</p>
      </td></tr>

      <!-- Cuerpo -->
      <tr><td style="padding:22px 28px 26px;font-family:Helvetica,Arial,sans-serif">
        ${opts.cuerpo}
      </td></tr>

      <!-- Pie de contacto -->
      <tr><td style="padding:20px 28px;background:${MARCA.crema};border-top:1px solid ${MARCA.linea};font-family:Helvetica,Arial,sans-serif">
        <p style="margin:0 0 10px;font-size:13px;line-height:1.55;color:${MARCA.tintaSuave}">
          ¿Alguna duda con este pedido? Respondé este mail o escribinos por WhatsApp
          al <a href="${WHATSAPP_LINK}" style="color:${MARCA.naranjaOscuro};font-weight:600;text-decoration:none">${WHATSAPP_TEXTO}</a>.
        </p>
        <p style="margin:0;font-size:12px;color:${MARCA.tintaTenue}">
          Pedido <strong style="color:${MARCA.tintaSuave}">${numeroVisible(opts.pedido)}</strong>
        </p>
      </td></tr>

    </table>

    <!-- Firma -->
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:580px">
      <tr><td align="center" style="padding:18px 20px 4px;font-family:Helvetica,Arial,sans-serif">
        <p style="margin:0;font-size:12px;color:${MARCA.tintaTenue};line-height:1.6">
          <a href="${SITIO}" style="color:${MARCA.tintaTenue};text-decoration:none">somossetas.com.ar</a>
          &nbsp;·&nbsp;
          <a href="${INSTAGRAM}" style="color:${MARCA.tintaTenue};text-decoration:none">@somos.setas</a>
        </p>
        <p style="margin:8px 0 0;font-size:11px;color:${MARCA.tintaTenue};line-height:1.5">
          Recibís este mail porque hiciste un pedido en Somos Setas.
        </p>
      </td></tr>
    </table>

  </td></tr>
</table>
</body></html>`;

// ---------------------------------------------------------------------
// Los cuatro mails
// ---------------------------------------------------------------------

interface Plantilla {
  asunto: string;
  html: string;
  texto: string;
}

// Versión en texto plano. No es un adorno: sin ella varios filtros suben el
// puntaje de spam del mail, y hay gente que lee con las imágenes bloqueadas.
const aTexto = (lineas: string[]) =>
  lineas.filter((l) => l !== null && l !== undefined).join("\n").trim() +
  `\n\n—\nSomos Setas · somossetas.com.ar\nWhatsApp ${WHATSAPP_TEXTO}\n`;

const resumenTexto = (p: Pedido) => {
  const items = (p.items || [])
    .map((i) => `  · ${i.qty || 0} × ${i.productName || ""}${i.presLabel ? ` (${i.presLabel})` : ""} — ${plata((Number(i.price) || 0) * (Number(i.qty) || 0))}`)
    .join("\n");
  return `${items}\n\n  Total: ${plata(p.total)}`;
};

export function plantilla(estado: Estado, p: Pedido, seguimiento?: string): Plantilla {
  const nombre = primerNombre(p.name);
  const hola = nombre ? `Hola ${esc(nombre)},` : "Hola,";
  const numero = numeroVisible(p);

  if (estado === "confirmado") {
    return {
      asunto: `Confirmamos tu pedido ${numero} — Somos Setas`,
      html: envoltorio({
        titulo: "Tu pedido está confirmado",
        bajada: `${hola} ya revisamos tu pedido y está todo en orden. Te dejamos el detalle para que lo tengas a mano.`,
        pedido: p,
        cuerpo: `
          ${bloqueDetalle(p)}
          <div style="height:22px"></div>
          ${bloqueEntrega(p)}
          <p style="margin:22px 0 0;font-size:14px;line-height:1.6;color:${MARCA.tintaSuave}">
            El próximo paso es que lo preparemos. Te vamos a ir avisando por acá a medida que avance.
          </p>`,
      }),
      texto: aTexto([
        nombre ? `Hola ${nombre},` : "Hola,",
        "",
        "Confirmamos tu pedido: está todo en orden.",
        "",
        `Pedido ${numero}`,
        resumenTexto(p),
        "",
        `Entrega: ${entregaTexto(p).replace(/<[^>]+>/g, "")}`,
        "",
        "Te vamos avisando a medida que avance.",
      ]),
    };
  }

  if (estado === "preparacion") {
    return {
      asunto: `Estamos preparando tu pedido ${numero} — Somos Setas`,
      html: envoltorio({
        titulo: "Ya lo estamos preparando",
        bajada: `${hola} tu pedido está en preparación. Lo estamos armando ahora.`,
        pedido: p,
        cuerpo: `
          ${bloqueEntrega(p)}
          <div style="height:22px"></div>
          ${bloqueDetalle(p)}
          <p style="margin:22px 0 0;font-size:14px;line-height:1.6;color:${MARCA.tintaSuave}">
            Cuando salga te mandamos otro aviso. Si necesitás cambiar algo, es buen momento para escribirnos.
          </p>`,
      }),
      texto: aTexto([
        nombre ? `Hola ${nombre},` : "Hola,",
        "",
        "Tu pedido está en preparación: lo estamos armando ahora.",
        "",
        `Pedido ${numero}`,
        resumenTexto(p),
        "",
        "Cuando salga te avisamos. Si necesitás cambiar algo, escribinos.",
      ]),
    };
  }

  if (estado === "enviado") {
    const esRetiro = p.entregaTipo === "local" || p.entregaTipo === "dietetica";
    return {
      asunto: esRetiro
        ? `Tu pedido ${numero} está listo para retirar — Somos Setas`
        : `Tu pedido ${numero} ya salió — Somos Setas`,
      html: envoltorio({
        titulo: esRetiro ? "Tu pedido está listo para retirar" : "Tu pedido ya está en camino",
        bajada: esRetiro
          ? `${hola} tu pedido ya está armado y esperándote en el punto de retiro.`
          : `${hola} tu pedido salió para la dirección que nos dejaste.`,
        pedido: p,
        cuerpo: `
          ${bloqueEntrega(p, seguimiento)}
          <div style="height:22px"></div>
          ${bloqueDetalle(p)}
          <p style="margin:22px 0 0;font-size:14px;line-height:1.6;color:${MARCA.tintaSuave}">
            ${esRetiro
              ? "Cuando pases a buscarlo, avisanos y lo dejamos listo."
              : "Si el envío tarda más de lo esperado o pasa cualquier cosa con la entrega, escribinos y lo seguimos con vos."}
          </p>`,
      }),
      texto: aTexto([
        nombre ? `Hola ${nombre},` : "Hola,",
        "",
        esRetiro
          ? "Tu pedido está listo para retirar."
          : "Tu pedido ya salió para la dirección que nos dejaste.",
        "",
        `Pedido ${numero}`,
        seguimiento ? `Seguimiento: ${seguimiento}` : "",
        resumenTexto(p),
      ]),
    };
  }

  // entregado
  return {
    asunto: `Tu pedido ${numero} fue entregado — Somos Setas`,
    html: envoltorio({
      titulo: "Tu pedido llegó",
      bajada: `${hola} nos figura como entregado. Gracias por elegirnos.`,
      pedido: p,
      cuerpo: `
        <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:${MARCA.tintaSuave}">
          Si algo no llegó como esperabas, contanos y lo resolvemos. Y si te gustó,
          nos ayuda un montón que lo cuentes.
        </p>
        <table role="presentation" cellpadding="0" cellspacing="0" border="0">
          <tr><td style="border-radius:8px;background:${MARCA.naranja}">
            <a href="${INSTAGRAM}"
               style="display:inline-block;padding:12px 22px;font-family:Helvetica,Arial,sans-serif;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none">
              Seguinos en Instagram
            </a>
          </td></tr>
        </table>
        <div style="height:24px"></div>
        ${bloqueDetalle(p)}`,
    }),
    texto: aTexto([
      nombre ? `Hola ${nombre},` : "Hola,",
      "",
      "Tu pedido nos figura como entregado. ¡Gracias por elegirnos!",
      "",
      `Pedido ${numero}`,
      resumenTexto(p),
      "",
      "Si algo no llegó como esperabas, contanos y lo resolvemos.",
    ]),
  };
}
