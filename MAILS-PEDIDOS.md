# Avisos por mail del estado de los pedidos

Cuando en el panel se mueve un pedido de estado, al cliente le llega un mail.
Este documento explica cómo dejarlo andando y qué mirar cuando algo falla.

---

## Qué hace

| Estado del pedido | Mail que sale |
|---|---|
| `nuevo` | **ninguno** — el pedido entra por WhatsApp, así que en ese momento la clienta ya está hablando con nosotros |
| `confirmado` | "Tu pedido está confirmado" + detalle completo |
| `preparacion` | "Ya lo estamos preparando" |
| `enviado` | "Tu pedido ya está en camino" (o "listo para retirar" si es retiro en local o dietética), con el seguimiento si se cargó |
| `entregado` | "Tu pedido llegó" + invitación a seguirnos en Instagram |
| `anulado` | **ninguno** — anular es una decisión interna; si hay que avisarle a la clienta se le habla, no se le manda un mail automático |

Reglas que ya están contempladas:

- **No se repite.** Cada envío queda registrado en `ss_order_emails`. Si un pedido
  retrocede de estado y vuelve a avanzar, el mail no se manda de nuevo.
- **Retroceder no avisa.** Volver un pedido a un estado anterior es una corrección
  nuestra; el cliente no tiene por qué enterarse.
- **Un pedido sin mail no rompe nada.** Los pedidos viejos pueden no tener email o
  tenerlo mal escrito: queda registrado como `omitido` y el cambio de estado se guarda igual.
- **Reenvío manual.** El botón "Avisos" en cada fila de la lista de pedidos abre el
  historial y permite mandar o remandar cualquiera de los cuatro avisos.

---

## Puesta en marcha

### 1. La tabla de registro

En el **SQL Editor** de Supabase (proyecto `muuqqbocpumdvhvxsigz`), correr una vez:

```
supabase/emails_schema.sql
```

Crea `ss_order_emails`, sus índices, las políticas de RLS y la vista
`ss_order_emails_ultimo`. Es idempotente: se puede volver a correr sin romper nada.

> La tabla se lee desde el panel pero **no se escribe desde el navegador**. Las filas
> las inserta únicamente la Edge Function con la service role key. Si el front pudiera
> escribir ahí, cualquiera podría marcar como avisado un mail que nunca salió.

### 2. Verificar el dominio en Brevo

Esto es lo que decide si los mails llegan a la bandeja de entrada o al spam, y
**hay que hacerlo antes de mandar el primero**.

En Brevo: **Senders, Domains & Dedicated IPs → Domains → Add a domain** →
`somossetas.com.ar`. Brevo devuelve tres registros para cargar en el DNS del dominio:

| Tipo | Nombre | Para qué |
|---|---|---|
| TXT | `brevo-code` (en la raíz) | le prueba a Brevo que el dominio es nuestro |
| TXT | `mail._domainkey` | DKIM: firma criptográfica de cada mail |
| TXT | raíz del dominio (`@`) | SPF: `v=spf1 include:spf.brevo.com mx ~all` |

**Copiar los valores exactos que muestra el panel de Brevo**, no los de este
documento: el DKIM es único por dominio.

Conviene sumar también DMARC, que es lo que Gmail y Outlook miran cada vez con más peso:

| Tipo | Nombre | Valor |
|---|---|---|
| TXT | `_dmarc` | `v=DMARC1; p=none; rua=mailto:hola@somossetas.com.ar` |

`p=none` es a propósito para arrancar: monitorea sin bloquear nada. Después de unas
semanas sin sorpresas se puede endurecer a `p=quarantine`.

> **Si ya existe un registro SPF en la raíz, no agregar un segundo.** Dos registros SPF
> en un dominio invalidan los dos y todos los mails empiezan a fallar. Hay que editar el
> que ya está y sumarle `include:spf.brevo.com` adentro.

La propagación tarda entre unos minutos y unas horas. Brevo marca el dominio en verde
cuando lo reconoce.

### 3. Crear la casilla y la API key

