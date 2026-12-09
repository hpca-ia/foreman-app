import { supabase } from "../../lib/supabase";
import { enlacesFirmados } from "../../lib/enlacesFirmados";
import { anotarEjecutado } from "./ejecutado.js";
import { IGUAL, APLICADA, POR_DECIDIR, SE_COBRA, ANULADA, ejecutadoQueDeja, pctEscrito } from "./liquidacionDeProveedor.js";

// Las liquidaciones de los proveedores de una obra: lo que lee y escribe en la
// base. Las reglas —qué renglón es igual, qué se cobra de un rubro nuevo y qué
// le deja cada decisión a lo ejecutado— están en liquidacionDeProveedor.js,
// que no toca la base.
//
// LO EJECUTADO SE ESCRIBE DONDE SIEMPRE. La cantidad de un renglón igual va a
// `obra_ejecutado`, la misma tabla que la casilla que se llena a mano: así la
// liquidación, Diferencias y Beneficios la ven sin saber de dónde vino, y
// quien quiera corregirla a mano la corrige en su casilla.

const BUCKET = "task-files";
const falta = e => /relation|column|does not exist|schema cache/i.test(e?.message || "");
export const SIN_213 = "Falta correr la migración 213 en Supabase para guardar la liquidación de un proveedor.";
const dicho = e => (falta(e) ? SIN_213 : e.message);

/**
 * Las liquidaciones de la obra, cada una con sus renglones.
 * @returns { liquidaciones: [{ ...liquidación, lineas: [...] }], sinTabla, error }
 */
export async function cargarLiquidaciones(obraId) {
  if (!obraId) return { liquidaciones: [], sinTabla: false };
  const { data, error } = await supabase.from("obra_liquidaciones_proveedor")
    .select("*").eq("obra_id", obraId).order("created_at", { ascending: true });
  if (error) return { liquidaciones: [], sinTabla: falta(error), error: dicho(error) };
  const { data: lineas, error: e2 } = await supabase.from("obra_liquidacion_lineas")
    .select("*").eq("obra_id", obraId).order("orden", { ascending: true });
  if (e2) return { liquidaciones: [], sinTabla: falta(e2), error: dicho(e2) };
  const porLiquidacion = new Map();
  for (const l of lineas || []) {
    const k = String(l.liquidacion_id);
    if (!porLiquidacion.has(k)) porLiquidacion.set(k, []);
    porLiquidacion.get(k).push(l);
  }
  return { liquidaciones: (data || []).map(q => ({ ...q, lineas: porLiquidacion.get(String(q.id)) || [] })), sinTabla: false };
}

// ── LA COTIZACIÓN DEL PROVEEDOR, PARA COMPARAR ────────────────────────────
// Lo que el proveedor cotizó y no trae en su liquidación no se ejecutó. Qué
// cotizó se sabe de dos maneras: el presupuesto que se armó eligiendo de la
// comparativa lo tiene anotado en cada rubro; y si no, está el archivo de la
// cotización, guardado con el presupuesto, que se vuelve a leer.

/** Las cotizaciones guardadas con el presupuesto de la obra. @returns [{ id, nombre, ruta }] */
export async function cotizacionesGuardadas(presupuestoId) {
  if (!presupuestoId) return [];
  const { data, error } = await supabase.from("presupuesto_archivos")
    .select("id, nombre, ruta, tipo, soltado_at, created_at").eq("presupuesto_id", presupuestoId).order("created_at", { ascending: false });
  if (error) return [];
  return (data || []).filter(a => a.tipo === "cotizacion" && a.ruta && !a.soltado_at).map(a => ({ id: a.id, nombre: a.nombre || "cotización", ruta: a.ruta }));
}

/** El archivo de una cotización guardada, para volver a leerlo. @returns { file } o { error } */
export async function bajarCotizacion(archivo) {
  const { data, error } = await supabase.storage.from(BUCKET).download(archivo.ruta);
  if (error || !data) return { error: `No se pudo abrir «${archivo.nombre}»: ${error?.message || "el archivo no está"}` };
  return { file: new File([data], archivo.nombre || "cotizacion", { type: data.type || "" }) };
}

/**
 * Qué proveedor cotizó cada rubro, cuando el presupuesto lo tiene anotado
 * (los rubros elegidos de la comparativa de cotizaciones).
 *
 * @returns { [rubro.id]: proveedor }
 */
export async function quienCotizo(rubros = []) {
  const porItem = new Map(rubros.filter(r => r?.presupuesto_item_id != null).map(r => [String(r.presupuesto_item_id), r.id]));
  if (!porItem.size) return {};
  const { data, error } = await supabase.from("presupuesto_items")
    .select("id, cotizacion_proveedor").in("id", [...porItem.keys()]);
  if (error) return {};
  const out = {};
  for (const i of data || []) {
    const nombre = String(i.cotizacion_proveedor || "").trim();
    if (nombre && porItem.has(String(i.id))) out[String(porItem.get(String(i.id)))] = nombre;
  }
  return out;
}

