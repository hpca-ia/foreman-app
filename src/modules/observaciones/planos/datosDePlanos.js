// LEER Y GUARDAR LAS MARCAS DE LAS OBSERVACIONES Y LOS CAMBIOS AL PLANO (migraciones 512 a 515).
//
// En el plano, un pin es de una observación de obra: la observación se crea,
// se resuelve y se verifica con sus mismas funciones (observaciones.js). Una
// observación general (514) es lo mismo, sin un punto: está en la lista del
// plano. Un dibujo es de un cambio que se le pide al plano
// (`documento_cambios`): pendiente, incorporado en una versión nueva, o
// descartado con su motivo. Sobre una foto, el dibujo es de su observación.
// Acá se guarda dónde está y qué se dibujó, y las revisiones de cada documento
// en Observaciones (la 1, la 2…, con su fecha).
import { supabase } from "../../../lib/supabase";
import { enlaceArchivo } from "../../../lib/archivos";
import { crearObservacion, asignarResponsables, subirFotoObs, borrarObservacion, guardarObservacion } from "../observaciones";
import { cargarDocumentos, cargarConfiguracion, enlacesDeVistas } from "../../documentos/datos";
import { enTandas } from "../../documentos/reglas";
import { ubicacionDe, ubicacionGeneral, esGeneral, resumenPorDocumento, hoyLocal, numerosDeObservaciones, observacionesDePlanos, textoDelCambioNuevo, CAMBIO_SIN_DECIR, LARGO_DEL_TEXTO, letraDe, llevaLetra } from "./marcas";

const falta = e => /relation|does not exist|schema cache|Could not find/i.test(e?.message || "");
export const SIN_TABLAS = "Faltan las migraciones 512 a 515 del CDE en esta base.";
// Sin señal, el navegador dice «Load failed» o «Failed to fetch»: acá se dice en castellano.
const sinSenal = e => /failed to fetch|load failed|networkerror|network request failed/i.test(e?.message || "");
const dice = e => (falta(e) ? SIN_TABLAS : sinSenal(e) ? "No hay conexión." : e?.message || "No se pudo.");
const OTRA_VERSION = "La revisión abierta de este plano está sobre otra versión. Cerrá y volvé a abrir el plano.";

const COLUMNAS = "id,observacion_id,cambio_id,documento_id,revision_id,ronda_id,foto_id,hoja,x,y,tipo,trazo,color,texto,letra,estado_al_cerrar,borrada_at,viene_de,creado_por,creado_nombre,created_at";
// Una observación general no tiene lugar: x e y vienen vacíos, y vacíos quedan (Number(null) sería 0, una esquina).
const conNumeros = m => ({ ...m, x: m.x == null ? null : Number(m.x), y: m.y == null ? null : Number(m.y), hoja: Number(m.hoja) || 1, letra: m.letra == null ? null : Number(m.letra) });
const quienEs = quien => ({ creado_por: quien?.id ?? null, creado_nombre: quien?.name || null });

const MIL = 1000;
/** Todas las filas de una consulta: la base no entrega más de mil por vez. */
export async function todasLasFilas(consulta) {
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
    const r = await todasLasFilas(() => supabase.from("observacion_marcas")
      .select("id,ronda_id,observacion_id,cambio_id,borrada_at,observacion:obra_observaciones(estado),cambio:documento_cambios(estado)").in("ronda_id", tanda).order("id"));
    if (r.error) return { resumen: {}, error: dice(r.error) };
    filas.push(...r.filas);
  }
  return { resumen: resumenPorDocumento(rondas, filas) };
}

/**
 * Para la lista de Observaciones del proyecto: cuáles de esas observaciones
 * están marcadas en un plano, con pin o sin pin (marcas.js →
 * observacionesDePlanos). Las que no tienen pin se ven solo en la lista de su
 * plano. Si no se puede leer, ninguna: la lista de afuera las muestra todas,
 * que es lo que no esconde nada.
 * @returns { conPin: Set, sinPin: Set }
 */
export async function observacionesMarcadasEnPlanos(ids = []) {
  const filas = [];
  for (const tanda of enTandas(ids, 100)) {
    const r = await todasLasFilas(() => supabase.from("observacion_marcas").select("id,observacion_id,ronda_id,documento_id,tipo,borrada_at")
      .in("observacion_id", tanda).not("documento_id", "is", null).is("borrada_at", null).order("id"));
    if (r.error) return observacionesDePlanos([]);
    filas.push(...r.filas);
  }
  return observacionesDePlanos(filas);
}

