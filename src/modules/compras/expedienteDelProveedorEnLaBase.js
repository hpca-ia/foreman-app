import { supabase } from "../../lib/supabase";
import { enlacesArchivos } from "../../lib/archivos";
import { construirPDF } from "../../lib/exportar";
import { mostrarPdf } from "../../lib/abrirPdf";
import { nucleo } from "../../lib/proveedores";
import { armarExpedienteDelProveedor, rutaDelExpediente } from "./expedienteDelProveedor.js";
import { esCorreo } from "./transferencia.js";

// El expediente para el proveedor, con lo que hay en la base: abrirlo, o
// dejarlo en el depósito para que el servidor se lo mande por correo. Qué dice
// y qué no, en expedienteDelProveedor.js.

// Un correo más pesado que esto rebota en muchos servidores (viaja un tercio más grande).
const TOPE = 15 * 1024 * 1024;

const traer = async q => { const { data, error } = await q; return error ? [] : data || []; };

/** Las facturas de la orden: la suya y el anticipo que esa factura reemplazó. */
const susFacturas = async facturaId => [facturaId,
  ...(await traer(supabase.from("obra_facturas").select("id").eq("facturada_con_id", facturaId))).map(f => f.id)];

async function juntar(ordenId) {
  const [[orden], adjuntos, renglones, [datos]] = await Promise.all([
    traer(supabase.from("compras_solicitudes").select("id,descripcion,proveedor,estado,monto,monto_estimado,proforma_id,factura_id,aprobado_at").eq("id", ordenId)),
    traer(supabase.from("compras_adjuntos").select("*").eq("solicitud_id", ordenId).order("created_at")),
    traer(supabase.from("compras_items").select("id,solicitud_id,adjunto_id,orden,item,descripcion,cantidad,unidad,unitario,monto,aprobado")
      .eq("solicitud_id", ordenId).order("adjunto_id").order("orden")),
    traer(supabase.from("compras_transferencias").select("*").eq("solicitud_id", ordenId)),
  ]);
  const pagos = orden?.factura_id
    ? await traer(supabase.from("obra_pagos").select("*").in("factura_id", await susFacturas(orden.factura_id)).order("fecha")) : [];
  // De sus datos, solo a dónde entrega: la cuenta no va en ningún papel.
  return { orden, adjuntos, renglones, pagos, entrega: datos?.entrega || "" };
}

/** @returns { e, doc, faltan } — `faltan`: los papeles que no se pudieron traer — o { error } */
async function construir(ordenId, onProgreso) {
  onProgreso?.("Armando…");
  const e = armarExpedienteDelProveedor(await juntar(ordenId), { nucleo });
  if (e.vacio) return { error: e.porque };
  const urls = await enlacesArchivos(e.papeles.map(p => p.ruta));
  const faltan = [];
  const doc = await construirPDF({
    titulo: e.titulo, subtitulo: e.subtitulo, resumen: e.resumen, bloques: e.bloques, pie: e.pie,
    adjuntos: e.papeles.map((p, i) => ({ ...p, url: urls[i], siFalta: "Este archivo no se pudo incluir." })),
    onProgreso: (i, n) => onProgreso?.(`Papel ${i} de ${n}…`), onFalta: p => faltan.push(p),
  });
  return { e, doc, faltan };
}

const queFalta = faltan => `No se pudo abrir ${faltan.some(p => p.que === "factura") ? "su factura"
  : faltan.some(p => p.que === "cotizacion") ? "la cotización original" : "el comprobante de pago"}`;

/** Para mirarlo, o mandarlo por WhatsApp. @returns { error } o { ok, aviso } */
export async function abrirExpedienteDelProveedor(ordenId, { onProgreso } = {}) {
  const r = await construir(ordenId, onProgreso);
  if (r.error) return r;
  mostrarPdf(r.doc, `${r.e.nombreArchivo}.pdf`);
  return { ok: true, aviso: r.faltan.length ? `${queFalta(r.faltan)}: el documento salió sin ese papel.` : r.e.sinCotizacion || "" };
}

/**
 * PARA MANDARLO DESDE EL APARATO, por WhatsApp (Hernán, 17/12/2026: «un botón
 * de enviar por WhatsApp que abre el WhatsApp y se escoge el chat… hasta
 * configurar el API de WhatsApp»). Como para el correo: con un papel que no se
 * pudo traer no se arma, porque el proveedor recibiría una hoja que dice que falta.
 *
 * @returns { archivo, doc, nombre, titulo, aviso } o { error }
 */
