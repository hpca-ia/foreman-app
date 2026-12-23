// LIQUIDACIONES A PROVEEDORES: lo que se lee y se escribe en la base.
//
// Leer: las cuentas vienen hechas de la base (liq_resumen, liq_contrato,
// liq_planilla, migración 237). La pantalla no suma nada por su cuenta.
//
// Escribir: lo del borrador se guarda directo en sus tablas, casilla por
// casilla. Lo que cambia el recorrido (crear, enviar, aprobar, observar,
// aprobar un precio) va SIEMPRE por las funciones de la 237, que comprueban el
// paso y el permiso, firman con la persona de la sesión y anotan el historial.
import { supabase } from "../../lib/supabase";
import { subirArchivo as subirAlAlmacen } from "../../lib/archivos";
import { buscarOCrear } from "../../lib/proveedores";
import { rutaDelArchivo } from "./reglas";

const BUCKET = "task-files";
const falta = e => /relation|does not exist|schema cache|Could not find/i.test(e?.message || "");
export const SIN_237 = "Falta correr la migración 237 (liquidaciones a proveedores) en esta base.";
const dice = e => (falta(e) ? SIN_237 : e?.message || "No se pudo guardar. Probá de nuevo.");
const numero = v => (v == null || v === "" ? null : Number(v));

async function llamar(funcion, datos) {
  const { data, error } = await supabase.rpc(funcion, datos);
  return error ? { error: dice(error) } : { dato: data };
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
  return { contrato: r.dato };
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
  })));
  return error ? { error: dice(error) } : {};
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

export async function guardarLinea(id, cambios) {
  const { error } = await supabase.from("liq_planilla_lineas").update(cambios).eq("id", Number(id));
  return error ? { error: dice(error) } : {};
}

export async function borrarLinea(id) {
  const { error } = await supabase.from("liq_planilla_lineas").delete().eq("id", Number(id));
  return error ? { error: dice(error) } : {};
}

/**
 * Un archivo de la planilla: el papel del proveedor (sin línea) o el respaldo
 * de una línea. Si la línea es de un rubro y todavía no existe, se crea.
 */
export async function subirArchivo({ contratoId, planillaId, lineaId = null, contratoRubroId = null, file, quien = null }) {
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

export async function quitarArchivo(archivo) {
  const { error } = await supabase.from("liq_archivos").delete().eq("id", Number(archivo.id));
  if (error) return { error: dice(error) };
  await supabase.storage.from(BUCKET).remove([archivo.storage_path]);
  return {};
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
export const pagarAnticipo = (contratoId, pago) => llamar("liq_pagar_anticipo", { p_contrato: Number(contratoId), ...datosDelPago(pago) });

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
