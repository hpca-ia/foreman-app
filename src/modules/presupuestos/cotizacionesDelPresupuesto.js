import { supabase } from "../../lib/supabase";
import { CONTRATO } from "../../lib/modelos";
import { PEDIDO_DE_LECTURA, pedidoDeUbicar, cotizacionDeLaLectura } from "./emparejarCotizacion.js";
import { libroComoTexto, noEntraElTexto, NO_SON_RUBROS, leerEnPartes, pedirLectura } from "./leerCotizacionEntera.js";

// LAS COTIZACIONES DE UN PRESUPUESTO, GUARDADAS PARA COMPARARLAS.
//
// Cada cotización que se sube a la matriz queda acá sin entrar al presupuesto
// (migración 194): lo que cotizó la empresa con sus palabras, a qué capítulo
// va cada renglón, en qué fila de la comparación cae y cuáles se le
// adjudicaron. La cuenta está en matrizDeCotizaciones.js; acá solo se lee el
// papel y se guarda.

const falta = e => /relation|column|does not exist|schema cache/i.test(e?.message || "");
export const SIN_194 = "Para comparar cotizaciones falta correr la migración 194 en Supabase.";

/** @returns { cotizaciones } o { error, sinTabla } */
export async function cotizacionesDe(presupuestoId) {
  if (!presupuestoId) return { cotizaciones: [] };
  const { data, error } = await supabase.from("presupuesto_cotizaciones")
    .select("*").eq("presupuesto_id", presupuestoId).order("created_at").order("id");
  if (error) return { cotizaciones: [], sinTabla: falta(error), error: falta(error) ? SIN_194 : error.message };
  return { cotizaciones: data || [] };
}

export async function guardarCotizacion({ presupuestoId, proveedor, archivoId = null, renglones = [], totales = null, quien = null }) {
  const { data, error } = await supabase.from("presupuesto_cotizaciones").insert({
    presupuesto_id: presupuestoId, proveedor: proveedor || "", archivo_id: archivoId,
    renglones, totales, creado_por: quien?.id ?? null, creado_nombre: quien?.name || null,
  }).select().single();
  if (error) return { error: falta(error) ? SIN_194 : error.message };
  return { cotizacion: data };
}

/** Cambiar algo de una cotización: su nombre, a qué rubros va cada renglón, o lo que se le adjudicó. */
export async function actualizarCotizacion(id, campos) {
  const { error } = await supabase.from("presupuesto_cotizaciones")
    .update({ ...campos, updated_at: new Date().toISOString() }).eq("id", id);
  return error ? (falta(error) ? SIN_194 : error.message) : null;
}

export const SIN_195 = "Para subir una versión nueva de una cotización falta correr la migración 195 en Supabase.";
export const SIN_197 = "Para pasar lo elegido al presupuesto falta correr la migración 197 en Supabase.";

/**
 * UNA VERSIÓN NUEVA DE LA MISMA EMPRESA (Hernán, 26/11/2026: «quiero poder
 * actualizar y volver a escoger»). La nueva queda como la vigente, con el
 * nombre que ya tenía la empresa y lo que seguía elegido; la anterior se
 * guarda, marcada como reemplazada, y no se borra.
 *
 * @returns { cotizacion, anterior } o { error }
 */
export async function guardarNuevaVersion({ anterior, archivoId = null, renglones = [], totales = null, elegidos = [], quien = null }) {
  const { data, error } = await supabase.from("presupuesto_cotizaciones").insert({
    presupuesto_id: anterior.presupuesto_id, proveedor: anterior.proveedor || "", archivo_id: archivoId,
    renglones, totales, elegidos, version: (Number(anterior.version) || 1) + 1, reemplaza_a: anterior.id,
    creado_por: quien?.id ?? null, creado_nombre: quien?.name || null,
  }).select().single();
  if (error) return { error: falta(error) ? SIN_195 : error.message };
  const ahora = new Date().toISOString();
  const { error: e2 } = await supabase.from("presupuesto_cotizaciones")
    .update({ reemplazada_at: ahora, updated_at: ahora }).eq("id", anterior.id);
  if (e2) {
    // Sin poder marcar la anterior quedarían las dos como vigentes: se saca la nueva y se dice.
    await supabase.from("presupuesto_cotizaciones").delete().eq("id", data.id);
    return { error: falta(e2) ? SIN_195 : e2.message };
  }
  return { cotizacion: data, anterior: { ...anterior, reemplazada_at: ahora } };
}