/** El enlace para abrir el papel de cada liquidación. @returns { [id]: url } */
export const papelesDe = (liquidaciones = []) => enlacesFirmados(
  liquidaciones.filter(q => q?.archivo_path).map(q => ({ id: q.id, storage_path: q.archivo_path })), BUCKET);

/** Lo que una liquidación le dejaba a cada rubro, en cantidades. @returns { [clave]: cantidad o null } */
const loQueDejaba = (lineas = [], opciones = {}) => Object.fromEntries(
  Object.entries(ejecutadoQueDeja(lineas || [], opciones)).map(([clave, q]) => [clave, q.cantidad ?? null]));

/**
 * Dejar en `obra_ejecutado` lo que la liquidación le deja a cada rubro.
 *
 * SOLO SE ESCRIBE LO QUE CAMBIA. Un renglón que queda por decidir, o que se
 * cambia por el rubro nuevo, no le mueve la cantidad al rubro del contrato:
 * ahí no se toca nada, y lo que alguien haya escrito a mano en esa casilla
 * sigue donde estaba.
 *
 * @param eran  lo que dejaba la liquidación antes del cambio: { [clave]: cantidad o null }
 * @param solo  los renglones a escribir; sin la lista, todos los que toca
 * @returns { cambios: { [clave]: cantidad o null }, error }
 */
async function escribirEjecutado({ obra, lineas, anulada = false, eran = {}, solo = null, quien }) {
  const queda = ejecutadoQueDeja(lineas, { anulada });
  const cambios = {};
  for (const [clave, q] of Object.entries(queda)) {
    if (solo && !solo.includes(String(clave))) continue;
    if ((eran[clave] ?? null) === (q.cantidad ?? null)) continue;
    // Como en la casilla: el rubro va solo si el renglón es uno del contrato;
    // lo que agregó una orden de cambio se reconoce por su clave.
    const rubroId = /^\d+$/.test(clave) ? Number(clave) : null;
    const e = await anotarEjecutado({ obra, clave, rubroId, valor: q.cantidad == null ? "" : q.cantidad, quien });
    if (e) return { cambios, error: e };
    cambios[clave] = q.cantidad;
  }
  return { cambios };
}

/**
 * Guardar una liquidación ya revisada y aplicarla.
 *
 * Los renglones iguales quedan aplicados —su cantidad pasa a lo ejecutado del
 * rubro— y los demás entran como rubros nuevos, por decidir.
 *
 * @param lineas     las clasificadas (clasificar), cada una con su `pct` si tiene uno propio
 * @param ejecutado  { [clave]: cantidad }: lo medido hasta hoy
 * @param seSuma     { [clave]: true } donde la cantidad del papel se suma a lo que había
 * @returns { liquidacion (con sus lineas), cambios: { [clave]: cantidad }, error }
 */
export async function guardarLiquidacion({ obra, proveedor, titulo, archivo, fecha = null, pct = 0, totales = null,
  lineas = [], ejecutado = {}, seSuma = {}, origen = "archivo", quien = null }) {
  let ruta = null, nombre = null;
  if (archivo) {
    const limpio = String(archivo.name || "liquidacion").replace(/[^\w.-]+/g, "_").slice(-60);
    ruta = `obra-${obra.id}/liquidaciones/${Date.now()}-${limpio}`;
    const { error } = await supabase.storage.from(BUCKET).upload(ruta, archivo, { upsert: false });
    if (error) return { error: `No se pudo subir el archivo: ${error.message}` };
    nombre = archivo.name || limpio;
  }
  const { data, error } = await supabase.from("obra_liquidaciones_proveedor").insert({
    obra_id: obra.id, proveedor: String(proveedor || "").trim() || null, titulo: titulo || nombre || null, origen,
    archivo_path: ruta, archivo_nombre: nombre, fecha: fecha || null, pct: pctEscrito(pct) ?? 0, totales: totales || null,
    subido_por: quien?.id ?? null, subido_nombre: quien?.name || null,
  }).select().single();
  if (error) {
    if (ruta) await supabase.storage.from(BUCKET).remove([ruta]);
    return { error: dicho(error) };
  }

  const filas = lineas.map((l, i) => {
    const k = l.clave != null ? String(l.clave) : null;
    const antes = k != null && ejecutado[k] != null ? Number(ejecutado[k]) : null;
    return {
      liquidacion_id: data.id, obra_id: obra.id, orden: i,
      descripcion: String(l.descripcion || ""), unidad: l.unidad || null,
      cantidad: Number(l.cantidad) || 0, costo_unitario: Number(l.costo) || 0,
      clave: k, obra_rubro_id: l.destino?.rubroId ?? null, clase: l.clase,
      estado: l.clase === IGUAL ? APLICADA : POR_DECIDIR,
      pct: l.clase === IGUAL ? null : pctEscrito(l.pct),
      // Lo que no vino en la liquidación y quedó en cero lleva su marca.
      nota: l.nota || null,
      ejecutado_antes: antes, se_suma: !!(k && seSuma[k] && antes != null),
    };
  });
  const { data: guardadas, error: e2 } = await supabase.from("obra_liquidacion_lineas").insert(filas).select();
  if (e2) {
    // Sin sus renglones no queda una liquidación vacía: se saca lo recién guardado.
    await supabase.from("obra_liquidaciones_proveedor").delete().eq("id", data.id);
    if (ruta) await supabase.storage.from(BUCKET).remove([ruta]);
    return { error: dicho(e2) };
  }
  const enOrden = (guardadas || []).slice().sort((a, b) => a.orden - b.orden);
  // Recién aplicada: cada rubro tenía lo de antes, y se escribe solo donde un renglón igual lo cambia.
  const w = await escribirEjecutado({ obra, lineas: enOrden, eran: loQueDejaba(enOrden, { anulada: true }), quien });
  return { liquidacion: { ...data, lineas: enOrden }, cambios: w.cambios,
    error: w.error ? `La liquidación quedó guardada, pero no se pudo anotar lo ejecutado: ${w.error}` : null };
}

