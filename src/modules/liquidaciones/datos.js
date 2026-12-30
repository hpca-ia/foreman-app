// LIQUIDACIONES A PROVEEDORES: lo que se lee y se escribe en la base.
//
// Leer: las cuentas vienen hechas de la base (liq_resumen, liq_contrato,
// liq_planilla, migraciones 237 y 242). La pantalla no suma nada por su cuenta.
//
// Escribir: lo del borrador se guarda directo en sus tablas, casilla por
// casilla. Lo que cambia el recorrido (crear, enviar, aprobar, observar,
// aprobar un precio) va SIEMPRE por las funciones de la 237, que comprueban el
// paso y el permiso, firman con la persona de la sesión y anotan el historial.
//
// Los anticipos entregados (242) los carga solo la oficina y siempre por sus
// funciones: la pantalla manda cuál pago es, y el valor lo lee la base.
import { supabase } from "../../lib/supabase";
import { subirArchivo as subirAlAlmacen } from "../../lib/archivos";
import { buscarOCrear, nucleo, listarProveedores, esElMismo } from "../../lib/proveedores";
import { rutaDelArchivo, nombreDelPapel, comprobantesDelAnticipo, sobreLaCotizacion, alCambiarDeProveedor } from "./reglas";
import { ordenesDelContrato, papelesDeEsasOrdenes, cotizacionesDelContrato as armarCotizaciones, filasDelContrato } from "./renglonesDesdeCotizaciones";

const BUCKET = "task-files";
const falta = e => /relation|does not exist|schema cache|Could not find/i.test(e?.message || "");
export const SIN_237 = "Falta correr la migración 237 (liquidaciones a proveedores) en esta base.";
export const SIN_242 = "Falta correr la migración 242 (anticipos entregados y anexos) en esta base.";
export const SIN_247 = "Falta correr la migración 247 (liquidaciones contra una orden de cambio por aprobar) en esta base.";
export const SIN_245 = "Falta correr la migración 245 (los renglones de las cotizaciones, al contrato) en esta base.";
const dice = (e, sin = SIN_237) => (falta(e) ? sin : e?.message || "No se pudo guardar. Probá de nuevo.");
const numero = v => (v == null || v === "" ? null : Number(v));

async function llamar(funcion, datos, sin = SIN_237) {
  const { data, error } = await supabase.rpc(funcion, datos);
  return error ? { error: dice(error, sin) } : { dato: data };
}

// ── Leer ──

/** Los proyectos que tienen obra, sin los perdidos. */
export async function cargarProyectos() {
  const { data, error } = await supabase.from("leads").select("id,nombre,resultado,obra_id").not("obra_id", "is", null).order("nombre");
  if (error) return { proyectos: [], error: dice(error) };
  return { proyectos: (data || []).filter(l => l.resultado !== "perdido") };
}

/** Cada planilla de estas obras, con su total a pagar hecho por la base. */
export async function cargarResumen(obraIds = []) {
  const ids = [...new Set(obraIds.map(Number).filter(Boolean))];
  if (!ids.length) return { planillas: [] };
  const r = await llamar("liq_resumen", { p_obras: ids });
  if (r.error) return { planillas: [], error: r.error, sinTablas: r.error === SIN_237 };
  return { planillas: r.dato || [] };
}

/** Los contratos de estas obras. */
export async function cargarContratos(obraIds = []) {
  const ids = [...new Set(obraIds.map(Number).filter(Boolean))];
  if (!ids.length) return { contratos: [] };
  const { data, error } = await supabase.from("liq_contratos").select("*").in("obra_id", ids).order("created_at", { ascending: false });
  if (error) return { contratos: [], error: dice(error), sinTablas: falta(error) };
  return { contratos: data || [] };
}

/** Un contrato con sus rubros, sus planillas y cómo va. */
export async function cargarContrato(id) {
  const r = await llamar("liq_contrato", { p_contrato: Number(id) });
  if (r.error) return { error: r.error };
  if (!r.dato) return { error: "No se encontró el contrato." };
  return { contrato: { ...r.dato, rubros: await conSusPartidas(id, r.dato.rubros) } };
}

