// La cotización simple de un proyecto, por correo, al cliente (migración 244).
//
// Hernán, 29/12/2026: «hay veces que se debe mandar cotizaciones muy simples.
// No es un presupuesto sino algo de pocas líneas».
//
// Sale solo al correo que quedó escrito en la cotización: de la pantalla no
// llega ninguna dirección. El cuerpo se arma acá, con las líneas como están en
// la base; de la pantalla llega el PDF ya armado, que va adjunto. La respuesta
// del cliente le llega a quien la mandó. Al salir, la cotización queda
// «enviada». En una vista previa o sobre una base de pruebas no sale nada
// (_vistaPrevia.js).
//
// CON ANEXOS EL PDF PESA (Hernán, 02/01/2027: «poner anexos… una foto
// referencial o un plano»). Uno que no entra en el pedido llega subido al
// depósito, y acá se toma de ahí: va adjunto si entra en un correo y, si no,
// con un botón para descargarlo. La ruta se revisa: tiene que ser el PDF de
// ESA cotización, porque el servidor manda por correo lo que le digan.
//
// POST { cotizacionId, pdf (base64), nombre }   o   { cotizacionId, ruta, nombre }

import { rest, deposito, SUPABASE_URL, configurado, usuarioDeToken } from "./_supabase.js";
import { enviarCorreo, plantilla, esc } from "./_correo.js";

