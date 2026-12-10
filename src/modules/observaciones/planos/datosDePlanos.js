// LEER Y GUARDAR LAS MARCAS DE LAS OBSERVACIONES (migración 512).
//
// Cada marca es de una observación de obra del módulo de ADMIN: la observación
// se crea, se resuelve y se verifica con sus mismas funciones
// (observaciones.js). Acá se guarda dónde está y qué se dibujó, y las
// revisiones de cada documento en Observaciones (la 1, la 2…, con su fecha).
import { supabase } from "../../../lib/supabase";
import { enlaceArchivo } from "../../../lib/archivos";
import { crearObservacion, asignarResponsables, subirFotoObs, borrarObservacion, guardarObservacion } from "../observaciones";
import { cargarDocumentos, cargarConfiguracion, enlacesDeVistas } from "../../documentos/datos";
import { enTandas } from "../../documentos/reglas";
import { ubicacionDe, resumenPorDocumento, hoyLocal } from "./marcas";

const falta = e => /relation|does not exist|schema cache|Could not find/i.test(e?.message || "");
export const SIN_512 = "Falta correr la migración 512 del CDE en esta base.";
const dice = e => (falta(e) ? SIN_512 : e?.message || "No se pudo.");

const COLUMNAS = "id,observacion_id,documento_id,revision_id,ronda_id,foto_id,hoja,x,y,tipo,trazo,color,texto,estado_al_cerrar,borrada_at,viene_de,creado_por,creado_nombre,created_at";
const conNumeros = m => ({ ...m, x: Number(m.x), y: Number(m.y), hoja: Number(m.hoja) || 1 });
const quienEs = quien => ({ creado_por: quien?.id ?? null, creado_nombre: quien?.name || null });

const MIL = 1000;
async function todasLasFilas(consulta) {
  const filas = [];
  for (let desde = 0; ; desde += MIL) {
    const { data, error } = await consulta().range(desde, desde + MIL - 1);
    if (error) return { filas, error };
    filas.push(...(data || []));
    if ((data || []).length < MIL) return { filas };
  }
}

/**
 * Los documentos de un proyecto que se pueden marcar, para la pestaña
 * «Planos»: con su revisión abierta en Observaciones y cuánto falta.
 * @returns { documentos, disciplinas, resumen, miniaturas, sinTablas, error }
 */
export async function cargarPlanosDelProyecto(leadId) {
  const [d, conf] = await Promise.all([cargarDocumentos(leadId), cargarConfiguracion()]);
  if (d.error) return { documentos: [], disciplinas: [], resumen: {}, miniaturas: {}, sinTablas: d.sinTablas, error: d.error };
  const documentos = d.documentos || [];
  const [resumen, miniaturas] = await Promise.all([resumenDe(documentos.map(x => x.id)), enlacesDeVistas(documentos.map(x => x.vigente).filter(Boolean))]);
  return { documentos, disciplinas: conf.disciplinas || [], resumen: resumen.resumen, miniaturas, sinTablas: false, error: resumen.error || null };
}

async function resumenDe(ids = []) {
  if (!ids.length) return { resumen: {} };
  const rondas = [];
  for (const tanda of enTandas(ids, 100)) {
    const r = await todasLasFilas(() => supabase.from("documento_rondas").select("id,documento_id,revision_id,numero,fecha,cerrada_at").in("documento_id", tanda).is("cerrada_at", null).order("id"));
    if (r.error) return { resumen: {}, error: dice(r.error) };
    rondas.push(...r.filas);
  }
  const filas = [];
  for (const tanda of enTandas(rondas.map(x => x.id), 100)) {
    const r = await todasLasFilas(() => supabase.from("observacion_marcas").select("id,ronda_id,observacion_id,borrada_at,observacion:obra_observaciones(estado)").in("ronda_id", tanda).order("id"));
    if (r.error) return { resumen: {}, error: dice(r.error) };
    filas.push(...r.filas);
  }
  return { resumen: resumenPorDocumento(rondas, filas) };
}

/** Un documento con sus revisiones y archivos, para abrirlo desde una observación. */
export async function documentoParaVer(leadId, documentoId) {
  const d = await cargarDocumentos(leadId);
  return (d.documentos || []).find(x => x.id === documentoId) || null;
}

/**
 * Las marcas de un documento —de todas sus revisiones en Observaciones, también
 * las borradas, que cuentan para que los números no se corran— y sus revisiones.
 */
