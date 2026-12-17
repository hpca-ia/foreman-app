import { supabase } from "../../lib/supabase";
import { renglonesParaGuardar, pieParaGuardar, tipoDelPapel } from "./porRenglones.js";
import { columnasDelDestino, pedidoDePropuesta, propuestasDe, destinoDe, conservarDestinos } from "./destinoDelRenglon.js";
import { LECTURA, textoDeNova } from "../../lib/modelos";
import { montoDe } from "../lectura/aritmetica.js";
import { proveedorCanonico } from "./leerProforma";

// LOS RENGLONES DE CADA COTIZACIÓN, EN LA BASE (migración 208).
//
// Hernán, 3/12/2026: «cuando NOVA lee un documento que el residente sube, que
// lea los ítems, así se puede aprobar por ítem y no toda la cotización».
//
// Las cuentas —si lo leído suma lo del papel, cuánto es lo marcado— están en
// porRenglones.js, sin base y probadas. Acá va solo el ir y venir: traer los
// renglones, pedirle a NOVA que los lea y guardar qué se aprobó.
//
// SIN LA 208 NO SE ROMPE NADA: `renglonesDe` dice `sinTabla`, la pantalla no
// muestra renglones ni llama a NOVA, y aprobar funciona como siempre.

const BUCKET = "task-files";
const falta = e => /relation|column|does not exist|schema cache/i.test(e?.message || "");
export const SIN_208 = "Falta correr la migración 208 en Supabase para leer los renglones de las cotizaciones.";

/** Los estados en los que todavía se puede volver a leer el papel: después hay una decisión escrita sobre esos renglones. */
export const SE_PUEDE_LEER = ["borrador", "requiere_info", "pendiente_aprobacion"];

const COLUMNAS = "id,solicitud_id,adjunto_id,orden,item,descripcion,cantidad,unidad,unitario,monto,aprobado,decidido_nombre,decidido_at";
// A dónde va cada renglón en el control (migración 217).
const DESTINO = "obra_rubro_id,obra_actividad_id,capitulo";
export const SIN_217 = "Falta correr la migración 217 para guardar a qué rubro va cada renglón.";

/**
 * @returns { items, sinTabla, sinDestinos } — los renglones de todas las cotizaciones del pedido, en el orden del papel.
 *   Sin la 217 los renglones se ven igual, sin a dónde va cada uno (`sinDestinos`).
 */
export async function renglonesDe(solicitudId) {
  if (!solicitudId) return { items: [], sinTabla: false, sinDestinos: false };
  const pedir = columnas => supabase.from("compras_items").select(columnas)
    .eq("solicitud_id", solicitudId).order("adjunto_id").order("orden");
  const { data, error } = await pedir(`${COLUMNAS},${DESTINO}`);
  if (!error) return { items: (data || []).map(x => ({ ...x, destino: destinoDe(x) })), sinTabla: false, sinDestinos: false };
  // Sin la 217: los renglones, sin destino.
  const { data: d2, error: e2 } = await pedir(COLUMNAS);
  if (e2) return { items: [], sinTabla: falta(e2), sinDestinos: true, error: falta(e2) ? null : e2.message };
  return { items: d2 || [], sinTabla: false, sinDestinos: true };
}

/**
 * Guardar a dónde va un renglón de la cotización (Hernán, 11/12/2026). Se
 * guarda solo, al elegirlo: el reparto de la orden sale de acá.
 *
 * @param destino  «rubro:12», «act:7», «cap:NOMBRE» o null para quitarlo
 * @returns null o el error
 */
export async function guardarDestino(itemId, destino) {
  const { data, error } = await supabase.from("compras_items").update(columnasDelDestino(destino)).eq("id", itemId).select("id");
  if (error) return falta(error) ? SIN_217 : error.message;
  if (!data?.length) return "Ese renglón ya no está: la cotización se volvió a leer. Cerrá la ventana y volvé a abrir la orden.";
  return null;
}

/**
 * QUE NOVA PROPONGA EL RUBRO DE CADA RENGLÓN. Solo texto: lo que dice cada
 * renglón y la lista de rubros de la obra. Lo que quien carga ya eligió no se
 * pisa: NOVA propone para los que están sin destino.
 *
 * @returns { propuestos } cuántos quedaron con rubro, o { error }
 */