export async function archivoDelExpedienteDelProveedor(ordenId, { onProgreso } = {}) {
  const r = await construir(ordenId, onProgreso);
  if (r.error) return r;
  if (r.faltan.length) return { error: `${queFalta(r.faltan)}: probá de nuevo en un rato` };
  const nombre = `${r.e.nombreArchivo}.pdf`;
  const archivo = new File([r.doc.output("blob")], nombre, { type: "application/pdf" });
  return { archivo, doc: r.doc, nombre, titulo: `${r.e.titulo} — HCA Studio`, aviso: r.e.sinCotizacion || "" };
}

// Lo que dura el enlace que va por WhatsApp desde la computadora.
export const DIAS_DEL_ENLACE = 30;

/**
 * EL ENLACE AL PDF, PARA WHATSAPP DESDE LA COMPUTADORA. La app de WhatsApp de
 * la Mac no deja que una página le adjunte un archivo: recibe solo texto.
 * Hernán eligió (17/12/2026) «mensaje con enlace al PDF» antes que bajarlo y
 * arrastrarlo. El PDF ya armado se guarda en la carpeta de la orden, con el
 * nombre de los que van por correo, y el enlace vence a los 30 días: quien
 * lo tenga puede verlo hasta entonces. Se abre en el visor, no se baja.
 *
 * @param doc  el PDF que armó archivoDelExpedienteDelProveedor
 * @returns { url, vence: Date } o { error }
 */
export async function enlaceDelExpediente(ordenId, doc, { dias = DIAS_DEL_ENLACE, ahora = Date.now() } = {}) {
  const ruta = rutaDelExpediente(ordenId, ahora);
  const deposito = supabase.storage.from("task-files");
  const { error } = await deposito.upload(ruta, doc.output("blob"), { contentType: "application/pdf", upsert: false });
  if (error) return { error: error.message || "no se pudo guardar el PDF" };
  const { data, error: sinFirma } = await deposito.createSignedUrl(ruta, dias * 86400);
  if (sinFirma || !data?.signedUrl) return { error: sinFirma?.message || "no se pudo armar el enlace" };
  return { url: data.signedUrl, vence: new Date(ahora + dias * 86400000) };
}

/**
 * Dejarlo listo para el correo. Con un papel que no se pudo traer no se manda:
 * el proveedor recibiría una hoja que dice que falta.
 *
 * @returns { ruta } o { error }
 */
export async function prepararExpedienteDelProveedor(ordenId, { onProgreso } = {}) {
  const r = await construir(ordenId, onProgreso);
  if (r.error) return r;
  if (r.faltan.length) return { error: queFalta(r.faltan) };
  const blob = r.doc.output("blob");
  if (blob.size > TOPE) return { error: "el documento pesa demasiado para un correo: abrilo y mandalo por WhatsApp" };
  const ruta = rutaDelExpediente(ordenId);
  const { error } = await supabase.storage.from("task-files").upload(ruta, blob, { contentType: "application/pdf", upsert: false });
  return error ? { error: error.message } : { ruta };
}

/**
 * EL QUE VA CON UN PAGO: el de la orden de ese comprobante, si tiene a quién
 * mandárselo. Sin él, el servidor manda el comprobante solo, como siempre: un
 * pago no se queda sin avisar porque un papel no abrió o la red está lenta.
 *
 * @param cual { adjuntoId } o { pagoId }
 * @returns la ruta, o null
 */
export async function expedienteDelPago({ adjuntoId = null, pagoId = null } = {}, { espera = 25000 } = {}) {
  const trabajo = (async () => {
    let ordenes = [];
    if (adjuntoId) ordenes = (await traer(supabase.from("compras_adjuntos").select("solicitud_id").eq("id", adjuntoId))).map(a => a.solicitud_id);
    else if (pagoId) {
      const [p] = await traer(supabase.from("obra_pagos").select("factura_id").eq("id", pagoId));
      const previas = p?.factura_id ? await susFacturas(p.factura_id) : [];
      if (previas.length) ordenes = (await traer(supabase.from("compras_solicitudes").select("id").in("factura_id", previas).neq("estado", "anulada").order("id"))).map(o => o.id);
    }
    if (!ordenes.length) return null;
    const datos = (await traer(supabase.from("compras_transferencias").select("solicitud_id,correo").in("solicitud_id", ordenes))).find(f => esCorreo(f.correo));
    return datos ? (await prepararExpedienteDelProveedor(datos.solicitud_id)).ruta || null : null;
  })().catch(() => null);
  return Promise.race([trabajo, new Promise(listo => setTimeout(() => listo(null), espera))]);
}
