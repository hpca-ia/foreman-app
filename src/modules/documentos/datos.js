// LEER Y GUARDAR LOS DOCUMENTOS.
//
// Las cuentas —qué revisión sigue, a qué estado se pasa, qué código toca—
// están en reglas.js. Acá solo se habla con la base y con el depósito.
//
// EL ARCHIVO DE UNA REVISIÓN ES UN ARCHIVO DEL PROYECTO: una fila de
// `proyecto_archivos`, en el mismo depósito de siempre. Por eso se abre con el
// mismo visor, se ve en «Archivos» de la ficha del proyecto (en la carpeta
// Documentos) y se le puede pedir al cliente que lo apruebe con lo que ya hay.
import { supabase } from "../../lib/supabase";
import { enlacesArchivos, subirArchivo } from "../../lib/archivos";
import { subirPesado } from "./subida";
import { crearObservacion, asignarResponsables, subirFotoObs, borrarObservacion, guardarObservacion } from "../observaciones/observaciones";
import { ubicacionDe, pendientesPorDocumento } from "./pines";
import { seLeeEntero } from "./subidaReglas";
import { agregarTarea, mostrarAlCliente, pedirAprobacion, enlaceDelClienteDe } from "../leads/proyecto";
import { claseDeArchivo, rutaDeRevision, puedePasar, estadoDice, tituloDelPedido, codigoLimpio, revisionLimpia, siglaLimpia, esquemaDe, cargosLimpios, cargosAlGuardar, quienLoVeDice, esDeDocumentos, sinLosRestringidos, cambioDeElegidos, losQueSiguenALaDisciplina, enTandas } from "./reglas";

const BUCKET = "task-files";
const CARPETA = "Documentos";
const falta = e => /relation|does not exist|schema cache|Could not find/i.test(e?.message || "");
export const SIN_CDE = "Faltan las tablas del CDE en esta base. Hay que correr las migraciones 500 y 501.";

/** La organización —con su tope y cómo numera— y la lista de disciplinas. */
export async function cargarConfiguracion() {
  const [o, d] = await Promise.all([
    supabase.from("organizaciones").select("*").order("id").limit(1),
    supabase.from("documento_disciplinas").select("id,codigo,nombre,orden,activa,cargos").order("orden"),
  ]);
  if (o.error || d.error) return { organizacion: null, disciplinas: [], sinTablas: falta(o.error || d.error), error: (o.error || d.error).message };
  return { organizacion: o.data?.[0] || null, disciplinas: d.data || [], sinTablas: false };
}

/** Cómo numera la oficina y cuánto puede pesar un archivo. @returns null o el error */
export async function guardarOrganizacion(id, { revisiones, tope_archivo_mb, cupo_bytes, meses_para_archivar }) {
  const cambio = {};
  // El cupo: null es «sin tope». undefined es «no se tocó».
  if (cupo_bytes !== undefined) cambio.cupo_bytes = cupo_bytes;
  if (meses_para_archivar != null) {
    const meses = Math.round(Number(meses_para_archivar));
    if (!(meses >= 1 && meses <= 120)) return "Los meses tienen que ser un número entre 1 y 120.";
    cambio.meses_para_archivar = meses;
  }
  if (revisiones) cambio.revisiones = esquemaDe({ revisiones });
  if (tope_archivo_mb != null) {
    const tope = Math.round(Number(tope_archivo_mb));
    if (!(tope > 0)) return "El tope tiene que ser un número de MB mayor que cero.";
    cambio.tope_archivo_mb = tope;
  }
  const { error } = await supabase.from("organizaciones").update(cambio).eq("id", id);
  return error ? error.message : null;
}

/** Una disciplina nueva, al final de la lista. @returns null o el error */
export async function agregarDisciplina({ codigo, nombre, orden }) {
  const c = siglaLimpia(codigo).slice(0, 6);
  if (c.length < 2) return "El código de la disciplina tiene que tener entre dos y seis letras.";
  if (!String(nombre || "").trim()) return "Falta el nombre de la disciplina.";
  const { error } = await supabase.from("documento_disciplinas").insert({ codigo: c, nombre: String(nombre).trim(), orden: orden || 0 });
  if (error) return /duplicate|unique/i.test(error.message) ? `Ya hay una disciplina ${c}.` : error.message;
  return null;
}

/**
 * Cambia quién ve una disciplina —la «carpeta»— y, con ella, los documentos
 * que tiene adentro y que hasta ahora la seguían. Los que alguien marcó
 * distinto a mano no se tocan. Lo hace el Director, que los ve todos.
 * @returns null o el error
 */
async function restringirDisciplina(id, cargos) {
  const nuevos = cargosLimpios(cargos);
  const [d, docs] = await Promise.all([
    supabase.from("documento_disciplinas").select("cargos").eq("id", id).single(),
    supabase.from("documentos").select("id,disciplina_id,cargos").eq("disciplina_id", id),
  ]);
  if (d.error) return d.error.message;
  const siguen = losQueSiguenALaDisciplina(docs.data || [], id, d.data?.cargos || []);
  const { error } = await supabase.from("documento_disciplinas").update({ cargos: nuevos }).eq("id", id);
  if (error) return error.message;
  if (siguen.length) {
    const r = await supabase.from("documentos").update({ cargos: nuevos, updated_at: new Date().toISOString() }).in("id", siguen);
    if (r.error) return `La disciplina cambió, pero sus documentos no: ${r.error.message}`;
  }
  return null;
}

/**
 * Cambiarle el nombre a una disciplina, o apagarla. Apagada deja de ofrecerse
 * para los documentos nuevos; los que ya la tienen la conservan. El código no
 * se cambia: está adentro del código de cada documento.
 * @returns null o el error
 */