export async function proponerRubros(items = [], rubros = []) {
  const sinDestino = (items || []).filter(x => !destinoDe(x));
  if (!sinDestino.length || !(rubros || []).length) return { propuestos: 0 };
  try {
    const res = await fetch("/api/nova", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: LECTURA, max_tokens: 2000, ...pedidoDePropuesta(sinDestino, rubros) }),
    });
    const data = await res.json();
    if (!res.ok || data?.error) return { error: data?.error?.message || "NOVA no pudo proponer los rubros." };
    const txt = (textoDeNova(data) || "{}").replace(/```json|```/g, "").trim();
    const propuestas = propuestasDe(JSON.parse(txt.match(/\{[\s\S]*\}/)?.[0] || txt), sinDestino, rubros);
    for (const { id, destino } of propuestas) {
      const err = await guardarDestino(id, destino);
      if (err) return { error: err };
    }
    return { propuestos: propuestas.length };
  } catch (ex) {
    return { error: ex?.message || "NOVA no pudo proponer los rubros." };
  }
}

/** El papel de una cotización ya subida, traído del depósito para leerlo. */
export async function archivoDe(adjunto) {
  const { data, error } = await supabase.storage.from(BUCKET).download(adjunto.storage_path);
  if (error || !data) {
    // El depósito contesta en inglés («Object not found») cuando el archivo no está: se dice qué pasa y qué hacer.
    const noEsta = !error || /not found|no such|404/i.test(error.message || "");
    throw new Error(noEsta
      ? "el archivo no está guardado en FOREMAN. Subí la cotización de nuevo."
      : `no se pudo abrir el archivo (${error.message}).`);
  }
  const nombre = adjunto.nombre || "cotizacion";
  return new File([data], nombre, { type: tipoDelPapel(nombre, data.type) });
}

/**
 * QUE NOVA LEA LOS RENGLONES Y QUEDEN GUARDADOS.
 *
 * El lector es el mismo de las órdenes de cambio y de Beneficios
 * (controlObra/cotizacionesOrden): si fueran dos, el mismo papel daría dos
 * lecturas según por dónde entre. Se trae recién acá porque es pesado y la
 * ventana del pedido se abre muchas más veces de las que se lee un papel.
 *
 * `forzar` es «Leer de nuevo»: reemplaza lo que había. Sin él es la lectura
 * que arranca sola —al subir, o al abrir quien da el visto—: si mientras
 * NOVA leía otra pantalla ya la dejó guardada, no se pisa.
 *
 * @param adjunto  la cotización (id, solicitud_id, storage_path, nombre)
 * @param archivo  el archivo, si se acaba de subir; si no, se baja del depósito
 * @returns { ok, renglones, pie } | { error, sinTabla? } | { yaEstaba: true } | { yaSeDecidio: true }
 */
export async function leerYGuardar(adjunto, { archivo = null, forzar = false, onPaso } = {}) {
  try {
    const papel = archivo || await archivoDe(adjunto);
    const { leerConNova } = await import("../controlObra/cotizacionesOrden");
    const leida = await leerConNova(papel, [], onPaso);

    if (!forzar) {
      const { data: ahora, error: e0 } = await supabase.from("compras_adjuntos").select("lectura").eq("id", adjunto.id).maybeSingle();
      if (e0 && falta(e0)) return { error: SIN_208, sinTabla: true };
      if (ahora?.lectura) return { yaEstaba: true };
    }

    // EL PEDIDO PUDO DECIDIRSE MIENTRAS NOVA LEÍA (tarda cerca de un minuto).
    // Reemplazar los renglones ahí borra qué se aprobó y qué no: queda el
    // monto de una parte y ningún renglón que diga cuál. Se mira el pedido
    // como está hoy, no como lo tenía la ventana que pidió la lectura.
    const { data: pedido } = await supabase.from("compras_solicitudes").select("estado").eq("id", adjunto.solicitud_id).maybeSingle();
    if (pedido?.estado && !SE_PUEDE_LEER.includes(pedido.estado)) return { yaSeDecidio: true };

    // LO QUE YA SE REPARTIÓ NO SE PIERDE AL LEER DE NUEVO (migración 217): el
    // renglón que dice lo mismo que antes conserva el rubro que se le eligió.
    const { data: antes } = await supabase.from("compras_items").select(`descripcion,${DESTINO}`).eq("adjunto_id", adjunto.id);
    const filas = conservarDestinos(renglonesParaGuardar(leida.items), antes || [])
      .map(f => ({ ...f, solicitud_id: adjunto.solicitud_id, adjunto_id: adjunto.id }));
    const { error: e1 } = await supabase.from("compras_items").delete().eq("adjunto_id", adjunto.id);
    if (e1) return { error: falta(e1) ? SIN_208 : e1.message, sinTabla: falta(e1) };
    if (filas.length) {
      const { error: e2 } = await supabase.from("compras_items").insert(filas);
      // 23505: otra pantalla guardó los mismos renglones un instante antes. Ya están.
      if (e2 && e2.code !== "23505") return { error: e2.message };
    }
    const pie = pieParaGuardar(leida, new Date().toISOString());
    const { error: e3 } = await supabase.from("compras_adjuntos").update({ lectura: pie }).eq("id", adjunto.id);
    if (e3) return { error: falta(e3) ? SIN_208 : e3.message, sinTabla: falta(e3) };
    // LO QUE LA LECTURA RÁPIDA NO LLENÓ, LO LLENA ESTA (Hernán, 17/12/2026:
    // «Subo la factura. Ni la lee ni llena el valor. Envío a aprobar y sale
    // sin monto»). Al subir el papel NOVA lo lee dos veces: rápido, el
    // proveedor y el monto; aparte y más despacio, los renglones y el pie. Si
    // la primera no contestaba, el papel quedaba sin monto aunque esta tuviera
    // el total en la mano. Solo se llena lo vacío: lo escrito a mano no se toca.
    const lleno = await llenarLoQueFalta(adjunto.id, pie, leida);
    return { ok: true, renglones: filas.length, pie, ...lleno };
  } catch (ex) {
    return { error: ex?.message || "NOVA no pudo leer los renglones." };
  }
}

