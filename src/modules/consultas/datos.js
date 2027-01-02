// LAS CONSULTAS AL DISEÑADOR: lo que se lee y lo que se escribe en la base.
//
// Leer, directo de las tablas: la base entrega solo lo que cada uno ve por su
// cargo (la consulta sobre un documento la ve quien ve ese documento).
//
// Escribir, SIEMPRE por las funciones de la migración 516: ninguna tabla
// admite un cambio a mano. La función comprueba el estado, numera, firma con
// la persona de la sesión y escribe la historia, todo o nada.
import { supabase } from "../../lib/supabase";
import { subirArchivo, enlacesArchivos } from "../../lib/archivos";
import { rutaDelArchivo, porQueNoSube, lasQueMeEsperan } from "./reglas";
import { losEnlacesDelCde } from "../documentos/enlacesDelCde";

const falta = e => /relation|does not exist|schema cache|Could not find/i.test(e?.message || "");
export const SIN_CONSULTAS = "Falta la migración 516 del CDE en esta base.";
const dice = e => (falta(e) ? SIN_CONSULTAS : e?.message || "No se pudo guardar. Probá de nuevo.");
const numero = v => (v == null || v === "" ? null : Number(v));
const firma = quien => ({ p_autor_id: quien?.id ?? null, p_autor_nombre: quien?.name || null });

async function llamar(funcion, datos) {
  const { data, error } = await supabase.rpc(funcion, datos);
  return error ? { error: dice(error) } : { dato: data };
}

// ── Leer ──

/**
 * Las consultas de estos proyectos, la más nueva primero, y cuántos archivos
 * trae la pregunta de cada una. Van también las de esta persona —las que
 * preguntó y las que le preguntaron— aunque sean de un proyecto al que no
 * entra: la consulta es entre quien pregunta y quien responde.
 * @returns { consultas, archivos: { [consulta_id]: cuántos }, sinTablas, error }
 */
export async function cargarConsultas(leadIds = [], usuarioId = null) {
  const ids = [...new Set((leadIds || []).map(Number).filter(Boolean))];
  const yo = Number(usuarioId) || null;
  const porId = new Map();
  const pedidos = [];
  for (let i = 0; i < ids.length; i += 150) pedidos.push(supabase.from("consultas").select("*").in("lead_id", ids.slice(i, i + 150)).order("created_at", { ascending: false }).limit(1000));
  if (yo) pedidos.push(supabase.from("consultas").select("*").or(`responsable_id.eq.${yo},creado_por.eq.${yo}`).order("created_at", { ascending: false }).limit(1000));
  for (const { data, error } of await Promise.all(pedidos)) {
    if (error) return { consultas: [], archivos: {}, sinTablas: falta(error), error: dice(error) };
    for (const c of data || []) porId.set(c.id, c);
  }
  const consultas = [...porId.values()].sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")) || Number(b.id) - Number(a.id));
  // Los archivos son un adorno de la lista: si no llegan, la lista sale igual.
  const archivos = {};
  for (let i = 0; i < consultas.length; i += 200) {
    const { data } = await supabase.from("consulta_archivos").select("consulta_id").is("mensaje_id", null)
      .in("consulta_id", consultas.slice(i, i + 200).map(c => c.id)).limit(5000);
    for (const a of data || []) archivos[a.consulta_id] = (archivos[a.consulta_id] || 0) + 1;
  }
  return { consultas, archivos, sinTablas: false };
}

/**
 * Una consulta con todo lo suyo: lo que se dijo, los archivos y la historia.
 * @returns { consulta, mensajes, archivos, movimientos } o { error }
 */
export async function cargarConsulta(id) {
  const [c, m, a, h] = await Promise.all([
    supabase.from("consultas").select("*").eq("id", id).maybeSingle(),
    supabase.from("consulta_mensajes").select("*").eq("consulta_id", id).order("created_at"),
    supabase.from("consulta_archivos").select("*").eq("consulta_id", id).order("created_at"),
    supabase.from("consulta_movimientos").select("*").eq("consulta_id", id).order("created_at"),
  ]);
  const error = c.error || m.error || a.error || h.error;
  if (error) return { error: dice(error) };
  if (!c.data) return { error: "No se encontró la consulta." };
  return { consulta: c.data, mensajes: m.data || [], archivos: a.data || [], movimientos: h.data || [] };
}