/**
 * A qué orden de cambio por aprobar va cada renglón del contrato (247). La
 * función de la base no lo trae, y no se la cambió para eso: lo que ella
 * devuelve también lo lee el enlace del proveedor. Sin la 247, o sin ninguno,
 * los renglones quedan como vinieron.
 */
async function conSusPartidas(contratoId, rubros = []) {
  const { data, error } = await supabase.from("liq_contrato_rubros").select("id,orden_cambio_linea_id")
    .eq("contrato_id", Number(contratoId)).not("orden_cambio_linea_id", "is", null);
  if (error || !data?.length) return rubros || [];
  const partida = new Map(data.map(x => [Number(x.id), Number(x.orden_cambio_linea_id)]));
  return (rubros || []).map(x => (partida.has(Number(x.id)) ? { ...x, orden_cambio_linea_id: partida.get(Number(x.id)) } : x));
}

/** Una planilla con todo lo suyo y sus cuentas. */
export async function cargarPlanilla(id) {
  const r = await llamar("liq_planilla", { p_planilla: Number(id) });
  if (r.error) return { error: r.error };
  if (!r.dato) return { error: "No se encontró la planilla." };
  return { planilla: r.dato };
}

/** Los rubros del presupuesto de la obra, para elegir en el panel del costado. */
export async function rubrosDeLaObra(obraId) {
  if (!obraId) return [];
  const { data } = await supabase.from("obra_rubros").select("*").eq("obra_id", Number(obraId))
    .order("capitulo_orden").order("orden").limit(3000);
  return (data || []).filter(r => !r.oculto && !r.anulado_por_oc);
}

/**
 * Las órdenes de cambio de la obra y sus partidas, para elegir al costado una
 * adición de una orden que todavía no se aprobó (247). Todas, y no solo las que
 * esperan: así se puede decir también por qué una partida ya no espera nada.
 * Quien no ve las órdenes de cambio recibe la lista vacía.
 */
export async function ordenesDeCambioDeLaObra(obraId) {
  if (!obraId) return { ordenes: [], lineas: [] };
  const { data: ordenes } = await supabase.from("ordenes_cambio")
    .select("id,codigo,numero,titulo,estado,anulada,reemplazada_at,revision_de").eq("obra_id", Number(obraId));
  if (!ordenes?.length) return { ordenes: [], lineas: [] };
  const { data: lineas } = await supabase.from("orden_cambio_lineas")
    .select("id,orden_id,tipo,item,descripcion,unidad,cantidad,precio_unitario,orden").in("orden_id", ordenes.map(o => o.id));
  return { ordenes, lineas: lineas || [] };
}

// ── El contrato ──

export async function nuevoContrato({ obraId, proveedor, ruc = "", objeto = "", fecha = null }) {
  if (!String(proveedor || "").trim()) return { error: "Falta el proveedor." };
  const p = await buscarOCrear({ nombre: proveedor, ruc: String(ruc || "").trim() || null });
  const r = await llamar("liq_contrato_nuevo", {
    p_obra_id: Number(obraId), p_proveedor_id: numero(p?.id), p_proveedor_nombre: String(proveedor).trim(),
    p_proveedor_ruc: String(ruc || p?.ruc || "").trim() || null, p_objeto: objeto, p_fecha: fecha || null,
  });
  return r.error ? r : { contrato: r.dato };
}

/** Una casilla del contrato: proveedor, objeto, fecha, anticipo, garantía o IVA. */
export async function guardarContrato(id, cambios) {
  const { error } = await supabase.from("liq_contratos").update(cambios).eq("id", Number(id));
  return error ? { error: dice(error) } : {};
}

/**
 * Otro proveedor para un contrato que ya existe, o el mismo con el nombre
 * corregido. Su RUC viene con él (reglas.js, `alCambiarDeProveedor`) y, si de
 * verdad es nuevo, entra al listado de proveedores igual que al crear el contrato.
 *
 * @param antes       { nombre, ruc } que tiene hoy el contrato
 * @param elegidoRuc  el RUC del que se eligió de las sugerencias, si traía
 * @returns { nombre, ruc, otro, rucBorrado } o { error }
 */