export async function corregirDisciplina(id, { nombre, activa, cargos }) {
  const cambio = {};
  // Quién ve esta disciplina: vale para los documentos que vengan y para los
  // que ya tiene adentro (abajo), salvo los marcados distinto a mano.
  if (cargos != null) return restringirDisciplina(id, cargos);
  if (nombre != null) { if (!String(nombre).trim()) return "Falta el nombre de la disciplina."; cambio.nombre = String(nombre).trim(); }
  if (activa != null) cambio.activa = !!activa;
  const { error } = await supabase.from("documento_disciplinas").update(cambio).eq("id", id);
  return error ? error.message : null;
}

/**
 * De los archivos de un proyecto, los que esta persona puede ver: saca los de
 * documentos restringidos a otros cargos. La base ya no le entrega esas
 * revisiones (migración 502); acá se usa eso para no mostrar tampoco su archivo.
 * Si las tablas del CDE no están, no saca nada.
 */
export async function archivosQueVe(archivos = []) {
  const deDocumentos = archivos.filter(esDeDocumentos).map(a => a.id);
  if (!deDocumentos.length) return archivos;
  const { data, error } = await supabase.from("documento_revisiones").select("archivo_id,vista_archivo_id")
    .or(`archivo_id.in.(${deDocumentos.join(",")}),vista_archivo_id.in.(${deDocumentos.join(",")})`);
  if (error) return archivos;
  return sinLosRestringidos(archivos, (data || []).flatMap(r => [r.archivo_id, r.vista_archivo_id]).filter(Boolean));
}

/**
 * Los documentos de un proyecto, cada uno con sus revisiones y su vigente.
 * @returns { documentos, sigla, sinTablas, error }
 */
// Lo que se pide de cada documento y de cada revisión —con sus dos archivos—.
// Lo usan la lista de un proyecto y la de todos los proyectos, para que las
// dos vean exactamente lo mismo.
const COLUMNAS_DEL_DOCUMENTO = "id,lead_id,codigo,titulo,disciplina_id,revision_vigente_id,cargos,creado_nombre,created_at,updated_at";
const REVISION_CON_ARCHIVOS = "*, archivo:proyecto_archivos!documento_revisiones_archivo_id_fkey(id,nombre,storage_path,tipo,tamano,visible_cliente), vista:proyecto_archivos!documento_revisiones_vista_archivo_id_fkey(id,nombre,storage_path,tipo,tamano)";

/** Cada documento con sus revisiones —la más nueva primero— y su vigente. */
function conSusRevisiones(docs = [], revs = []) {
  const porDoc = {};
  (revs || []).forEach(x => { (porDoc[x.documento_id] = porDoc[x.documento_id] || []).push(x); });
  return (docs || []).map(d => {
    const revisiones = (porDoc[d.id] || []).slice().sort((x, y) => String(y.created_at || "").localeCompare(String(x.created_at || "")) || Number(y.id || 0) - Number(x.id || 0));
    return { ...d, revisiones, vigente: revisiones.find(x => x.id === d.revision_vigente_id) || revisiones.find(x => !x.reemplazada_at) || null };
  });
}

export async function cargarDocumentos(leadId) {
  const { data: docs, error } = await supabase.from("documentos").select(COLUMNAS_DEL_DOCUMENTO).eq("lead_id", leadId);
  if (error) return { documentos: [], sigla: "", sinTablas: falta(error), error: error.message };
  const ids = (docs || []).map(d => d.id);
  const [r, s] = await Promise.all([
    ids.length
      ? supabase.from("documento_revisiones").select(REVISION_CON_ARCHIVOS).in("documento_id", ids).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    supabase.from("documento_proyectos").select("sigla").eq("lead_id", leadId).maybeSingle(),
  ]);
  if (r.error) return { documentos: [], sigla: "", sinTablas: falta(r.error), error: r.error.message };
  return { documentos: conSusRevisiones(docs, r.data), sigla: s.data?.sigla || "", sinTablas: false };
}

const MIL = 1000;
/** Todas las filas de una consulta: la base no entrega más de mil por vez. */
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
 * Los documentos de varios proyectos a la vez, para la vista «Todos los
 * proyectos» (Hernán, 9/12/2026: «ver los archivos de todos los proyectos, no
 * escogerlos individualmente»). Cada uno igual que en cargarDocumentos: con sus
 * revisiones y su vigente, y con la misma regla de quién ve qué. Se piden de a
 * tandas, para no mandarle a la base miles de números de una vez.
 * @returns { documentos } o { documentos: [], error }
 */
export async function cargarTodosLosDocumentos(leadIds = []) {
  const ids = [...new Set((leadIds || []).map(Number).filter(Boolean))];
  const docs = [];
  for (const tanda of enTandas(ids, 150)) {
    const r = await todasLasFilas(() => supabase.from("documentos").select(COLUMNAS_DEL_DOCUMENTO).in("lead_id", tanda).order("id"));
    if (r.error) return { documentos: [], sinTablas: falta(r.error), error: r.error.message };
    docs.push(...r.filas);
  }
  const revs = [];
  for (const tanda of enTandas(docs.map(d => d.id), 100)) {
    const r = await todasLasFilas(() => supabase.from("documento_revisiones").select(REVISION_CON_ARCHIVOS).in("documento_id", tanda).order("id"));
    if (r.error) return { documentos: [], sinTablas: falta(r.error), error: r.error.message };
    revs.push(...r.filas);
  }
  return { documentos: conSusRevisiones(docs, revs) };
}

/** Las miniaturas: { [revision_id]: enlace } de las que tienen vista previa o son una imagen. */
export async function enlacesDeVistas(revisiones = []) {
  const con = revisiones.map(r => ({ id: r.id, ruta: r.vista_previa || (r.archivo?.tipo === "imagen" ? r.archivo.storage_path : null) })).filter(x => x.ruta);
  if (!con.length) return {};
  const urls = await enlacesArchivos(con.map(x => x.ruta));
  return Object.fromEntries(con.map((x, i) => [x.id, urls[i]]).filter(([, u]) => u));
}