/**
 * Decidir un renglón: cobrarlo, anularlo, o volver a dejarlo por decidir.
 *
 * Anular un renglón de otro precio le pasa su cantidad al rubro del contrato
 * (ejecutadoQueDeja); cambiarlo por el rubro nuevo no escribe nada en lo
 * ejecutado: que el del contrato deja de cobrarse lo sabe la liquidación.
 *
 * @returns { lineas: las de la liquidación ya cambiadas, cambios, error }
 */
export async function decidirRenglon({ obra, liquidacion, linea, estado, quien = null }) {
  if (![SE_COBRA, ANULADA, POR_DECIDIR, APLICADA].includes(estado)) return { error: "Esa decisión no existe." };
  const decidido = estado === POR_DECIDIR
    ? { decidido_por: null, decidido_nombre: null, decidido_at: null }
    : { decidido_por: quien?.id ?? null, decidido_nombre: quien?.name || null, decidido_at: new Date().toISOString() };
  const { error } = await supabase.from("obra_liquidacion_lineas").update({ estado, ...decidido }).eq("id", linea.id);
  if (error) return { error: dicho(error) };
  const lineas = (liquidacion.lineas || []).map(l => (l.id === linea.id ? { ...l, estado, ...decidido } : l));
  if (linea.clave == null) return { lineas, cambios: {} };
  const w = await escribirEjecutado({ obra, lineas, eran: loQueDejaba(liquidacion.lineas), solo: [String(linea.clave)], quien });
  return { lineas, cambios: w.cambios, error: w.error || null };
}

/** El porcentaje propio de un renglón. Vacío: vuelve a valer el de la liquidación. @returns null o el error */
export async function guardarPctDelRenglon(linea, valor) {
  if (!(valor === "" || valor == null) && pctEscrito(valor) == null) return "El porcentaje es un número, cero o más.";
  const { error } = await supabase.from("obra_liquidacion_lineas").update({ pct: pctEscrito(valor) }).eq("id", linea.id);
  return error ? dicho(error) : null;
}

/** El porcentaje de la liquidación: el de los renglones que no tienen uno propio. @returns null o el error */
export async function guardarPctDeLaLiquidacion(liquidacion, valor) {
  const pct = pctEscrito(valor);
  if (pct == null) return "El porcentaje es un número, cero o más.";
  const { error } = await supabase.from("obra_liquidaciones_proveedor").update({ pct }).eq("id", liquidacion.id);
  return error ? dicho(error) : null;
}

/**
 * Anular una liquidación entera, o volver a ponerla.
 *
 * No se borra: queda con quién la anuló y cuándo. Sus rubros nuevos dejan de
 * contar y lo ejecutado de los rubros que tocó vuelve a como estaba antes.
 *
 * @returns { cambios, error }
 */
export async function anularLiquidacion({ obra, liquidacion, anular = true, quien = null }) {
  const { error } = await supabase.from("obra_liquidaciones_proveedor").update(anular
    ? { anulada: true, anulada_por: quien?.id ?? null, anulada_nombre: quien?.name || null, anulada_at: new Date().toISOString() }
    : { anulada: false, anulada_por: null, anulada_nombre: null, anulada_at: null }).eq("id", liquidacion.id);
  if (error) return { error: dicho(error) };
  const w = await escribirEjecutado({ obra, lineas: liquidacion.lineas || [], anulada: anular,
    eran: loQueDejaba(liquidacion.lineas, { anulada: !anular }), quien });
  return { cambios: w.cambios, error: w.error || null };
}