- Casilla remitente: `pedidos@somossetas.com.ar`. Tiene que existir de verdad y que
  alguien la lea: **el mail invita a responderlo**, y las respuestas van a caer ahí.
- API key: en Brevo, **SMTP & API → API Keys → Generate a new API key**. Empieza con
  `xkeysib-`. No va al repositorio: se pega en el panel, **Configuración → Cobros y envíos →
  Avisos por mail** (solo superadmin, junto con el mail remitente). Requiere haber corrido
  `supabase/integraciones_schema.sql`. El panel nunca la vuelve a mostrar completa.

### 4. Desplegar la función

Con la [Supabase CLI](https://supabase.com/docs/guides/cli) instalada:

```bash
supabase login
supabase link --project-ref muuqqbocpumdvhvxsigz

supabase functions deploy send-order-email
```

Si la clave y el remitente no se cargan en el panel, la función sigue leyendo los
secretos de antes (`supabase secrets set BREVO_API_KEY=… MAIL_FROM=… MAIL_FROM_NAME=… MAIL_REPLY_TO=…`).
Lo cargado en el panel tiene prioridad.

### 5. Probar antes de que lo vea un cliente

1. Crear un pedido de prueba en la tienda con **tu propio email**.
2. En el panel, moverlo a `confirmado`. Debería llegarte el mail y la fila del pedido
   pasar a mostrar la etiqueta verde **AVISADO**.
3. Moverlo a `enviado`: se abre el pedido de seguimiento, cargá cualquier número y
   confirmá. Revisá que el número aparezca dentro del mail.
4. Volverlo a `confirmado` y avanzarlo otra vez: **no tiene que llegar un segundo mail**.
   Si llega, la tabla de registro no se creó bien.
5. Mandar uno a [mail-tester.com](https://www.mail-tester.com) y confirmar que da 9/10
   o más. Menos que eso casi siempre es DNS a medio propagar.

---

## Cómo está armado

```
supabase/
  emails_schema.sql                    tabla de registro + RLS
  functions/send-order-email/
    index.ts                           permisos, deduplicación, envío, registro
    templates.ts                       los cuatro mails
```

En el front:

- `store.jsx` → `sendOrderEmail()`, `orderEmails`, `emailDe()`. `updateOrderStatus()`
  dispara el aviso **después** de que el guardado confirma: si el pedido no llegó a la
  base, avisarle al cliente sería mentirle.
- `admin.jsx` → `AvisoTag` (la etiqueta en la fila), `SeguimientoModal` (el número de
  seguimiento antes de marcar como enviado) y `AvisosModal` (historial y reenvío).

**Por qué el envío vive en el servidor y no en el navegador:** la tienda corre con Babel
en el browser, o sea que todo su JavaScript es público. Una API key de Brevo puesta ahí
la lee cualquiera y le sirve para mandar mails desde el dominio de Somos Setas. Además,
el panel manda apenas `{ orderId, status }`: el destinatario y el cuerpo del mail los
resuelve la función leyendo la fila real del pedido, así que nada de lo que venga del
navegador termina dentro de un mail sin pasar por la base.

---

## Cuando algo falla

| Síntoma | Dónde mirar |
|---|---|
| La etiqueta queda en **sin avisar** | La función no respondió. `supabase functions logs send-order-email` |
| Sale **falló** | Pasar el mouse por encima: el error de Brevo está en el tooltip. Suele ser el dominio sin verificar o la key vencida |
| Sale **sin mail** | El pedido no tiene email, o lo tiene mal escrito. Corregirlo en la ficha y reenviar desde "Avisos" |
| Los mails caen en spam | DNS. Correr mail-tester y revisar SPF, DKIM y DMARC |
| Llegan mails duplicados | La tabla `ss_order_emails` no existe o el RLS bloquea la lectura de la función |

Todo lo que se mandó queda en `ss_order_emails`, con quién lo disparó y cuándo:

```sql
select * from public.ss_order_emails order by sent_at desc limit 50;
```
