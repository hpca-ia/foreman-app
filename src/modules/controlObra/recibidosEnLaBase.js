// LAS FACTURAS RECIBIDAS DEL SRI, EN LA BASE (migración 235). Las cuentas están
// en recibidosDelSri.js.

import { supabase } from "../../lib/supabase";
import { anotarCambio } from "../../lib/cambiosDeTR";
import { alUsarLaDelSri } from "./recibidosDelSri.js";

export const SIN_235 = "Falta la migración 235 en esta base para guardar las facturas del SRI: avisale a Claude.";
const falta = e => /sri_recibidos|relation|does not exist|schema cache/i.test(e?.message || "");

// La base devuelve de a 1000 filas.
async function todas(tabla, select) {
  const filas = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await supabase.from(tabla).select(select).range(desde, desde + 999);
    if (error) return { data: filas, error };
    filas.push(...(data || []));
    if (!data || data.length < 1000) return { data: filas };
  }
}

const deLaBase = r => ({
  clave: r.clave_acceso, tipo: r.tipo, numero: r.numero, ruc: r.ruc_emisor, razonSocial: r.razon_social || "",
  fecha: r.fecha_emision, total: r.total == null ? null : Number(r.total),
  subidoAt: r.subido_at, subidoPor: r.subido_nombre, archivo: r.archivo_nombre,
});

/** Todas las guardadas. @returns { recibidos } o { error } */
export async function recibidosGuardados() {
  const { data, error } = await todas("sri_recibidos", "*");
  if (error) return { recibidos: [], error: falta(error) ? SIN_235 : error.message };
  return { recibidos: data.map(deLaBase) };
}

/**
 * Guarda lo leído del archivo. Las que ya estaban no se tocan: el mismo mes
 * subido dos veces no repite nada.
 *
 * @returns { nuevas, yaEstaban } o { error }
 */
export async function guardarRecibidos(filas = [], archivoNombre = "", quien = null) {
  const claves = filas.map(f => f.clave);
  const ya = new Set();
  for (let i = 0; i < claves.length; i += 300) {
    const { data, error } = await supabase.from("sri_recibidos").select("clave_acceso").in("clave_acceso", claves.slice(i, i + 300));
    if (error) return { error: falta(error) ? SIN_235 : error.message };
    (data || []).forEach(r => ya.add(r.clave_acceso));
  }
  const nuevas = filas.filter(f => !ya.has(f.clave)).map(f => ({
    clave_acceso: f.clave, tipo: f.tipo, numero: f.numero, ruc_emisor: f.ruc, razon_social: f.razonSocial || null,
    fecha_emision: f.fecha || null, total: f.total, archivo_nombre: archivoNombre || null,
    subido_por: quien?.id ?? null, subido_nombre: quien?.name || null,
  }));
  for (let i = 0; i < nuevas.length; i += 500) {
    const { error } = await supabase.from("sri_recibidos").insert(nuevas.slice(i, i + 500));
    if (error) return { error: falta(error) ? SIN_235 : error.message, nuevas: i };
  }
  return { nuevas: nuevas.length, yaEstaban: ya.size };
}

/** Los documentos de todas las obras, solo lo que hace falta para saber si una factura del SRI ya está cargada. */
export async function documentosDeTodasLasObras() {
  const { data, error } = await todas("obra_facturas", "id,obra_id,ruc,numero_factura,clave_acceso,anulada_at");
  return error ? { docs: [], error: error.message } : { docs: data };
}

/** «Es esta»: el documento toma el número y la clave de su factura del SRI. */
export async function usarLaDelSri(doc, recibido, quien) {
  const cambio = alUsarLaDelSri(doc, recibido, quien);
  const { error } = await supabase.from("obra_facturas").update(cambio).eq("id", doc.id);
  if (error) return { error: error.message };
  await anotarCambio({ tr: doc.tr ?? null, facturaId: doc.id, tabla: "obra_facturas", filaId: doc.id,
    que: "Su factura está en el SRI",
    nota: `Factura ${recibido.numero}${recibido.razonSocial ? ` de ${recibido.razonSocial}` : ""}${recibido.total != null ? ` por $${Number(recibido.total).toFixed(2)}` : ""}, del archivo de comprobantes recibidos del SRI.`,
    antes: { numero_factura: doc.numero_factura ?? null, clave_acceso: doc.clave_acceso ?? null, sin_factura_at: doc.sin_factura_at ?? null },
    despues: { numero_factura: cambio.numero_factura, clave_acceso: cambio.clave_acceso }, quien });
  return { ok: true };
}