export async function cambiarProveedor(id, { nombre, antes = {}, elegidoRuc = null } = {}) {
  const limpio = String(nombre || "").trim();
  if (!limpio) return { error: "El proveedor no puede quedar vacío." };
  const lista = await listarProveedores();
  const enLista = lista.find(p => nucleo(p.nombre) === nucleo(limpio)) || null;
  const q = alCambiarDeProveedor({ nombre: limpio, antes, enLista, elegidoRuc, esElMismo });
  const p = await buscarOCrear({ nombre: limpio, ruc: q.ruc }, lista);
  // Sin RUC a la vista, vale el que el listado le conoce a ese proveedor.
  const ruc = q.ruc || (q.otro ? String(p?.ruc || "").trim() || null : null);
  const r = await guardarContrato(id, { proveedor_nombre: limpio, proveedor_ruc: ruc, proveedor_id: numero(p?.id) });
  return r.error ? r : { ...q, ruc, rucBorrado: q.rucBorrado && !ruc };
}

/** Solo un contrato sin planillas: la base no deja borrar uno que ya tiene. */
export async function borrarContrato(id) {
  const { error } = await supabase.from("liq_contratos").delete().eq("id", Number(id));
  return error ? { error: dice(error) } : {};
}

/**
 * Un renglón del contrato. Nace con lo que ya se escribió en el renglón vacío
 * del final (`valores`): así nunca queda uno en blanco.
 */
export async function agregarRubro(contratoId, { orden, esTitulo = false, valores = {} }) {
  const { data, error } = await supabase.from("liq_contrato_rubros")
    .insert({ contrato_id: Number(contratoId), orden, es_titulo: !!esTitulo, descripcion: esTitulo ? "TÍTULO" : "", ...valores }).select().single();
  return error ? { error: dice(error) } : { rubro: data };
}

export async function guardarRubro(id, cambios) {
  const { error } = await supabase.from("liq_contrato_rubros").update(cambios).eq("id", Number(id));
  return error ? { error: dice(error) } : {};
}

export async function borrarRubro(id) {
  const { error } = await supabase.from("liq_contrato_rubros").delete().eq("id", Number(id));
  return error ? { error: dice(error) } : {};
}

/** Varios rubros de una vez: los que NOVA leyó de la oferta y se eligieron. */
export async function agregarRubros(contratoId, filas = []) {
  if (!filas.length) return {};
  const { error } = await supabase.from("liq_contrato_rubros").insert(filas.map(f => ({
    contrato_id: Number(contratoId), orden: f.orden, es_titulo: false, descripcion: f.descripcion, unidad: f.unidad || null,
    cantidad: Number(f.cantidad) || 0, precio_unitario: Number(f.precio_unitario) || 0, obra_rubro_id: numero(f.obra_rubro_id),
    // De qué cotización de una orden de compra vino (migración 245). Lo escrito a mano y la oferta no lo llevan.
    ...(f.cotizacion_adjunto_id ? { cotizacion_adjunto_id: Number(f.cotizacion_adjunto_id) } : {}),
  })));
  return error ? { error: dice(error, filas.some(f => f.cotizacion_adjunto_id) ? SIN_245 : SIN_237) } : {};
}

// ── Las cotizaciones de sus órdenes de compra, como renglones del contrato ──

/**
 * Las órdenes de compra de este contrato —las de sus anticipos y las
 * aprobadas a su nombre en el proyecto—, cada una con su cotización y los
 * renglones que se pueden traer. Qué cuenta lo dice renglonesDesdeCotizaciones.js.
 *
 * @param contrato  { id, obra_id, proveedor_nombre }
 * @returns { cotizaciones } · { cotizaciones: [], sin245: true } · { cotizaciones: [], error }
 */
