import { supabase } from "../../lib/supabase";
import { SIN_249, porQueNoSeGuarda, rutaDeLaAceptacion } from "./aceptacionDeLaOrden.js";

// La aceptación del cliente en la orden de cambio (migración 249): lo que lee
// y escribe. Las reglas están en aceptacionDeLaOrden.js.

const falta = e => /relation|does not exist|schema cache|could not find the table/i.test(e?.message || "");
const CAMPOS = "id,orden_id,storage_path,nombre,nota,autor_nombre,created_at";

/** Las de una orden, la más vieja arriba. `sinTabla` si falta la 249. */
export async function aceptacionesDe(ordenId) {
  const { data, error } = await supabase.from("orden_cambio_aceptaciones").select(CAMPOS).eq("orden_id", ordenId).order("id");
  if (error) return falta(error) ? { aceptaciones: [], sinTabla: true } : { aceptaciones: [], error: error.message };
  return { aceptaciones: data || [] };
}

/** Sube el papel y lo anota. Si no se pudo anotar, el archivo no queda suelto en el depósito. */
export async function subirAceptacion(orden, archivo, quien = null) {
  const noVa = porQueNoSeGuarda(archivo);
  if (noVa) return { error: noVa };
  const ruta = rutaDeLaAceptacion(orden, archivo);
  const deposito = supabase.storage.from("task-files");
  const { error } = await deposito.upload(ruta, archivo, { contentType: archivo.type || undefined, upsert: false });
  if (error) return { error: `No se pudo subir «${archivo.name}»: ${error.message || "sin conexión"}` };
  const { data, error: e2 } = await supabase.from("orden_cambio_aceptaciones").insert({
    orden_id: orden.id, storage_path: ruta, nombre: String(archivo.name || "").slice(0, 120) || null,
    autor_id: quien?.id ?? null, autor_nombre: quien?.name || null,
  }).select(CAMPOS).single();
  if (e2) { await deposito.remove([ruta]); return { error: falta(e2) ? SIN_249 : e2.message || "No se pudo guardar." }; }
  return { aceptacion: data };
}

/** Cómo llegó: «por correo el 3 de enero», «captura de WhatsApp». */
export async function guardarNotaDeAceptacion(id, nota) {
  const { error } = await supabase.from("orden_cambio_aceptaciones").update({ nota: String(nota || "").trim().slice(0, 200) || null }).eq("id", id);
  return error ? { error: falta(error) ? SIN_249 : error.message } : {};
}

export async function quitarAceptacion(a) {
  const { error } = await supabase.from("orden_cambio_aceptaciones").delete().eq("id", a.id);
  if (error) return { error: falta(error) ? SIN_249 : error.message };
  if (a.storage_path) await supabase.storage.from("task-files").remove([a.storage_path]);
  return {};
}

/** Enlaces de una hora para abrirlas: el depósito es privado. */
export async function enlacesDeAceptaciones(lista = []) {
  const con = lista.filter(a => a.storage_path);
  if (!con.length) return {};
  const { data } = await supabase.storage.from("task-files").createSignedUrls(con.map(a => a.storage_path), 3600);
  const mapa = {};
  (data || []).forEach((x, i) => { if (x?.signedUrl) mapa[con[i].id] = x.signedUrl; });
  return mapa;
}

/** Los archivos de una orden que se borra. Los renglones se van solos con ella. */
export async function rutasDeAceptaciones(ordenId) {
  const { data } = await supabase.from("orden_cambio_aceptaciones").select("storage_path").eq("orden_id", ordenId);
  return (data || []).map(a => a.storage_path).filter(Boolean);
}