const json = async r => (r.ok ? (await r.json().catch(() => [])) || [] : []);
const esCorreo = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || "").trim());
const TOPE_DEL_PDF = 6 * 1024 * 1024;   // en base64: una hoja con el logo pesa cien veces menos
/** Hasta cuántos bytes de PDF van como adjunto; más que eso, va el enlace. */
export const TOPE_DEL_ADJUNTO = 15 * 1024 * 1024;
const enMegas = bytes => `${((Number(bytes) || 0) / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;

/** La misma regla que la pantalla (cotizacionSimple.js): el PDF subido para mandar ESA cotización. */
export function esRutaDelPdf(ruta, c) {
  const obra = Number(c?.obra_id), id = Number(c?.id);
  if (!Number.isInteger(obra) || obra <= 0 || !Number.isInteger(id) || id <= 0) return false;
  return new RegExp(`^cotizaciones/${obra}/${id}-[0-9]{10,16}\\.pdf$`).test(String(ruta || ""));
}

/**
 * El PDF que la pantalla subió al depósito para mandar.
 * @returns { contenido } en base64 si entra como adjunto, { descarga: { url, peso } } si no, o { error }
 */
async function pdfDelDeposito(ruta, c) {
  if (!esRutaDelPdf(ruta, c)) return { error: "Ese archivo no es el PDF de esta cotización." };
  // Un enlace de treinta días: sirve para tomarlo ahora y, si va como enlace, es el que recibe el cliente.
  const r = await deposito("object/sign/task-files", { method: "POST", body: JSON.stringify({ expiresIn: 60 * 60 * 24 * 30, paths: [ruta] }) });
  const firmados = r.ok ? await r.json().catch(() => null) : null;
  const firmado = Array.isArray(firmados) ? firmados.find(x => x?.signedURL)?.signedURL : null;
  if (!firmado) return { error: "No se encontró el PDF de la cotización en el depósito. Probá mandarla de nuevo." };
  const url = `${SUPABASE_URL}/storage/v1${firmado}`;
  const archivo = await fetch(url);
  if (!archivo.ok) return { error: "No se pudo leer el PDF de la cotización del depósito. Probá mandarla de nuevo." };
  const anunciado = Number(archivo.headers?.get?.("content-length")) || 0;
  if (anunciado > TOPE_DEL_ADJUNTO) return { descarga: { url, peso: enMegas(anunciado) } };
  const bytes = Buffer.from(await archivo.arrayBuffer());
  if (!bytes.length || bytes.subarray(0, 5).toString("latin1") !== "%PDF-") return { error: "Lo que llegó al depósito no es un PDF. Probá mandarla de nuevo." };
  if (bytes.length > TOPE_DEL_ADJUNTO) return { descarga: { url, peso: enMegas(bytes.length) } };
  return { contenido: bytes.toString("base64") };
}

// Las mismas cuentas que la pantalla (src/modules/controlObra/cotizacionSimple.js):
// si cambia una, cambia la otra. Una prueba las compara.
const n = v => Number(v) || 0;
const c2 = v => Math.round((n(v) + Number.EPSILON) * 100) / 100;
const plata = v => `$${c2(v).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const cantidad = v => n(v).toLocaleString("es-EC", { maximumFractionDigits: 2 });
const codigoDe = c => `COT-${String(n(c?.numero)).padStart(2, "0")}`;
const valen = (lineas = []) => lineas.filter(l => String(l.descripcion || "").trim());
export function totalesDeLaCotizacion(lineas = [], ivaPct = 0) {
  const subtotal = c2(valen(lineas).reduce((s, l) => s + c2(n(l.cantidad) * n(l.precio_unitario)), 0));
  const iva = c2(subtotal * n(ivaPct) / 100);
  return { subtotal, iva, total: c2(subtotal + iva) };
}
const diaLargo = d => (/^\d{4}-\d{2}-\d{2}/.test(String(d || ""))
  ? new Date(`${String(d).slice(0, 10)}T12:00:00Z`).toLocaleDateString("es-EC", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "");
function valeHasta(c) {
  const dias = n(c?.validez_dias);
  if (!/^\d{4}-\d{2}-\d{2}/.test(String(c?.fecha || "")) || dias <= 0) return "";
  const d = new Date(`${String(c.fecha).slice(0, 10)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Lo que le llega al cliente. Sin red, para poder probarlo y mirarlo. */
export function correoDeLaCotizacion({ cotizacion: c, lineas = [], proyecto = "", quien = null, descarga = null }) {
  const t = totalesDeLaCotizacion(lineas, c.iva_pct), conIva = n(c.iva_pct) > 0, hasta = valeHasta(c), codigo = codigoDe(c);
  const celda = "padding:7px 8px;border-top:1px solid #F3F4F6;vertical-align:top";
  const filas = valen(lineas).map(l => `<tr>
      <td style="${celda};color:#111827">${esc(l.descripcion)}</td>
      <td style="${celda};text-align:right;white-space:nowrap;color:#6B7280">${esc(cantidad(l.cantidad))}${l.unidad ? ` ${esc(l.unidad)}` : ""}</td>
      <td style="${celda};text-align:right;white-space:nowrap;color:#6B7280">${plata(l.precio_unitario)}</td>
      <td style="${celda};text-align:right;white-space:nowrap;color:#111827">${plata(c2(n(l.cantidad) * n(l.precio_unitario)))}</td>
    </tr>`).join("");
  const suma = (k, v, fuerte = false) => `<tr>
      <td colspan="3" style="padding:6px 8px;text-align:right;color:${fuerte ? "#0F3D3E" : "#6B7280"};${fuerte ? "font-weight:700;border-top:2px solid #0F3D3E" : ""}">${esc(k)}</td>
      <td style="padding:6px 8px;text-align:right;white-space:nowrap;color:${fuerte ? "#0F3D3E" : "#111827"};${fuerte ? "font-weight:700;border-top:2px solid #0F3D3E" : ""}">${plata(v)}</td>
    </tr>`;
  const primero = String(c.para_quien || "").trim();
  return {
    asunto: [`Cotización ${codigo}`, proyecto, c.titulo].map(x => String(x || "").trim()).filter(Boolean).join(" · "),
    html: plantilla({
      titulo: `Cotización ${codigo}`,
      subtitulo: [proyecto, c.titulo].map(x => String(x || "").trim()).filter(Boolean).join(" · "),
      cuerpo: `
        <p style="margin:0 0 12px">${primero ? `${esc(primero)}:` : "Buen día:"}</p>
        <p style="margin:0 0 14px">Le enviamos la cotización <strong>${esc(codigo)}</strong>${proyecto ? ` del proyecto ${esc(proyecto)}` : ""}: ${esc(c.titulo || "")}. ${descarga ? `El PDF, con sus anexos, pesa ${esc(descarga.peso)} y no entra como adjunto en un correo. Se descarga desde acá:` : "El PDF va adjunto a este correo."}</p>
        ${descarga ? `<p style="margin:0 0 16px"><a href="${descarga.url}" style="display:inline-block;background:#0F3D3E;color:#fff;text-decoration:none;
          padding:10px 18px;border-radius:7px;font-size:14px;font-weight:700">Descargar la cotización (PDF)</a>
          <span style="display:block;font-size:12px;color:#6B7280;margin-top:6px">El enlace vale 30 días.</span></p>` : ""}
        <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;font-size:13px;border-collapse:collapse">
          <tr>
            <th style="padding:6px 8px;text-align:left;font-size:11px;color:#6B7280">DESCRIPCIÓN</th>
            <th style="padding:6px 8px;text-align:right;font-size:11px;color:#6B7280">CANTIDAD</th>
            <th style="padding:6px 8px;text-align:right;font-size:11px;color:#6B7280">P. UNITARIO</th>
            <th style="padding:6px 8px;text-align:right;font-size:11px;color:#6B7280">TOTAL</th>
          </tr>
          ${filas}
          ${conIva ? suma("Subtotal", t.subtotal) + suma(`IVA ${cantidad(c.iva_pct)} %`, t.iva) : ""}
          ${suma("TOTAL", t.total, true)}
        </table>
        ${conIva ? "" : `<p style="margin:10px 0 0;color:#6B7280;font-size:12.5px">Los precios no incluyen IVA.</p>`}
        ${hasta ? `<p style="margin:14px 0 0"><strong>Esta cotización vale hasta el ${esc(diaLargo(hasta))}.</strong></p>` : ""}
        ${String(c.nota || "").trim() ? `<p style="margin:12px 0 0;white-space:pre-wrap">${esc(String(c.nota).trim())}</p>` : ""}
        <p style="margin:16px 0 0">Para aprobarla o consultar algo, responda a este correo${quien?.nombre ? `: le llega a ${esc(quien.nombre)}` : ""}.</p>`,
      pie: "Correo enviado desde FOREMAN · HCA Studio.",
    }),
  };
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Método no permitido" });
  if (!configurado()) return res.status(500).json({ error: "Falta la llave de la base en el servidor." });
  const cuenta = await usuarioDeToken(req);
  if (!cuenta) return res.status(401).json({ error: "Tu sesión venció. Volvé a entrar a FOREMAN." });

  const id = Number(req.body?.cotizacionId);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "Falta la cotización." });
  const pdf = String(req.body?.pdf || "");
  // O llega el PDF, o la ruta del que se subió al depósito porque no entraba en el pedido.
  const ruta = String(req.body?.ruta || "");
  if (!ruta) {
    // Tiene que ser un PDF de verdad («%PDF-» en base64) y de un tamaño razonable.
    if (!pdf.startsWith("JVBERi0") || !/^[A-Za-z0-9+/=]+$/.test(pdf.slice(0, 4000))) return res.status(400).json({ error: "Falta el PDF de la cotización." });
    if (pdf.length > TOPE_DEL_PDF) return res.status(200).json({ ok: false, error: "El PDF pesa demasiado para un correo." });
  }

  const [c] = await json(await rest(`cotizaciones_simples?id=eq.${id}&select=id,obra_id,numero,titulo,para_quien,para_correo,fecha,validez_dias,iva_pct,nota,estado`));
  if (!c) return res.status(404).json({ error: "No se encontró la cotización." });
  if (!["borrador", "enviada"].includes(c.estado)) return res.status(200).json({ ok: false, error: "Esta cotización ya tiene la respuesta del cliente: no se vuelve a mandar." });
  if (!esCorreo(c.para_correo)) return res.status(200).json({ ok: false, error: "Falta el correo del cliente: escribilo en «Correo»." });
  const correo = String(c.para_correo).trim().toLowerCase();

  const usuarioId = Number(cuenta.app_metadata?.usuario_id) || 0;
  const [lineas, [obra], [quien]] = await Promise.all([
    json(await rest(`cotizacion_simple_lineas?cotizacion_id=eq.${id}&select=descripcion,unidad,cantidad,precio_unitario,orden,id&order=orden,id`)),
    json(await rest(`obras?id=eq.${Number(c.obra_id)}&select=id,nombre,lead_id&limit=1`)),
    usuarioId ? json(await rest(`usuarios?id=eq.${usuarioId}&select=id,nombre,email&limit=1`)) : [],
  ]);
  if (!valen(lineas).length) return res.status(200).json({ ok: false, error: "La cotización no tiene líneas." });
  // El nombre que manda es el del proyecto, como en toda la app.
  let proyecto = obra?.nombre || "";
  if (obra?.lead_id) {
    const [lead] = await json(await rest(`leads?id=eq.${Number(obra.lead_id)}&select=nombre&limit=1`));
    if (lead?.nombre) proyecto = lead.nombre;
  }

  let contenido = pdf, descarga = null;
  if (ruta) {
    const delDeposito = await pdfDelDeposito(ruta, c);
    if (delDeposito.error) return res.status(200).json({ ok: false, error: delDeposito.error });
    contenido = delDeposito.contenido || ""; descarga = delDeposito.descarga || null;
  }

  const { asunto, html } = correoDeLaCotizacion({ cotizacion: c, lineas, proyecto, quien, descarga });
  const nombre = String(req.body?.nombre || "").replace(/[^A-Za-z0-9 ._-]+/g, " ").trim().slice(0, 90) || `Cotizacion ${codigoDe(c)}.pdf`;
  const r = await enviarCorreo({
    to: [correo], subject: asunto, html, adjuntos: descarga ? [] : [{ filename: /\.pdf$/i.test(nombre) ? nombre : `${nombre}.pdf`, content: contenido }],
    responderA: esCorreo(quien?.email) ? [String(quien.email).trim()] : null,
  });
  if (!r?.ok) return res.status(200).json({ ok: false, error: r?.error || "No salió el correo.", ...(r?.vistaPrevia ? { vistaPrevia: true } : {}) });

  // Queda anotado que salió y a dónde. Una que ya tiene respuesta no vuelve atrás.
  await rest(`cotizaciones_simples?id=eq.${id}&estado=in.(borrador,enviada)`, {
    method: "PATCH", body: JSON.stringify({ estado: "enviada", enviada_at: new Date().toISOString(), enviada_a: correo }),
  });
  return res.status(200).json({ ok: true, correo, comoFue: descarga ? "enlace" : "adjunto" });
}