export async function cotizacionesDelContrato(contrato) {
  const kid = Number(contrato?.id), obraId = Number(contrato?.obra_id);
  if (!kid || !obraId) return { cotizaciones: [] };
  const unicos = lista => [...new Set(lista.map(Number).filter(Boolean))];
  const leer = async (consulta) => { const { data, error } = await consulta; if (error) throw error; return data || []; };
  const en = (tabla, columnas, campo, valores, extra = q => q) =>
    (valores.length ? leer(extra(supabase.from(tabla).select(columnas).in(campo, valores))) : Promise.resolve([]));
  const DE_LA_ORDEN = "id,obra_id,descripcion,proveedor,estado,proforma_id,factura_id";
  try {
    const { data: rubros, error: e0 } = await supabase.from("liq_contrato_rubros").select("id,cotizacion_adjunto_id").eq("contrato_id", kid);
    if (e0) return falta(e0) ? { cotizaciones: [], sin245: true } : { cotizaciones: [], error: e0.message };
    const anticipos = await leer(supabase.from("liq_anticipos").select("id,origen,pago_id,factura_id,caja_gasto_id,solicitud_id,descartado_at").eq("contrato_id", kid));
    const pagos = await en("obra_pagos", "id,factura_id", "id", unicos(anticipos.map(a => a.pago_id)));
    // Las órdenes del proyecto, y las de sus anticipos aunque figuren en otro lado.
    const [deLaObra, deLaTr, sinPapel] = await Promise.all([
      leer(supabase.from("compras_solicitudes").select(DE_LA_ORDEN).eq("obra_id", obraId).limit(3000)),
      en("compras_solicitudes", DE_LA_ORDEN, "factura_id", unicos([...pagos.map(x => x.factura_id), ...anticipos.map(a => a.factura_id)])),
      en("compras_solicitudes", DE_LA_ORDEN, "id", unicos(anticipos.map(a => a.solicitud_id))),
    ]);
    const ordenes = [...new Map([...deLaObra, ...deLaTr, ...sinPapel].map(o => [Number(o.id), o])).values()];
    const suyas = ordenesDelContrato({ contrato, anticipos, pagos, ordenes });
    const adjuntos = await en("compras_adjuntos", "id,solicitud_id,tipo,storage_path,nombre,monto,proveedor,es_factura,papel_es,lectura", "solicitud_id",
      unicos(suyas.map(s => s.orden.id)), q => q.eq("tipo", "cotizacion").order("id"));
    const items = await en("compras_items", "id,solicitud_id,adjunto_id,orden,descripcion,cantidad,unidad,unitario,monto,aprobado,obra_rubro_id", "adjunto_id",
      unicos(papelesDeEsasOrdenes(suyas, adjuntos, nucleo)), q => q.order("adjunto_id").order("orden"));
    return { cotizaciones: armarCotizaciones({ contrato, anticipos, pagos, ordenes, adjuntos, items, rubros: rubros || [], nucleo }) };
  } catch (e) {
    return { cotizaciones: [], error: e?.message || "No se pudieron leer las cotizaciones de sus órdenes de compra." };
  }
}

/**
 * Traer al contrato los renglones de esas cotizaciones. La que ya está —otra
 * pantalla la trajo un instante antes— no se trae de nuevo.
 *
 * @param rubrosObra  los rubros del presupuesto, para no arrastrar uno que ya no está a la vista
 * @returns { traidas } las que entraron · { traidas: [], yaEstaban: true } · { error }
 */
export async function traerCotizaciones(contratoId, cotizaciones = [], rubrosObra = null) {
  const kid = Number(contratoId);
  const pedidas = (cotizaciones || []).filter(c => c?.papel?.id && c.renglones?.length);
  if (!kid || !pedidas.length) return { traidas: [] };
  const { data: hay, error } = await supabase.from("liq_contrato_rubros").select("orden,cotizacion_adjunto_id").eq("contrato_id", kid);
  if (error) return { error: dice(error, SIN_245) };
  const ya = new Set((hay || []).map(r => Number(r.cotizacion_adjunto_id)).filter(Boolean));
  const faltan = pedidas.filter(c => !ya.has(Number(c.papel.id)));
  if (!faltan.length) return { traidas: [], yaEstaban: true };
  let orden = (hay || []).reduce((m, r) => Math.max(m, Number(r.orden) || 0), 0);
  const filas = faltan.flatMap(c => filasDelContrato(c, 0, rubrosObra).map(f => ({ ...f, orden: ++orden })));
  const r = await agregarRubros(kid, filas);
  return r.error ? { error: r.error } : { traidas: faltan };
}