/** La sigla del proyecto, que queda guardada para los códigos que vengan. */
export async function guardarSigla(leadId, sigla) {
  const s = siglaLimpia(sigla);
  if (s.length < 2) return "La sigla del proyecto tiene que tener al menos dos letras.";
  const { error } = await supabase.from("documento_proyectos").upsert({ lead_id: leadId, sigla: s }, { onConflict: "lead_id" });
  return error ? error.message : null;
}

/** El SHA-256 del archivo, en hexadecimal. null si el navegador no puede calcularlo. */
export async function huellaDe(archivo) {
  // La de un archivo traído de la nube la calculó el servidor al bajarlo.
  if (archivo?.traido) return archivo.traido.huella || null;
  // Lo muy pesado no se lee entero en el navegador (subidaReglas.js): sube sin huella.
  if (!seLeeEntero(archivo)) return null;
  try {
    const bytes = await archivo.arrayBuffer();
    const h = await crypto.subtle.digest("SHA-256", bytes);
    return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, "0")).join("");
  } catch { return null; }
}

/**
 * Trae un archivo desde su enlace de Dropbox, Drive u OneDrive (api/_traer.js).
 * Lo que devuelve se usa igual que un archivo elegido de la computadora: tiene
 * nombre y peso, y en `traido` dónde lo dejó el servidor.
 * @returns { archivo: { name, size, traido: { ruta, huella, servicio } } } o { error }
 */
export async function traerDeLaNube(leadId, enlace) {
  try {
    const r = await fetch("/api/documentos?hace=traer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ leadId, enlace }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.ruta) return { error: d.error || "No se pudo traer el archivo. Probá de nuevo." };
    return { archivo: { name: d.nombre, size: d.tamano, traido: { ruta: d.ruta, huella: d.huella, servicio: d.servicio } } };
  } catch {
    return { error: "No se pudo traer el archivo: no hay conexión." };
  }
}

/** Saca del depósito un archivo traído que al final no se usó. */
export async function soltarLoTraido(archivo) {
  if (archivo?.traido?.ruta) await supabase.storage.from(BUCKET).remove([archivo.traido.ruta]);
}

/**
 * Sube un archivo al depósito y lo anota en los archivos del proyecto.
 * Si no se puede anotar, el archivo se saca: suelto en el depósito no lo vería nadie.
 * @returns { fila } o { error }
 */
async function subirAlProyecto({ lead, documento, revision, archivo, quien, sufijo = "", ahora, alAvanzar }) {
  // Lo traído de la nube ya está en el depósito: lo dejó ahí el servidor.
  let ruta = archivo.traido?.ruta || rutaDeRevision({ leadId: lead.id, documentoId: documento.id, revision, nombre: archivo.name, ahora, sufijo });
  if (!archivo.traido) {
    // Lo pesado va en pedazos y se reanuda si se corta (subida.js).
    const r = await subirPesado(ruta, archivo, alAvanzar);
    if (r.error) return { error: r.error };
    // Si se retomó una subida que había quedado a medias, el archivo quedó
    // donde iba esa: es la ruta que se anota (subida.js).
    ruta = r.ruta || ruta;
  }
  const { data, error } = await supabase.from("proyecto_archivos").insert({
    lead_id: lead.id, storage_path: ruta, nombre: archivo.name, carpeta: CARPETA,
    descripcion: `${documento.codigo} rev. ${revision}${sufijo === "vista" ? " (PDF para verlo)" : ""}`,
    tipo: claseDeArchivo(archivo.name), tamano: archivo.size,
    subido_por: quien?.id ?? null, subido_nombre: quien?.name || null,
  }).select("id,storage_path").single();
  if (error) {
    if (!archivo.traido?.conservar) await supabase.storage.from(BUCKET).remove([ruta]);
    return { error: `«${archivo.name}» no se pudo guardar: ${error.message}` };
  }
  return { fila: data };
}

/** Deshace una subida que no llegó a ser revisión: la fila y el archivo. */
async function deshacerSubida(fila, conservar = false) {
  if (!fila) return;
  await supabase.from("proyecto_archivos").delete().eq("id", fila.id);
  // Lo que subió un externo no se saca del depósito aunque no llegue a ser
  // revisión: sigue esperando en Recibidos.
  if (!conservar) await supabase.storage.from(BUCKET).remove([fila.storage_path]);
}

/**
 * Sube una revisión: el archivo, su PDF de acompañamiento si lo trae, su
 * miniatura, y la revisión en sí. La anterior queda reemplazada y a la vista.
 *
 * Lo último —la revisión— entra de una sola vez en la base (migración 501):
 * si falla, lo subido se deshace y el documento queda como estaba.
 *
 * @param miniatura  un Blob JPEG con la primera hoja, o null
 * @returns { revision } o { error }
 */
export async function subirRevision({ lead, documento, revision, emision, archivo, pdfParaVer = null, miniatura = null, nota = "", quien = null, alAvanzar }) {
  const rev = revisionLimpia(revision);
  if (!rev) return { error: "Falta la revisión." };
  const ahora = Date.now();
  const principal = await subirAlProyecto({ lead, documento, revision: rev, archivo, quien, ahora, alAvanzar });
  if (principal.error) return { error: principal.error };
  let vista = { fila: null };
  if (pdfParaVer) {
    vista = await subirAlProyecto({ lead, documento, revision: rev, archivo: pdfParaVer, quien, sufijo: "vista", ahora });
    if (vista.error) { await deshacerSubida(principal.fila, !!archivo.traido?.conservar); return { error: vista.error }; }
  }
  // La miniatura es una ayuda: si no sube, la revisión entra igual, sin ella.
  let rutaMini = null;
  if (miniatura) {
    const ruta = rutaDeRevision({ leadId: lead.id, documentoId: documento.id, revision: rev, nombre: "miniatura.jpg", ahora, sufijo: "mini" });
    const m = await subirArchivo(ruta, miniatura, { contentType: "image/jpeg" });
    if (!m.error) rutaMini = ruta;
  }
  const { data, error } = await supabase.rpc("documento_nueva_revision", {
    p_documento_id: documento.id, p_revision: rev, p_emision: emision || "revision",
    p_archivo_id: principal.fila.id, p_vista_archivo_id: vista.fila?.id ?? null, p_vista_previa: rutaMini,
    p_huella: await huellaDe(archivo), p_nota: nota || null,
    p_autor_id: quien?.id ?? null, p_autor_nombre: quien?.name || null,
  });
  if (error) {
    await deshacerSubida(vista.fila);
    await deshacerSubida(principal.fila, !!archivo.traido?.conservar);
    if (rutaMini) await supabase.storage.from(BUCKET).remove([rutaMini]);
    return { error: /documento_revisiones_documento_id_revision_key|duplicate/i.test(error.message) ? `Este documento ya tiene una revisión ${rev}.` : error.message };
  }
  return { revision: data };
}

/**
 * Un documento nuevo, con su primera revisión. Si la revisión no entra, el
 * documento no queda: uno sin ningún archivo no le sirve a nadie.
 * @returns { documento, revision } o { error }
 */
export async function crearDocumento({ lead, codigo, titulo, disciplinaId = null, revision, emision, archivo, pdfParaVer = null, miniatura = null, nota = "", quien = null, alAvanzar }) {
  const { data: documento, error } = await supabase.from("documentos").insert({
    lead_id: lead.id, codigo: codigoLimpio(codigo), titulo: String(titulo || "").trim(), disciplina_id: disciplinaId || null,
    creado_por: quien?.id ?? null, creado_nombre: quien?.name || null,
  }).select().single();
  if (error) {
    if (falta(error)) return { error: SIN_CDE };
    if (/row-level security/i.test(error.message)) return { error: "Esa disciplina está restringida a otros cargos: no podés subir ahí." };
    return { error: /documentos_codigo_del_proyecto|duplicate/i.test(error.message) ? `Ya hay un documento con el código ${codigoLimpio(codigo)} en este proyecto. Puede ser uno que no ves.` : error.message };
  }
  const r = await subirRevision({ lead, documento, revision, emision, archivo, pdfParaVer, miniatura, nota, quien, alAvanzar });
  if (r.error) {
    await supabase.from("documentos").delete().eq("id", documento.id);
    return { error: r.error };
  }
  return { documento, revision: r.revision };
}

/**
 * Le avisa por correo al equipo del proyecto qué se subió (api/_aviso-documento.js).
 * Un correo por tanda, con todo adentro. Es una ayuda: si no sale, lo subido
 * queda igual, y por eso acá no se devuelve ningún error.
 *
 * @param subidos  [{ codigo, titulo, revision, nota, nueva }] — `nueva`: es una revisión de un documento que ya estaba
 */
export async function avisarAlEquipo(leadId, subidos = []) {
  if (!leadId || !subidos.length) return;
  try {
    await fetch("/api/aviso?de=documento", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ leadId, subidos }) });
  } catch { /* sin conexión: lo subido ya quedó */ }
}