/** Un documento con sus revisiones y archivos, para abrirlo desde una observación. */
export async function documentoParaVer(leadId, documentoId) {
  const d = await cargarDocumentos(leadId);
  return (d.documentos || []).find(x => x.id === documentoId) || null;
}

/**
 * Las marcas de un documento —de todas sus revisiones en Observaciones, también
 * las borradas, que cuentan para que los números no se corran—, sus revisiones
 * y sus cambios. Cada marca de un cambio lleva su cambio.
 */
export async function cargarMarcasDelDocumento(documentoId) {
  const [m, r, c] = await Promise.all([
    todasLasFilas(() => supabase.from("observacion_marcas").select(`${COLUMNAS},observacion:obra_observaciones(*)`).eq("documento_id", documentoId).order("created_at").order("id")),
    supabase.from("documento_rondas").select("*").eq("documento_id", documentoId).order("numero"),
    supabase.from("documento_cambios").select("*").eq("documento_id", documentoId).order("numero"),
  ]);
  const error = m.error || r.error || c.error;
  if (error) return { marcas: [], rondas: [], cambios: [], sinTablas: falta(error), error: dice(error) };
  const cambios = c.data || [];
  const porId = new Map(cambios.map(x => [x.id, x]));
  const conSuCambio = x => (x.cambio_id != null ? { ...x, cambio: porId.get(x.cambio_id) || null } : x);
  return { marcas: m.filas.map(x => conNumeros(conSuCambio(x))), rondas: r.data || [], cambios };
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
 * versión más actual del documento. Si es una versión nueva, `incorporados`
 * son los cambios que ya trae: esos no pasan. Y la ubicación en palabras de
 * cada observación que pasó dice la versión nueva.
 * @param incorporados  ids de los cambios pendientes que incorporó la versión nueva
 * @returns { ronda } o { error }
 */
export async function nuevaRonda(documento, { fecha = null, quien = null, anterior = null, incorporados = [] } = {}) {
  const { data, error } = await supabase.rpc("documento_nueva_ronda", {
    p_documento: documento.id, p_fecha: fecha || hoyLocal(), p_autor_id: quien?.id ?? null, p_autor_nombre: quien?.name || null,
    ...(incorporados?.length ? { p_incorporados: incorporados } : {}),
  });
  if (error) return { error: dice(error) };
  const ronda = Array.isArray(data) ? data[0] : data;
  if (ronda && anterior && anterior.revision_id !== ronda.revision_id) {
    const version = (documento.revisiones || []).find(r => r.id === ronda.revision_id);
    const { data: pasaron } = await supabase.from("observacion_marcas").select("observacion_id,hoja,tipo,observacion:obra_observaciones(ubicacion)")
      .eq("ronda_id", ronda.id).not("observacion_id", "is", null);
    const vistas = new Set();
    for (const p of pasaron || []) {
      if (p.observacion_id == null || vistas.has(p.observacion_id) || !version) continue;
      vistas.add(p.observacion_id);
      const conHoja = Number(p.hoja) > 1 || /· hoja \d+/.test(p.observacion?.ubicacion || "");
      await guardarObservacion(p.observacion_id, {
        ubicacion: esGeneral(p) ? ubicacionGeneral(documento.codigo, version.revision) : ubicacionDe(documento.codigo, version.revision, p.hoja, conHoja ? 2 : 1),
      });
    }
  }
  return { ronda };
}

/** Lo que se guarda de lo escrito en una marca: solo el texto y el cuadro de texto dicen algo. */
const textoDe = m => (LARGO_DEL_TEXTO[m.tipo] ? String(m.texto || "").slice(0, LARGO_DEL_TEXTO[m.tipo]) : null);
/** ¿Es un dibujo? El pin y la observación general no llevan trazo ni color. */
const esDibujo = m => !!m.tipo && m.tipo !== "pin" && !esGeneral(m);
/** El tamaño de la letra de lo escrito, como se guarda (515): vacío es la mediana, la de siempre. */
const letraParaGuardar = m => (llevaLetra(m) && letraDe(m) !== 1 ? letraDe(m) : null);

/** La fila de una marca: de una observación (`dueno.observacion`) o de un cambio (`dueno.cambio`). La general no tiene lugar. */
const filaDe = (m, base, dueno, quien) => ({
  ...(dueno.cambio ? { cambio_id: dueno.cambio.id } : { observacion_id: dueno.observacion.id }),
  ...(base.foto
    ? { foto_id: base.foto.id, hoja: 1 }
    : { documento_id: base.documento.id, revision_id: base.ronda.revision_id, ronda_id: base.ronda.id, hoja: base.hoja || 1 }),
  x: esGeneral(m) ? null : m.x, y: esGeneral(m) ? null : m.y, tipo: m.tipo || "pin", trazo: esDibujo(m) ? m.trazo : null,
  color: esDibujo(m) ? m.color || null : null, texto: textoDe(m),
  // Solo si se eligió otra letra que la mediana: lo demás se guarda como siempre.
  ...(letraParaGuardar(m) ? { letra: letraParaGuardar(m) } : {}),
  ...quienEs(quien),
});

/**
 * Una observación nueva en un documento: con su pin, o general, sin un punto
 * (Hernán, 10/12/2026: «pueden ser referentes a algo general como limpieza»).
 * Se crea la observación de obra —con su ubicación escrita sola—, su marca,
 * sus responsables y su foto. Si la marca no se puede guardar, la observación
 * se deshace: sin su lugar en el plano quedaría suelta.
 * @param marcas  [{ tipo: "pin", x, y }] o [{ tipo: "general" }]
 * @param gente   [{ id, name }] — los del equipo que la arreglan
 * @returns { observacion, ronda, aviso } o { error }
 */
export async function marcarObservacion({ lead, documento, revision, hoja = 1, hojas = 1, marcas = [], datos = {}, gente = [], foto = null, quien = null }) {
  if (!marcas.length) return { error: "Falta marcar dónde está." };
  const r = await rondaAbierta(documento.id, quien);
  if (r.error) return { error: r.error };
  if (r.ronda.revision_id !== revision.id) return { error: OTRA_VERSION };
  const o = await crearObservacion(lead, {
    ...datos, obra_id: datos.obra_id ?? lead.obra_id ?? null,
    ubicacion: marcas.every(esGeneral) ? ubicacionGeneral(documento.codigo, revision.revision) : ubicacionDe(documento.codigo, revision.revision, hoja, hojas),
    origen: datos.origen || "recorrida",
  }, quien);
  if (o.error) return { error: o.error };
  const obs = o.observacion;
  const { error } = await supabase.from("observacion_marcas").insert(marcas.map(m => filaDe(m, { documento, ronda: r.ronda, hoja }, { observacion: obs }, quien)));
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
 * Más dibujos: para un cambio que ya existe, sobre el documento, en su revisión
 * abierta; o para una observación, sobre una de sus fotos.
 * @param base  { documento, revision, hoja } (con `cambio`) o { foto } (con `observacion`)
 * @returns null o el error
 */
export async function agregarMarcas({ observacion = null, cambio = null, base, marcas = [], quien = null }) {
  if (!marcas.length) return null;
  let donde = base;
  if (!base.foto) {
    const r = await rondaAbierta(base.documento.id, quien);
    if (r.error) return r.error;
    if (base.revision && r.ronda.revision_id !== base.revision.id) return OTRA_VERSION;
    donde = { ...base, ronda: r.ronda };
  }
  const { error } = await supabase.from("observacion_marcas").insert(marcas.map(m => filaDe(m, donde, cambio ? { cambio } : { observacion }, quien)));
  return error ? dice(error) : null;
}

/**
 * Lo que cambió al dibujar sobre algo que ya estaba (edicion.js →
 * cambiosDelDibujo): las formas nuevas se agregan; las guardadas que se
 * movieron o cambiaron, se corrigen; las que se borraron quedan marcadas como
 * borradas. Primero lo nuevo: así un cambio al plano nunca queda sin dibujo.
 * Si falla, dice si algo ya había quedado guardado: si no quedó nada, el
 * dibujo sigue en la pantalla tal cual y se puede volver a intentar.
 * @param base  { documento, revision, hoja } (con `cambio`) o { foto } (con `observacion`)
 * @returns null, o { error, quedoAlgo }
 */
export async function guardarDibujo({ observacion = null, cambio = null, base, nuevas = [], cambiadas = [], borradas = [], quien = null }) {
  let hechos = 0;
  const fallo = error => ({ error, quedoAlgo: hechos > 0 });
  const e = await agregarMarcas({ observacion, cambio, base, marcas: nuevas, quien });
  if (e) return fallo(e);
  hechos += nuevas.length;
  for (const f of cambiadas) {
    const { error } = await supabase.from("observacion_marcas")
      .update({ trazo: f.trazo, x: f.x, y: f.y, color: f.color || null, texto: textoDe(f), ...(llevaLetra(f) && f.letra != null ? { letra: letraParaGuardar(f) } : {}) }).eq("id", f.id);
    if (error) return fallo(dice(error));
    hechos += 1;
  }
  for (const f of borradas) {
    const error = await borrarMarca(f, quien);
    if (error) return fallo(error);
    hechos += 1;
  }
  return null;
}

// ── Los cambios al plano ─────────────────────────────────────────────────────

const cierre = quien => ({ cerrado_por: quien?.id ?? null, cerrado_nombre: quien?.name || null, cerrado_at: new Date().toISOString() });

/**
 * Un cambio nuevo pedido al plano: sus dibujos, en la revisión abierta, y qué
 * hay que cambiar. La base le pone el número (M1, M2…). No hace falta
 * escribir nada para que quede guardado (Hernán, 10/12/2026: «no se queda
 * grabado el mark up»): si no se dice qué hay que cambiar, dice lo escrito en
 * el dibujo; y si ahí tampoco hay nada, que está marcado en el plano
 * (marcas.js → textoDelCambioNuevo). Se corrige después, en su tarjeta.
 * Si los dibujos no se pueden guardar, el cambio no se borra: queda
 * descartado, con ese motivo.
 * @param marcas       [{ tipo, x, y, trazo, color, texto }]
 * @param responsable  { id, name } de quien lo cambia, o null
 * @returns { cambio, ronda } o { error }
 */
export async function pedirCambio({ documento, revision, hoja = 1, marcas = [], texto = "", responsable = null, quien = null }) {
  if (!marcas.length) return { error: "Falta dibujar dónde." };
  const dicho = textoDelCambioNuevo(marcas, texto);
  const r = await rondaAbierta(documento.id, quien);
  if (r.error) return { error: r.error };
  if (r.ronda.revision_id !== revision.id) return { error: OTRA_VERSION };
  const { data: cambio, error } = await supabase.from("documento_cambios").insert({
    documento_id: documento.id, texto: dicho, responsable_id: responsable?.id ?? null, responsable_nombre: responsable?.name || null, ...quienEs(quien),
  }).select("*").single();
  if (error) return { error: dice(error) };
  const { error: sinDibujo } = await supabase.from("observacion_marcas").insert(marcas.map(m => filaDe(m, { documento, ronda: r.ronda, hoja }, { cambio }, quien)));
  if (sinDibujo) {
    await supabase.from("documento_cambios").update({ estado: "descartado", motivo: "No se pudo guardar el dibujo.", ...cierre(quien) }).eq("id", cambio.id);
    return { error: dice(sinDibujo) };
  }
  return { cambio, ronda: r.ronda };
}

/**
 * Corregir qué dice un cambio y quién lo cambia. A uno que todavía no dice qué hay que cambiar se le
 * puede anotar solo quién lo cambia: sigue diciendo que está marcado en el plano.
 * @returns null o el error
 */
export async function corregirCambio(cambio, { texto, responsable = null }) {
  const escrito = String(texto || "").trim().slice(0, 2000);
  const dicho = escrito || (String(cambio?.texto || "").trim() === CAMBIO_SIN_DECIR ? CAMBIO_SIN_DECIR : "");
  if (!dicho) return "Falta decir qué hay que cambiar.";
  const { error } = await supabase.from("documento_cambios")
    .update({ texto: dicho, responsable_id: responsable?.id ?? null, responsable_nombre: responsable?.name || null }).eq("id", cambio.id);
  return error ? dice(error) : null;
}

/** Descartar un cambio: no se borra, queda con su motivo. @returns null o el error */
export async function descartarCambio(cambio, motivo, quien = null) {
  const porQue = String(motivo || "").trim().slice(0, 1000);
  if (!porQue) return "Falta decir por qué se descarta.";
  const { error } = await supabase.from("documento_cambios").update({ estado: "descartado", motivo: porQue, ...cierre(quien) }).eq("id", cambio.id);
  return error ? dice(error) : null;
}

/** Un cambio descartado vuelve a estar pendiente. @returns null o el error */
export async function volverAPendiente(cambio) {
  const { error } = await supabase.from("documento_cambios")
    .update({ estado: "pendiente", motivo: null, incorporado_en: null, cerrado_por: null, cerrado_nombre: null, cerrado_at: null }).eq("id", cambio.id);
  return error ? dice(error) : null;
}

/** Un dibujo no se borra: queda marcado como borrado, con quién y cuándo. @returns null o el error */
export async function borrarMarca(marca, quien = null) {
  const { error } = await supabase.from("observacion_marcas").update({ borrada_at: new Date().toISOString(), borrada_por: quien?.id ?? null }).eq("id", marca.id);
  return error ? dice(error) : null;
}

/**
 * Correr un pin —a otro punto o a otra hoja—, o ponerle un pin a una
 * observación general. La ubicación en palabras de la observación se corrige
 * sola, si sigue siendo la que se escribió sola (lo escrito a mano no se pisa).
 * @param plano  { codigo, revision, hojas } del documento, para la ubicación en palabras
 * @returns null o el error
 */
export async function moverPin(marca, { hoja, x, y }, plano = null) {
  const { error } = await supabase.from("observacion_marcas").update({ tipo: "pin", hoja, x, y }).eq("id", marca.id);
  if (error) return dice(error);
  if (plano && marca.observacion) {
    const antes = esGeneral(marca) ? ubicacionGeneral(plano.codigo, plano.revision) : ubicacionDe(plano.codigo, plano.revision, marca.hoja, plano.hojas);
    const despues = ubicacionDe(plano.codigo, plano.revision, hoja, plano.hojas);
    if (antes !== despues && (marca.observacion.ubicacion || "") === antes) await guardarObservacion(marca.observacion_id, { ubicacion: despues });
  }
  return null;
}

/** Las fotos de una observación: la del problema y la de cómo quedó. */
export async function fotosDeLaObservacion(observacionId) {
  const { data } = await supabase.from("observacion_fotos").select("*").eq("observacion_id", observacionId).order("created_at");
  return data || [];
}

export const enlaceDeLaFoto = foto => enlaceArchivo(foto?.storage_path, 3600);

/**
 * Dónde está marcada una observación, para la lista de Observaciones: el
 * documento de su pin más nuevo —el de la revisión abierta, si tiene—, su
 * número en ese documento (el mismo que en el plano) y cuántos dibujos hay en
 * cada una de sus fotos.
 * @returns { documento: { id, codigo, titulo } | null, numero, rondaId, hoja, dibujosEnFotos: { [foto_id]: n } }
 */
export async function dondeEstaLaObservacion(observacionId) {
  const { data, error } = await supabase.from("observacion_marcas")
    .select("id,documento_id,ronda_id,foto_id,hoja,borrada_at,ronda:documento_rondas(cerrada_at),documento:documentos(id,codigo,titulo)")
    .eq("observacion_id", observacionId).is("borrada_at", null).order("id", { ascending: false });
  if (error) return { documento: null, numero: null, rondaId: null, hoja: 1, dibujosEnFotos: {} };
  const enDocs = (data || []).filter(m => m.documento_id && m.documento);
  const mejor = enDocs.find(m => !m.ronda?.cerrada_at) || enDocs[0] || null;
  const dibujosEnFotos = {};
  for (const m of data || []) if (m.foto_id) dibujosEnFotos[m.foto_id] = (dibujosEnFotos[m.foto_id] || 0) + 1;
  let numero = null;
  if (mejor?.documento) {
    // El número sale del orden de los pines del documento, también los borrados: el mismo que en el plano.
    const { data: pines } = await supabase.from("observacion_marcas").select("id,observacion_id,created_at")
      .eq("documento_id", mejor.documento.id).not("observacion_id", "is", null);
    numero = numerosDeObservaciones(pines || [])[observacionId] || null;
  }
  return { documento: mejor?.documento || null, numero, rondaId: mejor?.ronda_id || null, hoja: Number(mejor?.hoja) || 1, dibujosEnFotos };
}