/** Un archivo guardado, para leerlo (la oferta, que lee NOVA). */
export async function bajarArchivo(ruta) {
  if (!ruta) return { error: "Primero subí la oferta del proveedor." };
  const { data, error } = await supabase.storage.from(BUCKET).download(ruta);
  return error || !data ? { error: "No se pudo abrir el papel guardado. Probá de nuevo." } : { blob: data };
}

/** La oferta del proveedor, guardada con el contrato. */
export async function subirOferta(contratoId, file) {
  const ruta = rutaDelArchivo({ contratoId, nombre: file.name });
  const { error } = await subirAlAlmacen(ruta, file);
  if (error) return { error: `No se pudo subir «${file.name}»: ${error.message}` };
  return guardarContrato(contratoId, { oferta_path: ruta, oferta_nombre: file.name });
}

// ── La planilla ──

export async function nuevaPlanilla(contratoId, { desde = null, hasta = null } = {}) {
  const r = await llamar("liq_planilla_nueva", { p_contrato: Number(contratoId), p_desde: desde || null, p_hasta: hasta || null });
  return r.error ? r : { planilla: r.dato };
}

/** Una casilla de la planilla: el período, si es la final, actividades u observaciones. */
export async function guardarPlanilla(id, cambios) {
  const { error } = await supabase.from("liq_planillas").update(cambios).eq("id", Number(id));
  return error ? { error: dice(error) } : {};
}

export async function borrarPlanilla(id) {
  const { error } = await supabase.from("liq_planillas").delete().eq("id", Number(id));
  return error ? { error: dice(error) } : {};
}

/** La cantidad del período de un rubro del contrato. */
export async function guardarCantidad(planillaId, contratoRubroId, valor) {
  const { data, error } = await supabase.from("liq_planilla_lineas")
    .upsert({ planilla_id: Number(planillaId), tipo: "rubro", contrato_rubro_id: Number(contratoRubroId), cantidad: valor ?? 0 },
      { onConflict: "planilla_id,contrato_rubro_id" })
    .select("id").single();
  return error ? { error: dice(error) } : { lineaId: data?.id };
}

/** Un trabajo adicional o un descuento del período, vacío para llenar. */
export async function agregarLinea(planillaId, tipo, orden = 0) {
  const { data, error } = await supabase.from("liq_planilla_lineas")
    .insert({ planilla_id: Number(planillaId), tipo, orden, descripcion: "" }).select().single();
  return error ? { error: dice(error) } : { linea: data };
}

/**
 * Un renglón del contrato o un trabajo adicional, contra una adición de una
 * orden de cambio que todavía no se aprobó (247): queda sin rubro hasta que se
 * apruebe, y ese día la base le pone el que sale de la partida. Al elegirle
 * después un rubro, la base sola le saca la partida.
 * @param tabla  "liq_contrato_rubros" | "liq_planilla_lineas"
 */
export async function guardarPartida(tabla, id, lineaId) {
  const { error } = await supabase.from(tabla)
    .update({ obra_rubro_id: null, orden_cambio_linea_id: Number(lineaId) }).eq("id", Number(id));
  if (!error) return {};
  return { error: /orden_cambio_linea_id/.test(error.message || "") ? SIN_247 : dice(error) };
}

export async function guardarLinea(id, cambios) {
  const { error } = await supabase.from("liq_planilla_lineas").update(cambios).eq("id", Number(id));
  return error ? { error: dice(error) } : {};
}

export async function borrarLinea(id) {
  const { error } = await supabase.from("liq_planilla_lineas").delete().eq("id", Number(id));
  return error ? { error: dice(error) } : {};
}

/**
 * La línea de la planilla a la que va un respaldo. La de un rubro del contrato
 * puede no existir todavía (nadie escribió su cantidad): se crea en cero.
 */