/** Las consultas sobre un documento, para su ficha. Si la base todavía no las tiene, ninguna. */
export async function consultasDelDocumento(documentoId) {
  const { data, error } = await supabase.from("consultas").select("*").eq("documento_id", documentoId).order("created_at", { ascending: false });
  return error ? [] : data || [];
}

/**
 * Las consultas de un proyecto que salieron de una observación, juntadas por
 * observación: { [observacion_id]: [consulta] }, la más nueva primero. Es lo
 * que muestra cada observación en su lista. Si la base todavía no las tiene,
 * ninguna.
 */
export async function consultasDeObservaciones(leadId) {
  const { data, error } = await supabase.from("consultas")
    .select("id,lead_id,codigo,asunto,estado,aclaracion_pendiente,responsable_id,responsable_nombre,creado_por,creado_nombre,fecha_limite,respondida_at,observacion_id")
    .eq("lead_id", leadId).not("observacion_id", "is", null).order("created_at", { ascending: false }).limit(1000);
  const porObservacion = {};
  for (const c of error ? [] : data || []) (porObservacion[c.observacion_id] = porObservacion[c.observacion_id] || []).push(c);
  return porObservacion;
}

/**
 * La observación de la que salió una consulta, como está hoy, con las fotos
 * de cómo estaba. Para mostrarla en la consulta: la foto es lo que el
 * diseñador necesita ver para responder.
 * @returns { observacion, fotos: [{ id, descripcion, url }] } o null si ya no está
 */
export async function observacionDeLaConsulta(observacionId) {
  if (!observacionId) return null;
  const [o, f] = await Promise.all([
    supabase.from("obra_observaciones").select("id,lead_id,titulo,detalle,ubicacion,estado,prioridad").eq("id", observacionId).maybeSingle(),
    supabase.from("observacion_fotos").select("id,storage_path,descripcion,momento,created_at").eq("observacion_id", observacionId).eq("momento", "problema").order("created_at"),
  ]);
  if (o.error || !o.data) return null;
  const lista = f.error ? [] : f.data || [];
  const enlaces = lista.length ? await enlacesArchivos(lista.map(x => x.storage_path)) : [];
  return { observacion: o.data, fotos: lista.map((x, i) => ({ id: x.id, descripcion: x.descripcion || "", url: enlaces[i] || "" })).filter(x => x.url) };
}

/**
 * Las que esperan algo de esta persona: las que tiene que responder y las que
 * preguntó y ya le respondieron o le pidieron aclarar. Para el número del menú.
 */
export async function misConsultas(usuarioId) {
  const yo = Number(usuarioId);
  if (!yo) return [];
  const { data, error } = await supabase.from("consultas")
    .select("id,lead_id,codigo,asunto,estado,aclaracion_pendiente,responsable_id,creado_por,fecha_limite")
    .in("estado", ["abierta", "respondida"])
    .or(`responsable_id.eq.${yo},creado_por.eq.${yo}`);
  return error ? [] : lasQueMeEsperan(data || [], yo);
}

/** Los externos con enlace en un proyecto: a ellos también se les puede preguntar. Los del CDE: no los enlaces solo de Liquidaciones (531). */
export async function externosDe(leadId) {
  const { data, error } = await losEnlacesDelCde(soloDelCde => soloDelCde(supabase.from("documento_accesos").select("id,nombre,empresa,email,vence_el,cortado_at").eq("lead_id", leadId)).order("nombre"));
  return error ? [] : data || [];
}

/**
 * Lo que hace falta para preguntar en un proyecto: sus documentos con la
 * revisión vigente, las disciplinas para agruparlos, los rubros de su obra
 * —sin precios: se elige de qué se trata, no cuánto vale—, los externos con
 * enlace y la sigla.
 * @returns { documentos, disciplinas, rubros, accesos, sigla, error }
 */