export async function cargarMarcasDelDocumento(documentoId) {
  const [m, r] = await Promise.all([
    todasLasFilas(() => supabase.from("observacion_marcas").select(`${COLUMNAS},observacion:obra_observaciones(*)`).eq("documento_id", documentoId).order("created_at").order("id")),
    supabase.from("documento_rondas").select("*").eq("documento_id", documentoId).order("numero"),
  ]);
  const error = m.error || r.error;
  if (error) return { marcas: [], rondas: [], sinTablas: falta(error), error: dice(error) };
  return { marcas: m.filas.map(conNumeros), rondas: r.data || [] };
}

/** Los dibujos sobre una foto de una observación. */
export async function cargarMarcasDeLaFoto(fotoId) {
  const { data, error } = await supabase.from("observacion_marcas").select(`${COLUMNAS},observacion:obra_observaciones(*)`).eq("foto_id", fotoId).order("created_at").order("id");
  if (error) return { marcas: [], sinTablas: falta(error), error: dice(error) };
  return { marcas: (data || []).map(conNumeros) };
}

/** La revisión abierta del documento en Observaciones; si no hay, la base abre la siguiente. */
export async function rondaAbierta(documentoId, quien = null) {
  const { data, error } = await supabase.rpc("documento_ronda_abierta", { p_documento: documentoId, p_fecha: hoyLocal(), p_autor_id: quien?.id ?? null, p_autor_nombre: quien?.name || null });
  if (error) return { error: dice(error) };
  return { ronda: Array.isArray(data) ? data[0] : data };
}

/**
 * Una revisión nueva en Observaciones (Hernán, 9/12/2026, «la A»): la abierta
 * queda como está y lo pendiente pasa a la nueva, con su fecha, sobre la
 * versión más actual del documento. Si la versión cambió, la ubicación en
 * palabras de cada observación que pasó dice la nueva.
 * @returns { ronda } o { error }
 */
export async function nuevaRonda(documento, { fecha = null, quien = null, anterior = null } = {}) {
  const { data, error } = await supabase.rpc("documento_nueva_ronda", { p_documento: documento.id, p_fecha: fecha || hoyLocal(), p_autor_id: quien?.id ?? null, p_autor_nombre: quien?.name || null });
  if (error) return { error: dice(error) };
  const ronda = Array.isArray(data) ? data[0] : data;
  if (ronda && anterior && anterior.revision_id !== ronda.revision_id) {
    const version = (documento.revisiones || []).find(r => r.id === ronda.revision_id);
    const { data: pasaron } = await supabase.from("observacion_marcas").select("observacion_id,hoja,observacion:obra_observaciones(ubicacion)").eq("ronda_id", ronda.id);
    const vistas = new Set();
    for (const p of pasaron || []) {
      if (vistas.has(p.observacion_id) || !version) continue;
      vistas.add(p.observacion_id);
      const conHoja = Number(p.hoja) > 1 || /· hoja \d+/.test(p.observacion?.ubicacion || "");
      await guardarObservacion(p.observacion_id, { ubicacion: ubicacionDe(documento.codigo, version.revision, p.hoja, conHoja ? 2 : 1) });
    }
  }
  return { ronda };
}

const filaDe = (m, base, obsId, quien) => ({
  observacion_id: obsId,
  ...(base.foto
    ? { foto_id: base.foto.id, hoja: 1 }
    : { documento_id: base.documento.id, revision_id: base.ronda.revision_id, ronda_id: base.ronda.id, hoja: base.hoja || 1 }),
  x: m.x, y: m.y, tipo: m.tipo || "pin", trazo: m.tipo && m.tipo !== "pin" ? m.trazo : null,
  color: m.tipo && m.tipo !== "pin" ? m.color || null : null, texto: m.tipo === "texto" ? String(m.texto || "").slice(0, 500) : null,
  ...quienEs(quien),
});

/**
 * Una observación nueva marcada en un documento: un pin, o uno o varios
 * dibujos. Se crea la observación de obra —con su ubicación escrita sola—, sus
 * marcas, sus responsables y su foto. Si las marcas no se pueden guardar, la
 * observación se deshace: sin su lugar en el plano quedaría suelta.
 * @param marcas  [{ tipo, x, y, trazo, color, texto }]
 * @param gente   [{ id, name }] — los del equipo que la arreglan
 * @returns { observacion, ronda, aviso } o { error }
 */