async function lineaDelRespaldo({ planillaId, lineaId = null, contratoRubroId = null }) {
  let linea = numero(lineaId);
  if (!linea && contratoRubroId) {
    const { data } = await supabase.from("liq_planilla_lineas").select("id")
      .eq("planilla_id", Number(planillaId)).eq("contrato_rubro_id", Number(contratoRubroId)).maybeSingle();
    linea = data?.id || null;
    if (!linea) {
      const r = await guardarCantidad(planillaId, contratoRubroId, 0);
      if (r.error) return r;
      linea = r.lineaId;
    }
  }
  return { linea };
}

/**
 * Un archivo de la planilla: el papel del proveedor (sin línea) o el respaldo
 * de una línea. Si la línea es de un rubro y todavía no existe, se crea.
 */
export async function subirArchivo({ contratoId, planillaId, lineaId = null, contratoRubroId = null, file, quien = null }) {
  const { linea, error: e0 } = await lineaDelRespaldo({ planillaId, lineaId, contratoRubroId });
  if (e0) return { error: e0 };
  const ruta = rutaDelArchivo({ contratoId, planillaId, nombre: file.name });
  const { error } = await subirAlAlmacen(ruta, file);
  if (error) return { error: `No se pudo subir «${file.name}»: ${error.message}` };
  const { error: e2 } = await supabase.from("liq_archivos").insert({
    contrato_id: Number(contratoId), planilla_id: Number(planillaId), linea_id: linea, storage_path: ruta, nombre: file.name,
    subido_por: quien?.id ?? null, subido_nombre: quien?.name || null,
  });
  if (e2) {
    await supabase.storage.from(BUCKET).remove([ruta]);
    return { error: dice(e2) };
  }
  return {};
}

/**
 * Quita un anexo de la planilla. El archivo se borra solo si se subió acá: un
 * papel tomado del control sigue siendo del control, y allá se queda.
 */
export async function quitarArchivo(archivo) {
  const { error } = await supabase.from("liq_archivos").delete().eq("id", Number(archivo.id));
  if (error) return { error: dice(error) };
  if (!archivo.factura_id) await supabase.storage.from(BUCKET).remove([archivo.storage_path]);
  return {};
}

/** Para qué es un anexo: la nota que lo acompaña en la planilla. */
export async function guardarNotaDelArchivo(id, nota) {
  const { error } = await supabase.from("liq_archivos").update({ nota: String(nota || "").trim() || null }).eq("id", Number(id));
  return error ? { error: dice(error, SIN_242) } : {};
}

/**
 * Los papeles que ya están en el control de la obra: para anexarlos sin
 * subirlos de nuevo. Solo las TR vivas que tienen su papel cargado.
 */
export async function papelesDelControl(obraId) {
  const { data, error } = await supabase.from("obra_facturas")
    .select("id,tr,fecha,numero_factura,razon_social,detalle,total,clase,archivo_url,archivo_nombre")
    .eq("obra_id", Number(obraId)).is("anulada_at", null).not("archivo_url", "is", null)
    .order("fecha", { ascending: false, nullsFirst: false }).order("id", { ascending: false }).limit(2000);
  if (error) return { papeles: [], error: dice(error) };
  return { papeles: (data || []).filter(f => String(f.archivo_url || "").trim()) };
}

// Cómo se llama en la planilla un papel del control: está en reglas.js, que no toca la base.
export { nombreDelPapel };

/** Anexa a la planilla (o a uno de sus renglones) un papel del control. La ruta del archivo la pone la base. */
export async function anexarDelControl({ contratoId, planillaId, lineaId = null, contratoRubroId = null, factura, quien }) {
  const { linea, error: e0 } = await lineaDelRespaldo({ planillaId, lineaId, contratoRubroId });
  if (e0) return { error: e0 };
  const { error } = await supabase.from("liq_archivos").insert({
    contrato_id: Number(contratoId), planilla_id: Number(planillaId), linea_id: linea, factura_id: Number(factura.id),
    storage_path: factura.archivo_url, nombre: nombreDelPapel(factura),
    subido_por: quien?.id ?? null, subido_nombre: quien?.name || null,
  });
  return error ? { error: dice(error, SIN_242) } : {};
}