async function anotar(documentoId, fila, quien) {
  return supabase.from("documento_movimientos").insert({ documento_id: documentoId, autor_id: quien?.id ?? null, autor_nombre: quien?.name || null, ...fila });
}

/**
 * Pasar una revisión de un estado a otro. Solo los pasos que permiten las
 * reglas, y solo si la revisión sigue donde la pantalla cree que está: si otra
 * persona la movió mientras tanto, no se pisa.
 * @returns null o el error
 */
export async function cambiarEstado(revision, a, quien) {
  if (!puedePasar(revision.estado, a)) return `Una revisión ${estadoDice(revision.estado).toLowerCase()} no puede pasar a ${estadoDice(a)}.`;
  const { data, error } = await supabase.from("documento_revisiones")
    // Al aprobar queda la firma de quien aprueba (migración 507). Si la revisión
    // ya la aprobó el cliente, esta se suma: son dos firmas distintas.
    .update({ estado: a, estado_at: new Date().toISOString(), ...(a === "aprobado" ? { aprobada_por: quien?.id ?? null, aprobada_nombre: quien?.name || null, aprobada_at: new Date().toISOString() } : {}) })
    .eq("id", revision.id).eq("estado", revision.estado).select("id");
  if (error) return /permiso de aprobar/i.test(error.message) ? "No tenés el permiso de aprobar revisiones. La aprueba el Director." : error.message;
  if (!(data || []).length) return "Otra persona ya cambió el estado de esta revisión. Volvé a abrir el documento.";
  await anotar(revision.documento_id, { revision_id: revision.id, revision: revision.revision, que: "estado", de: revision.estado, a }, quien);
  return null;
}

/**
 * Anular la revisión vigente, subida por error (migración 506). La anterior
 * vuelve a ser la vigente; la anulada queda con su motivo y su archivo.
 * @returns null o el error
 */
export async function anularRevision(revision, motivo, quien) {
  if (!String(motivo || "").trim()) return "Falta el motivo.";
  const { error } = await supabase.rpc("documento_anular_revision", {
    p_revision_id: revision.id, p_motivo: String(motivo).trim(), p_autor_id: quien?.id ?? null, p_autor_nombre: quien?.name || null,
  });
  if (!error) return null;
  return /function .*does not exist|schema cache/i.test(error.message) ? "Falta correr la migración 506 del CDE." : error.message;
}

/**
 * Corregir el código, el título o la disciplina. Queda en la historia qué
 * decía antes.
 * @returns null o el error
 */