/**
 * El monto y el proveedor del papel, si están vacíos, con lo que NOVA leyó al
 * leer sus renglones: el total del pie y el nombre del membrete.
 *
 * @returns { lleno } con lo que se escribió, o {} si no hacía falta o no se pudo
 */
async function llenarLoQueFalta(id, pie, leida) {
  const { data: papel } = await supabase.from("compras_adjuntos").select("monto,proveedor").eq("id", id).maybeSingle();
  if (!papel) return {};
  const campos = {};
  const monto = montoDe(pie || {});
  if (!(Number(papel.monto) > 0) && monto > 0) campos.monto = monto;
  const nombre = String(leida?.proveedor || "").trim();
  if (!String(papel.proveedor || "").trim() && nombre) {
    const canon = await proveedorCanonico({ proveedor: nombre, ruc: String(leida?.ruc || "").trim() }).catch(() => ({}));
    campos.proveedor = canon.proveedor || nombre;
  }
  if (!Object.keys(campos).length) return {};
  const { error } = await supabase.from("compras_adjuntos").update(campos).eq("id", id);
  return error ? {} : { lleno: campos };
}

/**
 * Dejar escrito qué renglones se aprobaron y cuáles no, con quién y cuándo.
 *
 * Mira cuántas filas tocó: si los renglones se volvieron a leer mientras se
 * marcaban, los de la pantalla ya no existen y la decisión no quedaría en
 * ningún lado. Ahí no se aprueba: se dice y se vuelve a mirar.
 *
 * @returns null o el error
 */
export async function guardarDecisiones(items = [], fuera = new Set(), quien = null) {
  const sello = { decidido_por: quien?.id ?? null, decidido_nombre: quien?.name || null, decidido_at: new Date().toISOString() };
  const si = items.filter(x => !fuera.has(x.id)).map(x => x.id);
  const no = items.filter(x => fuera.has(x.id)).map(x => x.id);
  let tocadas = 0;
  for (const [ids, aprobado] of [[si, true], [no, false]]) {
    if (!ids.length) continue;
    const { data, error } = await supabase.from("compras_items").update({ aprobado, ...sello }).in("id", ids).select("id");
    if (error) return error.message;
    tocadas += (data || []).length;
  }
  if (tocadas !== items.length) {
    return "Los renglones de esta cotización cambiaron mientras los mirabas: se volvieron a leer. Revisá lo marcado y aprobá de nuevo.";
  }
  return null;
}

/** Sacar la decisión por renglones: cuando el pedido vuelve a aprobarse entero, o si aprobar falló después de escribirla. */
export async function borrarDecisiones(solicitudId) {
  const { error } = await supabase.from("compras_items")
    .update({ aprobado: null, decidido_por: null, decidido_nombre: null, decidido_at: null })
    .eq("solicitud_id", solicitudId).not("aprobado", "is", null);
  return error ? error.message : null;
}

/**
 * Avisarle a quien pidió la compra que se aprobó una parte. Aprobar entera no
 * le avisa a quien pidió —le queda la tarea a compras—, pero acá hay algo que
 * NO se aprobó y es esa persona la que tiene que saberlo hoy.
 */
export function avisarAprobacionPorRenglones(solicitudId, nota, quien) {
  return fetch("/api/aviso?de=compra", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ solicitudId, texto: nota, autorId: quien?.id ?? null, porRenglones: true }),
  }).catch(() => {});
}