// ── Los comprobantes de los anticipos ──

/**
 * Los papeles de cada anticipo, leídos de donde ya están: el comprobante del
 * pago (del control o de la orden de compra), el papel de la caja chica o el
 * que se le subió a mano, y la cotización de su orden de compra. No se copia
 * nada: la planilla abre el papel que hoy está allá.
 *
 * @param anticipos  los de `liq_planilla` o `liq_contrato` (alcanza con su id)
 * @returns { papeles: { [id]: [{ nombre, ruta, que }] }, notas: { [id]: lo que hay que saber de su cotización }, error }
 */
export async function papelesDeLosAnticipos(anticipos = []) {
  const ids = [...new Set((anticipos || []).map(a => Number(a?.id)).filter(Boolean))];
  if (!ids.length) return { papeles: {} };
  const unicos = lista => [...new Set(lista.map(Number).filter(Boolean))];
  const leer = async (tabla, columnas, campo, valores, extra = q => q) => {
    if (!valores.length) return [];
    const { data, error } = await extra(supabase.from(tabla).select(columnas).in(campo, valores));
    if (error) throw error;
    return data || [];
  };
  try {
    const filas = await leer("liq_anticipos", "id,origen,pago_id,factura_id,caja_gasto_id,solicitud_id,archivo_path,archivo_nombre,monto", "id", ids);
    const pagos = await leer("obra_pagos", "id,factura_id,archivo_url,archivo_nombre", "id", unicos(filas.map(f => f.pago_id)));
    const facturas = await leer("obra_facturas", "id,tr,clase,numero_factura,razon_social,archivo_url,archivo_nombre,caja_gasto_id", "id",
      unicos([...pagos.map(p => p.factura_id), ...filas.map(f => f.factura_id)]));
    // Las órdenes de compra: las de esas TR y las que se pagaron sin papel en el control.
    const DE_LA_ORDEN = "id,factura_id,proveedor,proforma_id,estado";
    const [deLaTr, sinPapel, gastos] = await Promise.all([
      leer("compras_solicitudes", DE_LA_ORDEN, "factura_id", unicos(facturas.map(f => f.id))),
      leer("compras_solicitudes", DE_LA_ORDEN, "id", unicos(filas.map(f => f.solicitud_id))),
      leer("cajas_gastos", "id,archivo_url,archivo_nombre", "id", unicos([...filas.map(f => f.caja_gasto_id), ...facturas.map(f => f.caja_gasto_id)])),
    ]);
    const ordenes = [...deLaTr, ...sinPapel.filter(o => !deLaTr.some(x => Number(x.id) === Number(o.id)))];
    // De cada orden, sus comprobantes de pago y sus cotizaciones (cuál es la suya lo dice reglas.js).
    const adjuntos = await leer("compras_adjuntos", "id,solicitud_id,tipo,storage_path,nombre,monto,proveedor,es_factura,papel_es", "solicitud_id",
      unicos([...ordenes.map(o => o.id), ...filas.map(f => f.solicitud_id)]), q => q.in("tipo", ["pago", "cotizacion"]).order("id"));
    const fuentes = { pagos, facturas, gastos, ordenes, adjuntos, nucleo };
    const papeles = {}, notas = {};
    for (const id of ids) {
      const fila = filas.find(f => Number(f.id) === id);
      papeles[id] = comprobantesDelAnticipo(fila, fuentes);
      const nota = sobreLaCotizacion(fila, fuentes);
      if (nota) notas[id] = nota;
    }
    return { papeles, notas };
  } catch (e) {
    return { papeles: null, error: dice(e, SIN_242) };
  }
}

// ── Los anticipos entregados ──

/**
 * Los pagos del proyecto que pueden ser anticipos de este contrato. Sin
 * `busca`: los que están a nombre del contratista. Con `busca`: cualquier pago
 * del proyecto, para los que salieron a otro nombre.
 */