export async function corregirDatos(documento, cambios, quien, disciplinas = [], etiquetas = {}) {
  const nuevo = {
    codigo: codigoLimpio(cambios.codigo ?? documento.codigo),
    titulo: String(cambios.titulo ?? documento.titulo).trim(),
    disciplina_id: cambios.disciplina_id === undefined ? documento.disciplina_id : cambios.disciplina_id || null,
    cargos: cambios.cargos === undefined ? cargosLimpios(documento.cargos) : cargosAlGuardar(cambios.cargos, quien?.role),
  };
  const antes = cargosLimpios(documento.cargos);
  if (!nuevo.codigo || !nuevo.titulo) return "El código y el título no pueden quedar vacíos.";
  const disc = id => disciplinas.find(d => d.id === id)?.codigo || "sin disciplina";
  const que = [
    nuevo.codigo !== documento.codigo && `el código de ${documento.codigo} a ${nuevo.codigo}`,
    nuevo.titulo !== documento.titulo && `el título de «${documento.titulo}» a «${nuevo.titulo}»`,
    nuevo.disciplina_id !== documento.disciplina_id && `la disciplina de ${disc(documento.disciplina_id)} a ${disc(nuevo.disciplina_id)}`,
    [...nuevo.cargos].sort().join() !== [...antes].sort().join() && `quién lo ve, de «${quienLoVeDice(antes, etiquetas)}» a «${quienLoVeDice(nuevo.cargos, etiquetas)}»`,
  ].filter(Boolean);
  if (!que.length) return null;
  const { error } = await supabase.from("documentos").update({ ...nuevo, updated_at: new Date().toISOString() }).eq("id", documento.id);
  if (error) {
    if (/row-level security/i.test(error.message)) return "No podés dejar el documento restringido a cargos que no son el tuyo.";
    return /documentos_codigo_del_proyecto|duplicate/i.test(error.message) ? `Ya hay un documento con el código ${nuevo.codigo} en este proyecto.` : error.message;
  }
  await anotar(documento.id, { que: "datos", detalle: `Cambió ${que.join(", ")}` }, quien);
  return null;
}

/** La historia de un documento, de lo más nuevo a lo más viejo. */
export async function cargarHistoria(documentoId) {
  const { data, error } = await supabase.from("documento_movimientos")
    .select("id,revision_id,revision,que,de,a,detalle,autor_nombre,created_at").eq("documento_id", documentoId).order("created_at", { ascending: false }).order("id", { ascending: false });
  return error ? [] : data || [];
}

/** El registro de aprobaciones del cliente de este proyecto: lo que hace falta para saber qué contestó sobre cada revisión. */
export async function cargarAprobaciones(leadId) {
  const { data, error } = await supabase.from("aprobaciones_cliente")
    .select("id,task_id,pedida_at,respuesta,respuesta_at,respuesta_nota,retirada_at,archivos,pide_archivos,vence_el").eq("lead_id", leadId);
  return error ? [] : data || [];
}

/**
 * PEDIRLE AL CLIENTE QUE APRUEBE UNA REVISIÓN, con lo que FOREMAN ya tiene.
 *
 * No hay un mecanismo nuevo: se arma el mismo pedido que sale de la pestaña
 * «Aprobaciones» del proyecto. Entra un punto al checklist con el código y la
 * revisión en el título, se le muestra al cliente, y se le pide aprobar SOLO
 * el archivo de esta revisión (migración 191). Como cada revisión tiene su
 * archivo, lo que apruebe es esta revisión y no la que venga después.
 *
 * Pedir es compartir: si la revisión estaba En curso, pasa a Compartido.
 *
 * @returns { ok, aviso } o { error }
 */
export async function pedirAprobacionDelCliente({ lead, documento, revision, quien, hasta = null, descripcion = "" }) {
  const { count } = await supabase.from("tasks").select("id", { count: "exact", head: true }).eq("lead_id", lead.id);
  const r = await agregarTarea({
    lead, titulo: tituloDelPedido(documento, revision), tipo: "Gestión", orden: (count || 0) + 1,
    assignee_id: quien?.id ?? null, nombreResponsable: quien?.name || null, quien,
  });
  if (r.error) return { error: r.error };
  const item = r.item;
  const e1 = await mostrarAlCliente(item, true, quien);
  if (e1) return { error: `El punto quedó en el checklist, pero no se le pudo mostrar al cliente: ${e1}` };
  // El archivo de la revisión —y su PDF para verlo, si lo tiene— pasan a ser de ese punto y a verse en su enlace.
  const ids = [revision.archivo_id, revision.vista_archivo_id].filter(Boolean);
  const { error: e2 } = await supabase.from("proyecto_archivos").update({ task_id: item.id, visible_cliente: true }).in("id", ids);
  if (e2) return { error: `El punto quedó en el checklist, pero no se le pudo mostrar el archivo al cliente: ${e2.message}` };
  const e3 = await pedirAprobacion(item, true, quien, { descripcion, hasta, archivos: ids });
  if (e3 && !/^Quedó pedido/.test(e3)) return { error: `El punto quedó en el checklist, pero no se pudo pedir la aprobación: ${e3}` };
  await supabase.from("documento_revisiones").update({ aprobacion_task_id: item.id }).eq("id", revision.id);
  await anotar(documento.id, { revision_id: revision.id, revision: revision.revision, que: "aprobacion", detalle: hasta ? `Hasta el ${hasta}` : null }, quien);
  if (revision.estado === "en_curso") await cambiarEstado(revision, "compartido", quien);
  const enlace = await enlaceDelClienteDe(lead.id);
  return {
    ok: true,
    aviso: [e3, enlace ? "" : "Este proyecto todavía no tiene prendido el enlace del cliente: sin él no tiene dónde aprobar. Se prende en la ficha del proyecto."].filter(Boolean).join(" "),
  };
}

// ── Los de afuera: su enlace, lo que ven y los comentarios (migración 503) ──

/** Una llave larga y al azar para el enlace: no se puede adivinar. */
function nuevaLlave() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return [...bytes].map(b => b.toString(16).padStart(2, "0")).join("");
}

/** La dirección que se le manda a quien es de afuera. */
export const enlaceDelExterno = acceso => `${window.location.origin}/?docs=${acceso.token}`;

/**
 * Los enlaces de un proyecto, cada uno con los documentos que ve (`elegidos`,
 * ids) y lo último que hizo.
 * @returns { accesos } o { accesos: [], error }
 */
