// Enviar correo desde el servidor. Lo comparten el informe del pipeline y el
// resumen diario; el módulo de caja chica tiene el suyo de antes.

import { noSaleNada, MOTIVO } from "./_vistaPrevia.js";
import { avisarFalla } from "./_errores.js";

/**
 * @param responderA  a quién le llega la respuesta. Hace falta cuando el
 *   correo pide una: el remitente es una casilla de avisos que nadie lee, así
 *   que sin esto "respondé si algo no está bien" es una invitación al vacío.
 * @param copia  a quién va con copia (a la vista de quien lo recibe): lo pide
 *   quien manda algo al cliente y lo quiere tener también en su correo.
 */
export async function enviarCorreo({ to, subject, html, adjuntos, responderA, copia }) {
  const destinatarios = (Array.isArray(to) ? to : [to]).filter(Boolean);
  if (!destinatarios.length) return { ok: false, error: "sin destinatarios" };
  if (!process.env.RESEND_API_KEY) return { ok: false, error: "falta RESEND_API_KEY" };
  // En una vista previa o sobre la base de pruebas no sale (_vistaPrevia.js).
  if (noSaleNada()) return { ok: false, error: MOTIVO, vistaPrevia: true };
  const conCopia = [].concat(copia || []).filter(Boolean);

  // SI EL PEDIDO SE CAE, SE CUENTA. `fetch` no devuelve un error: lo lanza, y
  // lo que se lanza acá arriba se lleva puesta la función entera. Del otro
  // lado eso no es "el correo falló": es un 500 sin una palabra adentro,
  // porque un corte del servidor no devuelve JSON. Pasó mandando un acta con
  // el PDF adjunto y no hubo manera de saber qué había sido.
  let r;
  try {
    r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + process.env.RESEND_API_KEY },
    // adjuntos: [{ filename, content }] con el contenido en base64.
    body: JSON.stringify({
      from: "FOREMAN <notificaciones@hcastudio.com>", to: destinatarios, subject, html,
      ...(conCopia.length ? { cc: conCopia } : {}),
      ...(responderA ? { reply_to: responderA } : {}),
      ...(adjuntos?.length ? { attachments: adjuntos } : {}),
    }),
    });
  } catch (e) {
    avisarFalla({ tipo: "Correo", titulo: "No salió un correo: no se pudo hablar con Resend", donde: "correo" });
    return { ok: false, error: `no se pudo hablar con el servidor de correo: ${e?.message || e}`
      + (adjuntos?.length ? ". Suele ser el adjunto: si el PDF pesa mucho, la conexión se corta antes de terminar de subirlo." : "") };
  }
  const datos = await r.json().catch(() => ({}));
  // Solo el nombre del error: el mensaje de Resend puede traer la dirección.
  if (!r.ok) avisarFalla({ tipo: "Correo", titulo: `No salió un correo: Resend respondió ${r.status}`, donde: "correo", datos: { estado: r.status, codigo: datos.name } });
  return r.ok ? { ok: true, enviadoA: destinatarios, id: datos.id } : { ok: false, error: datos.message || `Resend rechazó el envío (${r.status})` };
}

/**
 * Qué pasó de verdad con un correo ya mandado.
 *
 * Mandar devuelve un identificador y un 200 aunque el correo NO vaya a salir:
 * si la dirección está en la lista de suprimidos —porque rebotó alguna vez o
 * porque alguien marcó un aviso como spam—, Resend acepta el pedido y después
 * lo descarta. Visto desde acá, un envío que nunca ocurre se ve idéntico a uno
 * entregado.
 *
 * Eso convirtió un diagnóstico en una mentira: el botón de prueba decía "salió"
 * mientras los correos de dos personas se descartaban en silencio hacía
 * semanas. Por eso se vuelve a preguntar.
 */
export async function estadoDeCorreo(id) {
  if (!id || !process.env.RESEND_API_KEY) return null;
  try {
    const r = await fetch(`https://api.resend.com/emails/${id}`, {
      headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY },
    });
    if (!r.ok) return null;
    const d = await r.json();
    return d?.last_event || d?.status || null;
  } catch {
    return null;
  }
}

const escapar = t => String(t ?? "").replace(/[<>&]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]));

/** El mismo marco para todos los correos: título, cuerpo y una nota al pie. */
export const PIE = "Correo automático de FOREMAN · HCA Studio. No respondas a este mensaje: nadie lo lee. Lo que tengas que decir, escríbelo en FOREMAN.";

// El logo vive en el depósito público, que para esto existe: en un correo
// un enlace que caduca se vería roto.
export const LOGO = "https://qxoincfvscvbqvoxamdi.supabase.co/storage/v1/object/public/publico/empresa/logo.png";

export function plantilla({ titulo, subtitulo, cuerpo, pie = PIE }) {
  return `
  <div style="font-family:Inter,Helvetica,Arial,sans-serif;max-width:560px;margin:0 auto">
    <div style="background:#0F3D3E;padding:16px 22px;border-radius:8px 8px 0 0">
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin-bottom:10px">
        <tr>
          <td style="padding-right:9px"><img src="${LOGO}" alt="HCA Studio" width="26" height="26" style="display:block;border-radius:5px;background:#fff" /></td>
          <td style="color:#fff;font-size:13px;font-weight:700;letter-spacing:.3px">FOREMAN <span style="color:#B7CBCB;font-weight:400">de HCA Studio</span></td>
        </tr>
      </table>
      <div style="color:#fff;font-size:17px;font-weight:700">${escapar(titulo)}</div>
      ${subtitulo ? `<div style="color:#B7CBCB;font-size:13px;margin-top:3px">${escapar(subtitulo)}</div>` : ""}
    </div>
    <div style="background:#fff;border:1px solid #E5E7EB;border-top:none;padding:22px;border-radius:0 0 8px 8px;color:#374151;font-size:14px;line-height:1.65">
      ${cuerpo}
      <div style="margin-top:22px;padding-top:12px;border-top:1px solid #F3F4F6;color:#9CA3AF;font-size:11px">${escapar(pie)}</div>
    </div>
  </div>`;
}

/** Texto libre de NOVA a HTML: respeta párrafos y viñetas, sin dejar pasar etiquetas. */
export function texto2html(texto) {
  const lineas = String(texto || "").split("\n").map(l => l.trim()).filter(Boolean);
  let html = "", enLista = false;
  for (const l of lineas) {
    const vinheta = /^[-*·•]\s+/.test(l);
    if (vinheta && !enLista) { html += "<ul style='margin:8px 0;padding-left:18px'>"; enLista = true; }
    if (!vinheta && enLista) { html += "</ul>"; enLista = false; }
    html += vinheta ? `<li style="margin:3px 0">${escapar(l.replace(/^[-*·•]\s+/, ""))}</li>`
                    : `<p style="margin:0 0 10px">${escapar(l)}</p>`;
  }
  if (enLista) html += "</ul>";
  return html;
}

export const esc = escapar;