export async function pagosDelContratista(contratoId, busca = "") {
  const r = await llamar("liq_pagos_del_contratista", { p_contrato: Number(contratoId), p_busca: String(busca || "").trim() || null }, SIN_242);
  return r.error ? { pagos: [], error: r.error } : { pagos: r.dato || [] };
}
/** Trae de una vez los pagos a nombre del contratista que todavía no están en la lista. Devuelve cuántos. */
export const traerAnticipos = contratoId => llamar("liq_anticipos_traer", { p_contrato: Number(contratoId) }, SIN_242);
/** Pone estos pagos en la lista; con `noEs`, anota que no son de este contrato. */
export const tomarAnticipos = (contratoId, claves, noEs = false) =>
  llamar("liq_anticipo_tomar", { p_contrato: Number(contratoId), p_claves: claves, p_no_es: !!noEs }, SIN_242);
export const anticipoAMano = contratoId => llamar("liq_anticipo_a_mano", { p_contrato: Number(contratoId) }, SIN_242);
export const guardarAnticipo = (id, cambios) => llamar("liq_anticipo_guardar", { p_anticipo: Number(id), p_cambios: cambios }, SIN_242);
export const quitarAnticipo = (id, quitar = true) => llamar("liq_anticipo_quitar", { p_anticipo: Number(id), p_quitar: !!quitar }, SIN_242);
export const anticipoAlDia = id => llamar("liq_anticipo_al_dia", { p_anticipo: Number(id) }, SIN_242);

/** El papel de un anticipo escrito a mano: el recibo, la transferencia. */
export async function subirPapelDelAnticipo({ contratoId, anticipoId, file }) {
  const ruta = rutaDelArchivo({ contratoId, nombre: file.name });
  const { error } = await subirAlAlmacen(ruta, file);
  if (error) return { error: `No se pudo subir «${file.name}»: ${error.message}` };
  const r = await guardarAnticipo(anticipoId, { archivo_path: ruta, archivo_nombre: file.name });
  if (r.error) await supabase.storage.from(BUCKET).remove([ruta]);
  return r;
}

// ── El pago ──

/** Las facturas del proveedor en el control de la obra, con lo que ya se les pagó allá. */
export async function facturasDelProveedor(contratoId) {
  const r = await llamar("liq_facturas_del_proveedor", { p_contrato: Number(contratoId) });
  return r.error ? { facturas: [], error: r.error } : { facturas: r.dato || [] };
}

const datosDelPago = ({ monto, fecha, referencia = "", facturaId = null }) =>
  ({ p_monto: monto, p_fecha: fecha || null, p_referencia: referencia || null, p_factura: facturaId ? Number(facturaId) : null });

export const pagar = (planillaId, pago) => conAvisos(llamar("liq_pagar", { p_planilla: Number(planillaId), ...datosDelPago(pago) }));

// ── El recorrido ──
//
// Cada paso deja en la base una tarea para quien sigue y cierra la anterior
// (migración 237, liq_avisar). Acá solo se pide el correo de cada tarea nueva:
// lo manda el aviso de tareas de siempre. Si el correo no sale, el paso ya quedó.

/** Pide el correo de cada tarea que dejó el paso. */
export function avisarTareas(fila) {
  for (const id of fila?.tareas || []) {
    fetch("/api/aviso?de=tarea", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tareaId: id }) })
      .catch(() => { /* la tarea ya está en su tablero */ });
  }
}
async function conAvisos(promesa) {
  const r = await promesa;
  if (!r.error) avisarTareas(r.dato);
  return r;
}

export const enviar = id => conAvisos(llamar("liq_enviar", { p_planilla: Number(id) }));
export const aprobar = id => conAvisos(llamar("liq_aprobar", { p_planilla: Number(id) }));
export const observar = (id, texto) => conAvisos(llamar("liq_observar", { p_planilla: Number(id), p_texto: texto }));
export const aprobarPrecio = (lineaId, precio = null) => llamar("liq_aprobar_precio", { p_linea: Number(lineaId), p_precio: precio });