export async function cargarAccesos(leadId) {
  const { data: accesos, error } = await supabase.from("documento_accesos").select("*").eq("lead_id", leadId).order("created_at", { ascending: false });
  if (error) return { accesos: [], sinTablas: falta(error), error: error.message };
  const ids = (accesos || []).map(a => a.id);
  if (!ids.length) return { accesos: [] };
  const [items, aperturas] = await Promise.all([
    supabase.from("documento_acceso_items").select("acceso_id,documento_id").in("acceso_id", ids),
    supabase.from("documento_aperturas").select("acceso_id,que").in("acceso_id", ids).eq("que", "descargo"),
  ]);
  return { accesos: accesos.map(a => ({
    ...a,
    elegidos: (items.data || []).filter(i => i.acceso_id === a.id).map(i => i.documento_id),
    descargas: (aperturas.data || []).filter(x => x.acceso_id === a.id).length,
  })) };
}

/** Un enlace nuevo para alguien de afuera, con los documentos que va a ver. @returns { acceso } o { error } */
export async function crearAcceso({ lead, nombre, empresa = "", email = "", venceEl = null, documentoIds = [], puedeSubir = false, veTodo = false, disciplinas = [], quien = null }) {
  if (!String(nombre || "").trim()) return { error: "Falta el nombre de la persona." };
  const { data, error } = await supabase.from("documento_accesos").insert({
    lead_id: lead.id, nombre: String(nombre).trim(), empresa: String(empresa).trim() || null, email: String(email).trim() || null,
    token: nuevaLlave(), vence_el: venceEl || null, puede_subir: !!puedeSubir, ve_todo: !!veTodo, disciplinas: veTodo ? [] : disciplinas, creado_por: quien?.id ?? null, creado_nombre: quien?.name || null,
  }).select().single();
  if (error) return { error: falta(error) ? "Falta correr la migración 503 del CDE." : error.message };
  if (documentoIds.length) {
    const e = await elegirDocumentos(data.id, [], documentoIds);
    if (e) return { acceso: { ...data, elegidos: [], descargas: 0 }, error: `El enlace se creó, pero no se pudieron elegir los documentos: ${e}` };
  }
  return { acceso: { ...data, elegidos: documentoIds, descargas: 0 } };
}

/** Deja lo elegido como se marcó. @returns null o el error */
export async function elegirDocumentos(accesoId, antes = [], ahora = []) {
  const { agregar, sacar } = cambioDeElegidos(antes, ahora);
  if (agregar.length) {
    const { error } = await supabase.from("documento_acceso_items").insert(agregar.map(documento_id => ({ acceso_id: accesoId, documento_id })));
    if (error) return error.message;
  }
  if (sacar.length) {
    const { error } = await supabase.from("documento_acceso_items").delete().eq("acceso_id", accesoId).in("documento_id", sacar);
    if (error) return error.message;
  }
  return null;
}

/**
 * Desactivar o volver a activar el enlace de un externo. Desactivado deja de
 * abrir en el acto; activado vuelve a servir el MISMO enlace, sin mandarle otro.
 * @returns null o el error
 */
export async function activarAcceso(accesoId, activo) {
  const { error } = await supabase.from("documento_accesos").update({ cortado_at: activo ? null : new Date().toISOString() }).eq("id", accesoId);
  return error ? error.message : null;
}

/**
 * Borrar a un externo: su enlace deja de existir, y con él lo que tenía
 * elegido y el registro de cuándo abrió. Lo que comentó y lo que subió queda,
 * con su nombre: eso es del documento, no del enlace.
 * @returns null o el error
 */
export async function borrarAcceso(accesoId) {
  const { error } = await supabase.from("documento_accesos").delete().eq("id", accesoId);
  return error ? error.message : null;
}

/** Cambiar hasta cuándo vale. @returns null o el error */
/** El correo de un externo, para poder avisarle de un envío. @returns null o el error */
export async function cambiarCorreo(accesoId, email) {
  const { error } = await supabase.from("documento_accesos").update({ email: String(email || "").trim() || null }).eq("id", accesoId);
  return error ? error.message : null;
}

export async function cambiarVencimiento(accesoId, venceEl) {
  const { error } = await supabase.from("documento_accesos").update({ vence_el: venceEl || null }).eq("id", accesoId);
  return error ? error.message : null;
}

/**
 * Los comentarios de un documento y quiénes de afuera lo tienen a la vista.
 * @returns { comentarios, externos: [{ id, nombre, empresa, vence_el, cortado_at }] }
 */
export async function cargarComentarios(documentoId) {
  const [c, i] = await Promise.all([
    supabase.from("documento_comentarios").select("id,revision,texto,autor_id,acceso_id,autor_nombre,interno,created_at").eq("documento_id", documentoId).order("created_at"),
    supabase.from("documento_acceso_items").select("acceso:documento_accesos(id,nombre,empresa,vence_el,cortado_at)").eq("documento_id", documentoId),
  ]);
  return { comentarios: c.data || [], externos: (i.data || []).map(x => x.acceso).filter(Boolean), sinTablas: falta(c.error) };
}

/** Un comentario del equipo. `interno`: no sale por ningún enlace. @returns { comentario } o { error } */
export async function comentar({ documento, texto, interno = false, quien = null }) {
  const t = String(texto || "").trim();
  if (!t) return { error: "El comentario está vacío." };
  const { data, error } = await supabase.from("documento_comentarios").insert({
    documento_id: documento.id, revision: documento.vigente?.revision || null, texto: t, interno: !!interno,
    autor_id: quien?.id ?? null, autor_nombre: quien?.name || null,
  }).select().single();
  return error ? { error: error.message } : { comentario: data };
}

/** Cuántos comentarios tiene cada documento de la lista: { [documento_id]: n }. */
export async function cuentaDeComentarios(documentoIds = []) {
  if (!documentoIds.length) return {};
  const { data } = await supabase.from("documento_comentarios").select("documento_id").in("documento_id", documentoIds);
  const cuenta = {};
  (data || []).forEach(c => { cuenta[c.documento_id] = (cuenta[c.documento_id] || 0) + 1; });
  return cuenta;
}

// ── Recibidos: lo que suben los externos (migración 504) ──