export async function cargarParaPreguntar(lead) {
  const [d, disc, x, s, r] = await Promise.all([
    supabase.from("documentos").select("id,codigo,titulo,disciplina_id,cargos,revision_vigente_id").eq("lead_id", lead.id),
    supabase.from("documento_disciplinas").select("id,codigo,nombre,orden"),
    losEnlacesDelCde(soloDelCde => soloDelCde(supabase.from("documento_accesos").select("id,nombre,empresa,email,vence_el,cortado_at").eq("lead_id", lead.id)).order("nombre")),
    supabase.from("documento_proyectos").select("sigla").eq("lead_id", lead.id).maybeSingle(),
    lead.obra_id
      ? supabase.from("obra_rubros").select("id,numero,descripcion,capitulo,capitulo_orden,orden,unidad,oculto,anulado_por_oc").eq("obra_id", lead.obra_id).order("capitulo_orden").order("orden").limit(2000)
      : Promise.resolve({ data: [] }),
  ]);
  const error = d.error || disc.error || x.error;
  if (error) return { documentos: [], disciplinas: [], rubros: [], accesos: [], sigla: "", error: dice(error) };
  const vigentes = (d.data || []).map(doc => doc.revision_vigente_id).filter(Boolean);
  const revs = vigentes.length ? await supabase.from("documento_revisiones").select("id,revision,anulada_at").in("id", vigentes) : { data: [] };
  const porId = new Map((revs.data || []).map(v => [v.id, v]));
  return {
    documentos: (d.data || []).map(doc => ({ ...doc, revision: porId.get(doc.revision_vigente_id)?.revision || "" })),
    disciplinas: disc.data || [],
    rubros: (r.data || []).filter(rubro => !rubro.oculto && !rubro.anulado_por_oc),
    accesos: x.data || [],
    sigla: s.data?.sigla || "",
  };
}

// ── Escribir ──

/**
 * Enviar una consulta. El número lo da la base.
 * @param aQuien         lo que devuelve reglas.aQuienDe
 * @param observacionId  la observación de obra de la que sale, si sale de una
 * @returns { consulta } o { error }
 */
export async function nuevaConsulta({ leadId, asunto, pregunta, fecha, documentoId = null, rubroId = null, observacionId = null, aQuien, quien = null }) {
  const porNombre = !aQuien?.responsableId && !aQuien?.accesoId;
  const r = await llamar("consulta_nueva", {
    p_lead_id: Number(leadId), p_asunto: asunto, p_pregunta: pregunta, p_fecha_limite: fecha,
    p_documento_id: numero(documentoId), p_obra_rubro_id: numero(rubroId),
    p_responsable_id: aQuien?.responsableId ?? null, p_acceso_id: aQuien?.accesoId ?? null,
    p_responsable_nombre: porNombre ? aQuien?.nombre || null : null, p_responsable_empresa: porNombre ? aQuien?.empresa || null : null,
    ...firma(quien),
    // Solo cuando sale de una: la que no, se pide igual que siempre.
    ...(numero(observacionId) ? { p_observacion_id: numero(observacionId) } : {}),
  });
  return r.error ? r : { consulta: r.dato };
}

/**
 * Antes de responder: pedir una aclaración (`pide`) o darla. Si llegó por otro
 * lado, `porDonde` dice por dónde y `deNombre` quién la dijo.
 * @returns { mensaje } o { error }
 */
export async function aclarar({ consulta, texto, pide = false, deNombre = "", deEmpresa = "", porDonde = "foreman", quien = null }) {
  const r = await llamar("consulta_aclarar", { p_consulta: consulta.id, p_texto: texto, p_pide: !!pide, p_de_nombre: deNombre || null, p_de_empresa: deEmpresa || null, p_por_donde: porDonde, ...firma(quien) });
  return r.error ? r : { mensaje: r.dato };
}

/** La respuesta oficial; sobre una ya respondida, reemplaza a la anterior. @returns { mensaje } o { error } */
export async function responder({ consulta, texto, deNombre = "", deEmpresa = "", porDonde = "foreman", quien = null }) {
  const r = await llamar("consulta_responder", { p_consulta: consulta.id, p_texto: texto, p_de_nombre: deNombre || null, p_de_empresa: deEmpresa || null, p_por_donde: porDonde, ...firma(quien) });
  return r.error ? r : { mensaje: r.dato };
}

/** La respuesta no alcanzó: vuelve a abierta, con lo que falta y fecha nueva. @returns { mensaje } o { error } */
export async function volverAPreguntar({ consulta, texto, fecha, quien = null }) {
  const r = await llamar("consulta_volver_a_preguntar", { p_consulta: consulta.id, p_texto: texto, p_fecha_limite: fecha, ...firma(quien) });
  return r.error ? r : { mensaje: r.dato };
}

const conConsulta = r => (r.error ? r : { consulta: r.dato });