export async function marcarObservacion({ lead, documento, revision, hoja = 1, hojas = 1, marcas = [], datos = {}, gente = [], foto = null, quien = null }) {
  if (!marcas.length) return { error: "Falta marcar dónde está." };
  const r = await rondaAbierta(documento.id, quien);
  if (r.error) return { error: r.error };
  if (r.ronda.revision_id !== revision.id) return { error: "La revisión abierta de este plano está sobre otra versión. Cerrá y volvé a abrir el plano." };
  const o = await crearObservacion(lead, {
    ...datos, obra_id: datos.obra_id ?? lead.obra_id ?? null,
    ubicacion: ubicacionDe(documento.codigo, revision.revision, hoja, hojas), origen: datos.origen || "recorrida",
  }, quien);
  if (o.error) return { error: o.error };
  const obs = o.observacion;
  const { error } = await supabase.from("observacion_marcas").insert(marcas.map(m => filaDe(m, { documento, ronda: r.ronda, hoja }, obs.id, quien)));
  if (error) {
    await borrarObservacion(obs.id);
    return { error: dice(error) };
  }
  const avisos = [];
  if (gente.length) {
    const e = await asignarResponsables(obs.id, gente);
    if (e) avisos.push(`La observación quedó, pero no se pudieron anotar los responsables: ${e}`);
  }
  if (foto) {
    const f = await subirFotoObs(obs, foto, { momento: "problema", quien });
    if (f.error) avisos.push(`La observación quedó, pero la foto no subió: ${f.error}`);
  }
  return { observacion: obs, ronda: r.ronda, aviso: avisos.join(" ") };
}

/**
 * Más dibujos para una observación que ya existe: sobre el documento, en su
 * revisión abierta; o sobre una de sus fotos.
 * @param base  { documento, revision, hoja } o { foto }
 * @returns null o el error
 */
export async function agregarMarcas({ observacion, base, marcas = [], quien = null }) {
  if (!marcas.length) return null;
  let donde = base;
  if (!base.foto) {
    const r = await rondaAbierta(base.documento.id, quien);
    if (r.error) return r.error;
    if (base.revision && r.ronda.revision_id !== base.revision.id) return "La revisión abierta de este plano está sobre otra versión. Cerrá y volvé a abrir el plano.";
    donde = { ...base, ronda: r.ronda };
  }
  const { error } = await supabase.from("observacion_marcas").insert(marcas.map(m => filaDe(m, donde, observacion.id, quien)));
  return error ? dice(error) : null;
}

/** Un dibujo no se borra: queda marcado como borrado, con quién y cuándo. @returns null o el error */
export async function borrarMarca(marca, quien = null) {
  const { error } = await supabase.from("observacion_marcas").update({ borrada_at: new Date().toISOString(), borrada_por: quien?.id ?? null }).eq("id", marca.id);
  return error ? dice(error) : null;
}

/** Correr un pin: otro punto, u otra hoja. @returns null o el error */
export async function moverPin(marca, { hoja, x, y }) {
  const { error } = await supabase.from("observacion_marcas").update({ hoja, x, y }).eq("id", marca.id);
  return error ? dice(error) : null;
}

/** Las fotos de una observación: la del problema y la de cómo quedó. */
export async function fotosDeLaObservacion(observacionId) {
  const { data } = await supabase.from("observacion_fotos").select("*").eq("observacion_id", observacionId).order("created_at");
  return data || [];
}

export const enlaceDeLaFoto = foto => enlaceArchivo(foto?.storage_path, 3600);

/**
 * Dónde está marcada una observación, para la lista de Observaciones: el
 * documento de su marca más nueva —la de la revisión abierta, si tiene— y
 * cuántos dibujos hay en cada una de sus fotos.
 * @returns { documento: { id, codigo, titulo } | null, rondaId, hoja, dibujosEnFotos: { [foto_id]: n } }
 */
export async function dondeEstaLaObservacion(observacionId) {
  const { data, error } = await supabase.from("observacion_marcas")
    .select("id,documento_id,ronda_id,foto_id,hoja,borrada_at,ronda:documento_rondas(cerrada_at),documento:documentos(id,codigo,titulo)")
    .eq("observacion_id", observacionId).is("borrada_at", null).order("id", { ascending: false });
  if (error) return { documento: null, rondaId: null, hoja: 1, dibujosEnFotos: {} };
  const enDocs = (data || []).filter(m => m.documento_id && m.documento);
  const mejor = enDocs.find(m => !m.ronda?.cerrada_at) || enDocs[0] || null;
  const dibujosEnFotos = {};
  for (const m of data || []) if (m.foto_id) dibujosEnFotos[m.foto_id] = (dibujosEnFotos[m.foto_id] || 0) + 1;
  return { documento: mejor?.documento || null, rondaId: mejor?.ronda_id || null, hoja: Number(mejor?.hoja) || 1, dibujosEnFotos };
}