/** Dejar, o no, que un externo suba archivos con su enlace. @returns null o el error */
export async function cambiarPuedeSubir(accesoId, puede) {
  const { error } = await supabase.from("documento_accesos").update({ puede_subir: !!puede }).eq("id", accesoId);
  return error ? error.message : null;
}

/** Lo que subieron los externos a un proyecto, lo más nuevo primero. */
export async function cargarRecibidos(leadId) {
  const { data, error } = await supabase.from("documento_recibidos").select("*").eq("lead_id", leadId).order("created_at", { ascending: false }).limit(120);
  if (error) return { recibidos: [], sinTablas: falta(error), error: error.message };
  return { recibidos: data || [] };
}

/** Cuántos esperan revisión, para el botón de la lista. */
export async function recibidosEnEspera(leadId) {
  const { count } = await supabase.from("documento_recibidos").select("id", { count: "exact", head: true }).eq("lead_id", leadId).eq("estado", "recibido");
  return count || 0;
}

/** El archivo de un recibido, con la forma de uno elegido: ya está en el depósito y de ahí no se saca. */
export const archivoDeRecibido = recibido => ({ name: recibido.nombre, size: recibido.tamano || 0, traido: { ruta: recibido.storage_path, huella: null, conservar: true } });

/**
 * Aceptar lo que subió un externo: entra como revisión nueva de su documento,
 * o como documento nuevo si era una propuesta. Recién acá reemplaza a la
 * vigente. Si la revisión no entra, el recibido sigue esperando.
 *
 * @param documento  el documento que actualiza, o null si es uno nuevo
 * @returns { documentoId } o { error }
 */
export async function aceptarRecibido({ recibido, lead, documento = null, revision, emision, codigo, titulo, disciplinaId = null, miniatura = null, quien = null }) {
  const archivo = archivoDeRecibido(recibido);
  const nota = [`Recibido de ${recibido.de_nombre || "un externo"}.`, recibido.nota].filter(Boolean).join(" ");
  const comun = { lead, revision, emision, archivo, miniatura, nota, quien };
  const r = documento ? await subirRevision({ ...comun, documento }) : await crearDocumento({ ...comun, codigo, titulo, disciplinaId });
  if (r.error) return { error: r.error };
  const documentoId = documento?.id ?? r.documento.id;
  const { error } = await supabase.from("documento_recibidos").update({
    estado: "aceptado", documento_id: documentoId, revision_id: r.revision?.id ?? null,
    resuelto_por: quien?.id ?? null, resuelto_nombre: quien?.name || null, resuelto_at: new Date().toISOString(),
  }).eq("id", recibido.id);
  return error ? { documentoId, error: `La revisión entró, pero el recibido no quedó marcado: ${error.message}` } : { documentoId };
}

/** Devolverlo con un motivo, que el externo lee en su enlace. @returns null o el error */
export async function devolverRecibido(recibido, motivo, quien) {
  if (!String(motivo || "").trim()) return "Falta el motivo: es lo que va a leer quien lo subió.";
  const { error } = await supabase.from("documento_recibidos").update({
    estado: "devuelto", motivo: String(motivo).trim(), resuelto_por: quien?.id ?? null, resuelto_nombre: quien?.name || null, resuelto_at: new Date().toISOString(),
  }).eq("id", recibido.id).eq("estado", "recibido");
  return error ? error.message : null;
}

/** Si ve todo el proyecto o disciplinas enteras, también lo que se suba después (migración 505). @returns null o el error */
export async function cambiarAlcance(accesoId, { veTodo, disciplinas }) {
  const cambio = {};
  if (veTodo != null) cambio.ve_todo = !!veTodo;
  if (disciplinas != null) cambio.disciplinas = disciplinas;
  const { error } = await supabase.from("documento_accesos").update(cambio).eq("id", accesoId);
  return error ? (falta(error) || /ve_todo|disciplinas/.test(error.message) ? "Falta correr la migración 505 del CDE." : error.message) : null;
}

// ── El envío formal (migración 508) ──

/**
 * Los envíos de un proyecto, lo más nuevo primero, cada uno con lo que llevó
 * (`items`) y, si fue a un externo con enlace, lo que ese externo hizo
 * (`aperturas`), para saber si lo abrió.
 */
export async function cargarEnvios(leadId) {
  const { data: envios, error } = await supabase.from("documento_envios").select("*").eq("lead_id", leadId).order("created_at", { ascending: false }).limit(200);
  if (error) return { envios: [], sinTablas: falta(error), error: error.message };
  const ids = (envios || []).map(e => e.id);
  if (!ids.length) return { envios: [] };
  const accesos = [...new Set(envios.map(e => e.acceso_id).filter(Boolean))];
  const [items, aperturas] = await Promise.all([
    supabase.from("documento_envio_items").select("envio_id,documento_id,revision_id,codigo,titulo,revision,emision").in("envio_id", ids),
    accesos.length ? supabase.from("documento_aperturas").select("acceso_id,que,documento_id,created_at").in("acceso_id", accesos) : Promise.resolve({ data: [] }),
  ]);
  return { envios: envios.map(e => ({
    ...e,
    items: (items.data || []).filter(i => i.envio_id === e.id),
    aperturas: (aperturas.data || []).filter(a => a.acceso_id === e.acceso_id),
  })) };
}

/**
 * Registrar un envío. El número, lo que lleva congelado, liberar lo que estaba
 * en curso y sumárselo al externo: todo lo hace la base, de una vez.
 * @param revisiones  ids de las revisiones que se mandan
 * @returns { envio } o { error }
 */
export async function nuevoEnvio({ lead, revisiones = [], proposito, paraNombre, paraEmpresa = "", paraEmail = "", accesoId = null, nota = "", quien = null }) {
  const { data, error } = await supabase.rpc("documento_nuevo_envio", {
    p_lead_id: lead.id, p_revisiones: revisiones, p_proposito: proposito, p_para_nombre: paraNombre,
    p_para_empresa: paraEmpresa || null, p_para_email: paraEmail || null, p_acceso_id: accesoId, p_nota: nota || null,
    p_autor_id: quien?.id ?? null, p_autor_nombre: quien?.name || null,
  });
  if (error) return { error: /function .*does not exist|schema cache/i.test(error.message) ? "Falta correr la migración 508 del CDE." : error.message };
  return { envio: data };
}