export const cerrar = async (consulta, quien) => conConsulta(await llamar("consulta_cerrar", { p_consulta: consulta.id, ...firma(quien) }));
export const reabrir = async (consulta, motivo, quien) => conConsulta(await llamar("consulta_reabrir", { p_consulta: consulta.id, p_motivo: motivo, ...firma(quien) }));
export const anular = async (consulta, motivo, quien) => conConsulta(await llamar("consulta_anular", { p_consulta: consulta.id, p_motivo: motivo, ...firma(quien) }));
export const cambiarFecha = async (consulta, fecha, quien) => conConsulta(await llamar("consulta_cambiar_fecha", { p_consulta: consulta.id, p_fecha_limite: fecha, ...firma(quien) }));

/** @param aQuien  lo que devuelve reglas.aQuienDe */
export async function cambiarResponsable(consulta, aQuien, quien) {
  const porNombre = !aQuien?.responsableId && !aQuien?.accesoId;
  return conConsulta(await llamar("consulta_cambiar_responsable", {
    p_consulta: consulta.id, p_responsable_id: aQuien?.responsableId ?? null, p_acceso_id: aQuien?.accesoId ?? null,
    p_responsable_nombre: porNombre ? aQuien?.nombre || null : null, p_responsable_empresa: porNombre ? aQuien?.empresa || null : null,
    ...firma(quien),
  }));
}

/** @param impacto  lo que devuelve reglas.impactoParaGuardar: { costo, monto, plazo, dias, nota } */
export const anotarImpacto = async (consulta, impacto, quien) => conConsulta(await llamar("consulta_impacto", {
  p_consulta: consulta.id, p_costo: impacto.costo, p_costo_monto: impacto.monto, p_plazo: impacto.plazo, p_plazo_dias: impacto.dias, p_nota: impacto.nota, ...firma(quien),
}));

// ── Los archivos ──

/**
 * Sube un archivo a la carpeta de la consulta y lo anota. Sin `mensajeId` es
 * de la pregunta.
 * @returns { archivo } o { error }
 */
export async function adjuntar(consulta, archivo, { mensajeId = null, quien = null, orden = 0 } = {}) {
  const no = porQueNoSube(archivo);
  if (no) return { error: no };
  const ruta = rutaDelArchivo(consulta, archivo.name, Date.now(), orden);
  const subida = await subirArchivo(ruta, archivo);
  if (subida.error) return { error: `«${archivo.name}» no subió${subida.error.message ? `: ${subida.error.message}` : "."}` };
  const r = await llamar("consulta_adjuntar", { p_consulta: consulta.id, p_storage_path: ruta, p_nombre: archivo.name, p_mensaje: mensajeId, p_tipo: archivo.type || null, p_tamano: archivo.size, ...firma(quien) });
  return r.error ? { error: `«${archivo.name}» no quedó anotado: ${r.error}` } : { archivo: r.dato };
}

/**
 * Varios, de a uno: si uno falla, los demás siguen.
 * @returns { subidos: [archivo], fallas: [texto] }
 */
export async function adjuntarVarios(consulta, archivos = [], opciones = {}) {
  const subidos = [], fallas = [];
  let orden = 0;
  for (const archivo of archivos) {
    const r = await adjuntar(consulta, archivo, { ...opciones, orden: orden++ });
    if (r.error) fallas.push(r.error); else subidos.push(r.archivo);
  }
  return { subidos, fallas };
}

/** Un enlace que caduca para cada archivo: { [id]: dirección }. */
export async function enlacesDeArchivos(archivos = []) {
  if (!archivos.length) return {};
  const enlaces = await enlacesArchivos(archivos.map(a => a.storage_path));
  return Object.fromEntries(archivos.map((a, i) => [a.id, enlaces[i]]).filter(([, url]) => url));
}

// ── El aviso ──

/** Le avisa por correo a quien se le preguntó, si es del equipo (api/_aviso-consulta.js). @returns { ok, motivo } */
export async function avisarLaConsulta(consultaId) {
  try {
    const r = await fetch("/api/aviso?de=consulta", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ consultaId }) });
    const d = await r.json().catch(() => ({}));
    return { ok: r.ok && d.ok !== false, motivo: d.error || d.motivo || "" };
  } catch { return { ok: false, motivo: "No hay conexión." }; }
}