export async function borrarCotizacion(id) {
  const { error } = await supabase.from("presupuesto_cotizaciones").delete().eq("id", id);
  return error ? error.message : null;
}

/**
 * El papel, como se le manda a NOVA: la imagen, el PDF, o la planilla pasada a
 * texto ENTERA, cada hoja con su nombre. Se cortaba a 15.000 letras sin avisar
 * (2/12/2026: a una cotización de tres hojas le quedaban 43 renglones afuera).
 *
 * @returns { papel } o { error } si es más texto del que se puede leer de una vez.
 */
async function papelDe(file) {
  const enBase64 = () => new Promise((res, rej) => {
    const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.onerror = rej; r.readAsDataURL(file);
  });
  if ((file.type || "").startsWith("image/")) {
    return { papel: { type: "image", source: { type: "base64", media_type: file.type, data: await enBase64() } } };
  }
  if (file.type === "application/pdf") {
    return { papel: { type: "document", source: { type: "base64", media_type: "application/pdf", data: await enBase64() } } };
  }
  let texto;
  if (/\.(xlsx|xls|csv)$/i.test(file.name || "")) {
    const XLSX = await import("xlsx");
    texto = "Excel (cada hoja con su nombre):\n\n" + libroComoTexto(XLSX, XLSX.read(await file.arrayBuffer(), { type: "array" }));
  } else {
    texto = "Archivo:\n\n" + await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsText(file); });
  }
  const noEntra = noEntraElTexto(texto);
  return noEntra ? { error: noEntra } : { papel: { type: "text", text: texto } };
}

/**
 * NOVA lee la cotización y dice a qué capítulo va cada renglón y en qué fila
 * de la comparación cae, contra lo que ya cotizaron otras empresas. Una
 * cotización larga se lee por partes, hasta el final.
 *
 * @param donde   { capitulos: capitulosParaUbicar(), filas: filasParaUbicar() }
 * @param onPaso  (texto) => void: por dónde va la lectura
 * @param pedirPaso  quién le pide a NOVA: (cuerpo, paso) => { res, data }. Sin
 *                   él, como siempre. Lo pasa Diferencias, que lee con Fable
 *                   (lib/modelos.js); la matriz de Presupuestos no cambia.
 * @returns { proveedor, renglones, totales, incompleta? } o { error }
 */
export async function leerCotizacionDeArchivo(file, donde = {}, onPaso, { pedirPaso = null } = {}) {
  try {
    const { papel, error } = await papelDe(file);
    if (error) return { error };
    const pedido = PEDIDO_DE_LECTURA + NO_SON_RUBROS + pedidoDeUbicar(donde);
    const r = await leerEnPartes({
      modelo: CONTRATO, maxTokens: 16000, onPaso,
      // Leer el papel y decir en qué fila va cada renglón es un solo pedido: el paso «ubicar».
      ...(pedirPaso ? { pedir: cuerpo => pedirLectura(cuerpo, c => pedirPaso(c, "ubicar")) } : {}),
      contenidoPara: sigue => [papel, { type: "text", text: pedido + sigue }],
      // Una FILA de la comparación no se repite en dos renglones.
      usados: rs => ({ de: "de FILA", numeros: rs.flatMap(x => (Array.isArray(x.filas) ? x.filas : x.filas == null ? [] : [x.filas])) }),
    });
    if (r.error) return { error: r.error };
    if (!r.leido.rubros.length) return { error: "NOVA no encontró rubros en ese archivo. Probá con una imagen más clara o con el PDF original." };
    const cot = cotizacionDeLaLectura(r.leido, donde);
    if (!cot.renglones.length) return { error: "NOVA no encontró rubros en ese archivo." };
    return r.incompleta ? { ...cot, incompleta: true } : cot;
  } catch (e) {
    return { error: "No se pudo leer la cotización: " + (e?.message || e) };
  }
}
