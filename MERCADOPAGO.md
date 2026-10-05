# Cobro con Mercado Pago

Al finalizar la compra, la clienta elige el **medio de pago** y toca **Realizar pedido**
(también puede seguir enviando el pedido por WhatsApp):

| Medio | Cómo se cobra | Se confirma |
|---|---|---|
| Tarjeta de crédito o débito | En la misma tienda, con el formulario de Mercado Pago embebido (si hay Public Key cargada; si no, checkout de Mercado Pago) | En el momento |
| Transferencia bancaria | Alias/CBU de la tienda (Configuración → Datos para transferencias); la clienta manda el comprobante por WhatsApp | A mano, en Control de pagos |
| Efectivo | Cupón de Mercado Pago para Rapipago o Pago Fácil | Solo, cuando lo paga |
| Mercado Pago | Checkout de Mercado Pago sin restricciones (saldo, etc.) | Solo |
| Cuotas sin Tarjeta de Mercado Pago | Checkout de Mercado Pago con Mercado Crédito | Solo |

Los cuatro medios de Mercado Pago aparecen solo cuando se enciende en el panel
(Configuración → Cobrar con Mercado Pago). Apagado, queda solo la transferencia. La lista de
medios vive en `precios.js` (`MEDIOS_PAGO`).

## Tarjeta en la misma tienda

Con la **Public Key** cargada (Configuración → Cobros y envíos → Mercado Pago), al elegir tarjeta
y tocar **Realizar pedido** se abre "Pagá con tarjeta" dentro de la tienda, con el formulario
oficial de Mercado Pago (Card Payment Brick): número, vencimiento, código, titular, DNI y cuotas.

- Los datos de la tarjeta se cargan en campos de Mercado Pago, que devuelven un token de un solo
  uso. Somos Setas nunca recibe el número de la tarjeta.
- `mp-crear-pago` (`accion: "tarjeta-pagar"`) cobra con ese token **el total recalculado en el
  servidor**, con clave de idempotencia, y registra el pago en el pedido en el momento.
- Aprobado → la clienta vuelve a la tienda con "¡Gracias! Tu pago fue aprobado" y el pedido queda
  confirmado. Rechazado → ve el motivo (fondos, código, vencimiento…) y puede probar con otra.
- El webhook igual recibe el aviso y no duplica el cobro.

Para probar con el token y la Public Key `TEST-`, usar las
[tarjetas de prueba](https://www.mercadopago.com.ar/developers/es/docs/checkout-bricks/additional-content/your-integrations/test/cards)
con titular `APRO` (aprobado) u `OTHE` (rechazado).

## Cómo funciona

1. La clienta completa sus datos, elige un medio de Mercado Pago y toca **Realizar pedido**.
2. La tienda guarda el pedido (`pagoMetodo`: tarjeta, efectivo, mercadopago o cuotas; sin pagos) y llama a la función
   `mp-crear-pago`.
3. `mp-crear-pago` **recalcula el total** con el catálogo, los cupones y los envíos de la base
   (`precios.js`, el mismo que usa el carrito). Si no coincide con el pedido, no cobra. Si
   coincide, crea el cobro en Mercado Pago y la tienda manda a la clienta al checkout.
4. Cuando el pago cambia, Mercado Pago avisa a `mp-webhook`, que consulta el pago en la API
   de Mercado Pago y, si está aprobado:
   - agrega el cobro al pedido (método "Mercado Pago", comprobante `MP <id>`), así aparece en
     Control de pagos y Facturación;
   - pasa el pedido de **nuevo** a **confirmado**, salvo que el monto no alcance el total: ahí
     registra el cobro pero lo deja en nuevo y el panel lo marca "MP: monto distinto, revisar".
5. La clienta vuelve a `/?pago=<pedido>` y ve si el pago se aprobó, quedó en proceso o no se
   completó.

En la tabla de pedidos, cada pedido con Mercado Pago muestra su estado: sin pagar todavía,
pago en proceso, pagado, rechazado, devuelto o monto distinto. Una devolución o un
contracargo se marcan, pero el cobro no se borra solo: se corrige a mano.

Somos Setas y Vcore cobran en la **misma cuenta** de Mercado Pago. Cada tienda crea sus
cobros con su propio aviso (`ss:` y `vc:` en la referencia externa), así cada una registra
solo sus pagos.

## Puesta en marcha (una sola vez)

Desde la carpeta del proyecto, con la [CLI de Supabase](https://supabase.com/docs/guides/cli)
(`npx supabase …` sirve sin instalar nada):

```bash
npx supabase login
```

0. **Preparar la base** (una sola vez): correr `supabase/integraciones_schema.sql` en el editor
   SQL de Supabase. Crea la tabla privada donde el panel guarda los tokens.

1. **Token de Mercado Pago.** En [Tus integraciones](https://www.mercadopago.com.ar/developers/panel/app)
   crear una aplicación (Checkout Pro) y copiar el **Access Token de producción** (empieza con
   `APP_USR-`). Para probar primero, usar el de prueba (`TEST-`) con usuarios de prueba.
   Se pega en el panel: **Configuración → Cobros y envíos → Mercado Pago** (solo superadmin).
   El token nunca vuelve al navegador: el panel muestra si está cargado y sus últimos 4 caracteres.

   Si se prefiere la CLI, sigue sirviendo como antes (lo cargado en el panel tiene prioridad):

   ```bash
   npx supabase secrets set MP_ACCESS_TOKEN=APP_USR-… --project-ref muuqqbocpumdvhvxsigz
   ```

2. **Deployar las funciones.** Van sin verificación de JWT: la tienda llama con la
   publishable key y Mercado Pago no manda JWT. Las dos se protegen solas (solo actúan sobre
   pedidos nuevos sin pagar, y los pagos se consultan en Mercado Pago con nuestro token).

   ```bash
   npx supabase functions deploy mp-crear-pago --no-verify-jwt --project-ref muuqqbocpumdvhvxsigz
   npx supabase functions deploy mp-webhook --no-verify-jwt --project-ref muuqqbocpumdvhvxsigz
   ```

3. **Revisar** en Configuración → Cobros y envíos → "Qué falta": tiene que decir que las funciones
   están deployadas y que Mercado Pago acepta el token. Después, encender **Cobrar con Mercado Pago**.

4. **Probar** con un pedido chico real (o con el token `TEST-`) y verificar en Pedidos que
   quede "MP: pagado", confirmado y con el cobro en Control de pagos.

No hace falta configurar webhooks en el panel de Mercado Pago: cada cobro lleva su URL de
aviso. Opcional: si se configura la clave secreta de webhooks de la aplicación, cargarla en el panel
(o con `npx supabase secrets set MP_WEBHOOK_SECRET=…`) y la función valida la firma de cada aviso.

## Si se cambian las reglas de precio

`precios.js` (tienda) y `supabase/functions/_shared/precios.js` (servidor) tienen que ser
**el mismo archivo**. Si se toca uno, copiarlo al otro y volver a deployar `mp-crear-pago`.
Si quedan distintos, el servidor rechaza el pago con "los precios cambiaron": no cobra de
menos, pero la clienta no puede pagar hasta que se corrija.