/** Le avisa por correo a quien recibe el envío, con su enlace si tiene uno (api/_aviso-envio.js). @returns { ok, motivo } */
export async function avisarElEnvio(envioId) {
  try {
    const r = await fetch("/api/aviso?de=envio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ envioId }) });
    const d = await r.json().catch(() => ({}));
    return { ok: r.ok && d.ok !== false, motivo: d.error || d.motivo || "" };
  } catch { return { ok: false, motivo: "No hay conexión." }; }
}

// ── El espacio (migración 509) ──

/**
 * Cuánto ocupan los documentos, por proyecto: [{ lead_id, bytes, viejas_bytes, viejas, recibidos_bytes }].
 * Si la base todavía no tiene la función, devuelve null: sin el dato no se avisa ni se frena nada.
 */
export async function cargarEspacio() {
  const { data, error } = await supabase.rpc("cde_espacio");
  return error ? null : data || [];
}

// ── Las observaciones sobre el plano (migración 511) ──
//
// Cada pin es una observación de obra del módulo de ADMIN: se crea, se
// resuelve y se verifica con sus mismas funciones (observaciones.js). Acá solo
// se guarda dónde está.

const conNumeros = p => ({ ...p, x: Number(p.x), y: Number(p.y), hoja: Number(p.hoja) || 1 });

/** Los pines de un documento —de todas sus revisiones—, cada uno con su observación de obra. */
export async function cargarPines(documentoId) {
  const { data, error } = await supabase.from("documento_pines")
    .select("id,documento_id,revision_id,observacion_id,hoja,x,y,viene_de,creado_por,creado_nombre,created_at,observacion:obra_observaciones(*)")
    .eq("documento_id", documentoId).order("created_at");
  if (error) return { pines: [], sinTablas: falta(error), error: error.message };
  return { pines: (data || []).map(conNumeros) };
}

/**
 * Marcar una observación en un punto del plano: se crea la observación de obra
 * —con su ubicación escrita sola, «En el plano RBG-ARQ-101 rev B · hoja 2»—,
 * su pin, sus responsables y su foto. Si el pin no se puede guardar, la
 * observación se deshace: sin su lugar en el plano quedaría suelta.
 * @param gente  [{ id, name }] — los del equipo que la arreglan
 * @returns { pin, aviso } o { error }
 */
export async function marcarEnElPlano({ lead, documento, revision, hoja = 1, hojas = 1, x, y, datos = {}, gente = [], foto = null, quien = null }) {
  const r = await crearObservacion(lead, { ...datos, ubicacion: ubicacionDe(documento.codigo, revision.revision, hoja, hojas), origen: datos.origen || "recorrida" }, quien);
  if (r.error) return { error: r.error };
  const obs = r.observacion;
  const { data: pin, error } = await supabase.from("documento_pines").insert({
    observacion_id: obs.id, documento_id: documento.id, revision_id: revision.id, hoja, x, y,
    creado_por: quien?.id ?? null, creado_nombre: quien?.name || null,
  }).select().single();
  if (error) {
    await borrarObservacion(obs.id);
    return { error: falta(error) ? "Falta correr la migración 511 del CDE." : error.message };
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
  return { pin: conNumeros({ ...pin, observacion: obs }), aviso: avisos.join(" ") };
}

/** Correr un pin: otro punto, u otra hoja. @returns null o el error */
export async function moverPin(pin, { hoja, x, y }) {
  const { error } = await supabase.from("documento_pines").update({ hoja, x, y }).eq("id", pin.id);
  return error ? error.message : null;
}

/**
 * Pasar a la revisión nueva los pines pendientes de la anterior (Hernán,
 * 9/12/2026: que FOREMAN pregunte, y se pasen con un toque). Cada uno va al
 * mismo punto y dice de cuál viene; los de la anterior quedan como historia.
 * La ubicación en palabras de cada observación pasa a decir la revisión nueva.
 * @returns null o el error
 */
export async function pasarPines(pines = [], documento, nueva, quien = null) {
  if (!pines.length) return null;
  const { error } = await supabase.from("documento_pines").insert(pines.map(p => ({
    observacion_id: p.observacion_id, documento_id: documento.id, revision_id: nueva.id, hoja: p.hoja, x: p.x, y: p.y,
    viene_de: p.id, creado_por: quien?.id ?? null, creado_nombre: quien?.name || null,
  })));
  if (error) return error.message;
  for (const p of pines) {
    const conHoja = p.hoja > 1 || /· hoja \d+/.test(p.observacion?.ubicacion || "");
    await guardarObservacion(p.observacion_id, { ubicacion: ubicacionDe(documento.codigo, nueva.revision, p.hoja, conHoja ? 2 : 1) });
  }
  return null;
}

/** Las fotos de una observación: la del problema y la de cómo quedó. */
export async function fotosDeLaObservacion(observacionId) {
  const { data } = await supabase.from("observacion_fotos").select("*").eq("observacion_id", observacionId).order("created_at");
  return data || [];
}

/**
 * Cuántas observaciones pendientes tiene cada documento en su revisión
 * vigente: { [documento_id]: n }. Si la base todavía no tiene la tabla de
 * pines, ninguna: la lista se ve igual.
 */
export async function contarPendientes(documentos = []) {
  const filas = [];
  for (const tanda of enTandas(documentos.map(d => d.id), 100)) {
    const r = await todasLasFilas(() => supabase.from("documento_pines").select("id,documento_id,revision_id,observacion:obra_observaciones(estado)").in("documento_id", tanda).order("id"));
    if (r.error) return {};
    filas.push(...r.filas);
  }
  return pendientesPorDocumento(filas, documentos);
}
