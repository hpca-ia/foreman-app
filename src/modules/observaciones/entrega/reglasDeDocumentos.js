// EL PUNCH LIST DESDE UN DOCUMENTO: las reglas, sin base ni pantalla.
//
// Hernán, 22/12/2026: «me envió un cliente unas observaciones del proyecto en
// un pdf, yo tengo otro con las mías… me gustaría subir documentos, que NOVA
// los organice y de ahí fechas y acuerdos las organizo manualmente… es para no
// ingresar todo de manera manual». Y decidió: va en el punch list; es UNA sola
// lista, sin dividir de quién es cada punto («los dos listados se pueden unir,
// no es necesario que los dividas»); y el cliente la ve entera.
//
// LEE NOVA, JUZGA EL CÓDIGO. NOVA separa cada observación, le pone el lugar que
// diga el documento y dice de qué página salió; y después dice cuáles están en
// más de un documento. Todo lo que contesta pasa por acá antes de entrar:
//
//   · Una página que no se le mandó no entra: el punto queda sin página.
//   · Un punto sin texto no entra.
//   · Dos observaciones se dan por la misma solo si vienen de documentos
//     DISTINTOS: dos del mismo documento quedan como dos, porque quien lo
//     escribió las puso dos veces.
//   · Lo que ya se comparó no se vuelve a juntar: si alguien separó dos, no
//     se le juntan de nuevo al leer otro documento.
//
// NOVA no pone fechas, responsables ni acuerdos: eso se completa a mano, en la
// tabla (`TablaParaCompletar`). El borrador y los puntos se guardan con las
// funciones de la migración 520.

import { jsonTolerante } from "../../../lib/jsonTolerante.js";
import { conComillasEscapadas } from "../../presupuestos/leerCotizacionEntera.js";
import { quienesLaArreglan } from "./listaDeEntrega.js";
import { sinRealizacion } from "./realizacion.js";

export const SIN_520 = "Falta la migración 520 del CDE en esta base.";

/** La carpeta de los archivos del proyecto donde quedan los documentos. */
export const CARPETA = "Punch list";

const limpio = t => String(t ?? "").replace(/\s+/g, " ").trim();
const pelado = t => limpio(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const mismo = (a, b) => a != null && b != null && String(a) === String(b);
const lista = v => (Array.isArray(v) ? v : []);

// ── Los documentos ──

/** Lo mismo que cualquier archivo del proyecto (Consultas, Materiales). */
export const TOPE_DE_ARCHIVO_MB = 25;
/** Cuántas páginas lee NOVA de un documento. Uno más largo se sube en partes. */
export const TOPE_DE_PAGINAS = 60;

export const esPdf = a => /pdf/i.test(String(a?.type || "")) || /\.pdf$/i.test(String(a?.name ?? a?.nombre ?? ""));
export const esFoto = a => /^image\//i.test(String(a?.type || "")) || /\.(jpe?g|png|webp|heic|heif)$/i.test(String(a?.name ?? a?.nombre ?? ""));

/** Por qué no entra un archivo, o "" si entra. */
export function porQueNoEntra(archivo) {
  if (!archivo || !archivo.size) return "Ese archivo está vacío.";
  if (!esPdf(archivo) && !esFoto(archivo)) return `«${archivo.name}» no es un PDF ni una foto. NOVA lee PDF y fotos: si es un Word o un Excel, guardalo como PDF y subilo de nuevo.`;
  if (archivo.size > TOPE_DE_ARCHIVO_MB * 1024 * 1024) return `«${archivo.name}» pesa más de ${TOPE_DE_ARCHIVO_MB} MB.`;
  return "";
}

/** Por qué no se lee un documento de tantas páginas, o "". */
export function porQueNoSeLee(nombre, paginas) {
  const n = Number(paginas) || 0;
  if (n < 1) return `No se pudo abrir «${nombre}». Si es un PDF con clave, guardalo sin clave y subilo de nuevo.`;
  if (n > TOPE_DE_PAGINAS) return `«${nombre}» tiene ${n} páginas y NOVA lee hasta ${TOPE_DE_PAGINAS} por documento: subilo en partes.`;
  return "";
}

/** Dónde se guarda: en la carpeta de su lista, con la hora adelante para que no se pisen. */
export function rutaDelDocumento(recorrido, nombre, ahora = Date.now(), orden = 0) {
  const sinRaros = String(nombre || "documento").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.-]/g, "_").replace(/_+/g, "_").slice(-70) || "documento";
  return `entrega/${recorrido.lead_id}/${recorrido.id}/${ahora}${orden ? `-${orden}` : ""}-${sinRaros}`;
}

/**
 * Cómo se llama cada documento en la pantalla: «PDF 1», «Foto 2». El número es
 * su lugar entre los de la lista, en el orden en que se subieron.
 * @returns { [id]: etiqueta }
 */
export function etiquetasDe(documentos = []) {
  const enOrden = lista(documentos).filter(d => d && d.id != null).sort((a, b) => Number(a.id) - Number(b.id));
  return Object.fromEntries(enOrden.map((d, i) => [d.id, `${esPdf(d) || !esFoto(d) ? "PDF" : "Foto"} ${i + 1}`]));
}

export const paginasDice = n => (Number(n) === 1 ? "1 página" : `${Number(n) || 0} páginas`);

// ── Leer: qué se le manda a NOVA ──

/** Cuántas páginas van en un pedido: pocas, para que conteste antes del corte del servidor (45 segundos). */
export const PAGINAS_POR_TANDA = 3;
/** Cuánto pesa un pedido como mucho, en letras: el servidor corta en 4,5 MB (lib/imagenes.js). */
export const TECHO_DE_LA_TANDA = 3.4e6;
/** A qué ancho se dibuja cada página para leerla. */
export const ANCHO_DE_LECTURA = 1300;

/** ¿Esta página entra en la tanda que se viene armando? */
export function entraEnLaTanda(tanda = [], letras = 0, { porTanda = PAGINAS_POR_TANDA, techo = TECHO_DE_LA_TANDA } = {}) {
  if (!tanda.length) return true;   // una sola página siempre va, pese lo que pese
  return tanda.length < porTanda && tanda.reduce((s, p) => s + (Number(p.letras) || 0), 0) + (Number(letras) || 0) <= techo;
}

export const PEDIDO_DE_LECTURA = [
  "Sos NOVA y leés documentos con observaciones de una obra: lo que falta terminar o arreglar antes de entregarla (un punch list).",
  "El documento puede venir del cliente o de la oficina: una lista, una tabla, un informe con fotos o una hoja escrita a mano.",
  "",
  "Te paso páginas del documento como imágenes. Antes de cada imagen va su número: «PÁGINA 3».",
  "",
  "Devolvé SOLO un JSON, sin texto antes ni después, con esta forma:",
  '{"observaciones":[{"pagina":3,"titulo":"...","lugar":"..."},{"pagina":3,"titulo":"...","lugar":"...","detalle":"...","dudoso":true,"duda":"..."}]}',
  "",
  "Reglas:",
  "- Una observación por cada cosa que hay que arreglar, terminar o revisar, en el orden del documento. Si un renglón junta dos cosas distintas («pintar la puerta y cambiar la cerradura»), son dos.",
  '- "titulo": qué hay que hacer o qué está mal, con las palabras del documento; corregí solo la ortografía. Corto: una frase.',
  '- "lugar": el ambiente o sector que el documento dice para esa observación (por ejemplo el título de su sección: «Cocina», «Baño principal», «Fachada norte»), con sus palabras. Si el documento no lo dice, "".',
  '- "detalle": lo demás que el documento diga de esa observación (medidas, aclaraciones). Si no dice más, no lo pongas.',
  '- "pagina": el número de la página donde está, de los que te pasé.',
  "- NO inventes nada: ni fechas, ni responsables, ni acuerdos, ni lugares que el documento no dice. No agregues observaciones tuyas por lo que veas en una foto: solo lo que el documento dice.",
  "- No son observaciones: los títulos, los datos del proyecto, las firmas, los números de página, los totales, los saludos.",
  '- "dudoso" y "duda" van SOLO cuando algo no se lee bien (letra difícil, foto borrosa, texto cortado): poné lo que entendiste, "dudoso": true y en "duda" por qué, en pocas palabras.',
  '- Si el documento marca una observación como ya resuelta (tachada, «ok», «listo»), ponela igual, con "dudoso": true y "duda": "En el documento figura como resuelta".',
  '- Si en estas páginas no hay ninguna observación, {"observaciones":[]}.',
  '- Adentro de los textos, las comillas dobles van escapadas (\\").',
].join("\n");

/**
 * El contenido del pedido de una tanda: cada página con su número adelante.
 * @param paginas        [{ pagina, datos (base64, sin el encabezado), tipo }]
 * @param lugarAnterior  el lugar de la última observación de la página anterior, o ""
 */
export function contenidoDeLaTanda(paginas = [], { documento = "", lugarAnterior = "" } = {}) {
  const partes = [];
  for (const p of lista(paginas)) {
    partes.push({ type: "text", text: `PÁGINA ${p.pagina}` });
    partes.push({ type: "image", source: { type: "base64", media_type: p.tipo || "image/jpeg", data: p.datos } });
  }
  const numeros = lista(paginas).map(p => p.pagina);
  partes.push({
    type: "text",
    text: `${documento ? `Documento: «${documento}». ` : ""}Las observaciones de ${numeros.length === 1 ? `la página ${numeros[0]}` : `las páginas ${numeros.join(", ")}`}, en JSON.`
      + (limpio(lugarAnterior)
        ? ` La última observación de la página anterior era del lugar «${limpio(lugarAnterior)}»: si estas páginas siguen esa misma sección sin repetir su título, usá ese lugar.`
        : ""),
  });
  return partes;
}

// ── Leer: qué se acepta de lo que contesta ──

const TOPE_DEL_TITULO = 300;
const TOPE_DEL_LUGAR = 120;
const TOPE_DEL_DETALLE = 3000;
const TOPE_DE_LA_DUDA = 200;

// Recorta en una palabra, con puntos suspensivos.
function recortado(texto, tope) {
  if (texto.length <= tope) return texto;
  const hasta = texto.lastIndexOf(" ", tope - 1);
  return `${texto.slice(0, hasta > tope * 0.6 ? hasta : tope - 1).trimEnd()}…`;
}

function jsonDe(texto) {
  const crudo = String(texto || "").replace(/```json|```/g, "").trim();
  if (!crudo) return { datos: null, cortado: false };
  const tal = jsonTolerante(crudo);
  if (tal.datos && !tal.cortado) return tal;
  // Las comillas de pulgadas sin escapar —«tubo de 3/4"»— rompen el JSON entero.
  const arreglado = jsonTolerante(conComillasEscapadas(crudo));
  if (arreglado.datos && !arreglado.cortado) return arreglado;
  return arreglado.datos ? arreglado : tal;
}

/**
 * Lo que NOVA leyó de una tanda, ya revisado.
 *
 * @param texto    lo que contestó
 * @param paginas  los números de las páginas que se le mandaron
 * @returns { puntos: [{ titulo, ubicacion, detalle, pagina, dudoso, duda }], cortado, ilegible }
 *          `ilegible`: no contestó el JSON pedido. `cortado`: la respuesta no llegó al final.
 */
export function interpretarLectura(texto, paginas = []) {
  const { datos, cortado } = jsonDe(texto);
  const crudas = Array.isArray(datos?.observaciones) ? datos.observaciones : null;
  if (!crudas) return { puntos: [], cortado: !!cortado, ilegible: true };
  const mandadas = lista(paginas).map(Number).filter(Number.isFinite);
  const puntos = [];
  for (const o of crudas) {
    if (!o || typeof o !== "object") continue;
    const entero = limpio(o.titulo);
    if (!entero) continue;
    const titulo = recortado(entero, TOPE_DEL_TITULO);
    const aparte = String(o.detalle ?? "").replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
    // Lo que no entró en el título no se pierde: va entero al detalle.
    const detalle = [titulo !== entero ? entero : "", aparte].filter(Boolean).join("\n").slice(0, TOPE_DEL_DETALLE);
    const n = Number(o.pagina);
    // Una página que no se le mandó no existe: si era una sola, es esa; si no, queda sin página.
    const pagina = Number.isInteger(n) && mandadas.includes(n) ? n : (mandadas.length === 1 ? mandadas[0] : null);
    const dudoso = o.dudoso === true || o.dudoso === "true";
    puntos.push({
      titulo, ubicacion: recortado(limpio(o.lugar ?? o.ubicacion), TOPE_DEL_LUGAR), detalle, pagina,
      dudoso, duda: dudoso ? recortado(limpio(o.duda), TOPE_DE_LA_DUDA) : "",
    });
  }
  return { puntos, cortado: !!cortado, ilegible: false };
}

/** El lugar de la última observación leída, para decirle a NOVA de qué sección venía. */
export const ultimoLugar = (puntos = []) => limpio(lista(puntos).filter(p => limpio(p?.ubicacion)).slice(-1)[0]?.ubicacion);

/** «las páginas 4 y 7», para avisar las que no se pudieron leer. */
export function paginasDicen(numeros = []) {
  const n = [...new Set(lista(numeros).map(Number).filter(Number.isFinite))].sort((a, b) => a - b);
  if (!n.length) return "";
  if (n.length === 1) return `la página ${n[0]}`;
  return `las páginas ${n.slice(0, -1).join(", ")} y ${n[n.length - 1]}`;
}

// ── Lo que está en más de un documento ──

const documentosDe = fila => [...new Set(lista(fila?.fuentes).map(f => String(f?.documento_id ?? "")).filter(Boolean))];

/** ¿Hace falta comparar? Solo si hay algo sin comparar y lo leído viene de más de un documento. */
export function hayQueComparar(filas = []) {
  const todas = lista(filas);
  if (!todas.some(f => !f.comparado)) return false;
  return new Set(todas.flatMap(documentosDe)).size > 1;
}

export const PEDIDO_DE_COMPARACION = [
  "Sos NOVA. Te paso observaciones de una obra sacadas de varios documentos (por ejemplo, el del cliente y el de la oficina).",
  "Algunas están en más de un documento, escritas con otras palabras. Decime cuáles son LA MISMA observación: el mismo problema en el mismo lugar.",
  "",
  "Cada renglón es: [id] (documento) lugar | observación",
  "",
  'Devolvé SOLO un JSON, sin texto antes ni después: {"iguales":[[12,31],[14,33,40]]}',
  "Cada grupo junta los id que son la misma observación.",
  "",
  "Reglas:",
  "- Solo se juntan observaciones de documentos DISTINTOS. Dos del mismo documento, nunca.",
  "- Tiene que ser el mismo problema Y el mismo lugar. «Fisura en la pared» de la sala y «fisura en la pared» del dormitorio son dos.",
  "- Si una no dice el lugar, juntala solo si el problema es tan específico que no puede ser otro.",
  "- Si dudás, NO las juntes: es mejor un renglón repetido que perder una observación.",
  '- Las que no están repetidas no van en ningún grupo. Si no hay ninguna repetida, {"iguales":[]}.',
].join("\n");

/** Los renglones que se le mandan a NOVA para comparar. */
export function renglonesParaComparar(filas = [], etiquetas = {}) {
  return lista(filas).map(f => {
    const de = documentosDe(f).map(id => etiquetas[id] || `Documento ${id}`).join(" + ");
    return `[${f.id}] (${de}) ${limpio(f.ubicacion) || "sin lugar"} | ${limpio(f.titulo)}`;
  }).join("\n");
}

/**
 * Lo que NOVA dijo que es lo mismo, ya revisado.
 *
 * De cada grupo queda el primero en el orden del documento, y los demás se le
 * suman. No entra en un grupo: un id que no existe, uno que ya está en otro
 * grupo, ni uno que comparte documento con los que ya están. Un grupo donde
 * todos ya estaban comparados no se toca.
 *
 * @returns { juntar: [{ queda, seVan: [id] }], ilegible }
 */
export function interpretarComparacion(texto, filas = []) {
  const { datos } = jsonDe(texto);
  const grupos = Array.isArray(datos?.iguales) ? datos.iguales : null;
  if (!grupos) return { juntar: [], ilegible: true };
  const porId = new Map(lista(filas).map(f => [String(f.id), f]));
  const usados = new Set();
  const juntar = [];
  for (const g of grupos) {
    const suyas = [...new Set(lista(g).map(x => String(x)))].filter(id => porId.has(id) && !usados.has(id)).map(id => porId.get(id))
      .sort((a, b) => (Number(a.orden) || 0) - (Number(b.orden) || 0) || Number(a.id) - Number(b.id));
    const entran = [], docs = new Set();
    for (const f of suyas) {
      const d = documentosDe(f);
      if (!d.length || d.some(x => docs.has(x))) continue;
      d.forEach(x => docs.add(x));
      entran.push(f);
    }
    if (entran.length < 2 || entran.every(f => f.comparado)) continue;
    entran.forEach(f => usados.add(String(f.id)));
    juntar.push({ queda: entran[0].id, seVan: entran.slice(1).map(f => f.id) });
  }
  return { juntar, ilegible: false };
}

// ── El borrador, para revisar ──

/** ¿Estaba en más de un documento? */
export const estabaRepetido = fila => lista(fila?.fuentes).length > 1;

export const FILTROS = [
  { id: "todos", dice: "Todos" },
  { id: "repetidos", dice: "Repetidos" },
  { id: "revisar", dice: "Para revisar" },
  { id: "sinLugar", dice: "Sin lugar" },
];

export function pasaElFiltro(fila, filtro = "todos") {
  if (filtro === "repetidos") return estabaRepetido(fila);
  if (filtro === "revisar") return !!fila?.dudoso;
  if (filtro === "sinLugar") return !limpio(fila?.ubicacion);
  return true;
}

/**
 * Las cuentas del borrador. Salen todas de lo guardado: nada se estima.
 * @param filas       lo leído que todavía no pasó a la lista
 * @param documentos  los documentos de la lista
 */
export function resumenDelBorrador(filas = [], documentos = []) {
  const todas = lista(filas);
  const ids = new Set(todas.flatMap(documentosDe));
  const suyos = lista(documentos).filter(d => ids.has(String(d.id)));
  return {
    documentos: ids.size,
    paginas: suyos.reduce((s, d) => s + (Number(d.paginas) || 0), 0),
    observaciones: todas.reduce((s, f) => s + lista(f.fuentes).length, 0),
    puntos: todas.length,
    marcados: todas.filter(f => f.incluido !== false).length,
    porFiltro: Object.fromEntries(FILTROS.map(f => [f.id, todas.filter(x => pasaElFiltro(x, f.id)).length])),
  };
}

const cuantos = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

/** «2 documentos · 10 páginas · 31 observaciones → 27 puntos». */
export function fraseDelBorrador(r) {
  if (!r?.puntos) return "";
  const leido = `${cuantos(r.documentos, "documento", "documentos")} · ${cuantos(r.paginas, "página", "páginas")}`;
  return r.observaciones === r.puntos
    ? `${leido} · ${cuantos(r.puntos, "punto", "puntos")}`
    : `${leido} · ${cuantos(r.observaciones, "observación", "observaciones")} → ${cuantos(r.puntos, "punto", "puntos")}`;
}

/** «4 estaban en los dos documentos: quedaron una sola vez.» */
export function fraseDeRepetidos(r) {
  const n = r?.porFiltro?.repetidos || 0;
  if (!n) return "";
  const donde = r.documentos === 2 ? "los dos documentos" : "más de un documento";
  return n === 1 ? `1 estaba en ${donde}: quedó una sola vez.` : `${n} estaban en ${donde}: quedaron una sola vez.`;
}

/**
 * El borrador por lugar, con las palabras del documento. «Sala», «SALA» y
 * «sala » son el mismo lugar; se muestra como vino escrito la primera vez. Lo
 * que no dice el lugar va al final.
 * @returns [{ clave, lugar, filas }]
 */
export function porLugar(filas = []) {
  const grupos = new Map();
  for (const f of lista(filas)) {
    const lugar = limpio(f.ubicacion);
    const clave = pelado(lugar);
    if (!grupos.has(clave)) grupos.set(clave, { clave, lugar, filas: [] });
    grupos.get(clave).filas.push(f);
  }
  const todos = [...grupos.values()];
  return [...todos.filter(g => g.clave), ...todos.filter(g => !g.clave)];
}

/**
 * De dónde salió un punto: «PDF 1 · pág. 2».
 * @returns [{ documentoId, pagina, dice }]: uno por procedencia cuyo documento sigue en la lista
 */
export function deDondeSalio(fuentes = [], etiquetas = {}) {
  return lista(fuentes).filter(f => f && etiquetas[f.documento_id]).map(f => {
    const pagina = Number.isInteger(Number(f.pagina)) && Number(f.pagina) > 0 ? Number(f.pagina) : null;
    return { documentoId: f.documento_id, pagina, dice: `${etiquetas[f.documento_id]}${pagina ? ` · pág. ${pagina}` : ""}` };
  });
}

/** El botón de pasar dice cuántos pasan. */
export const pasarDice = n => (n === 1 ? "Pasar el punto al punch list" : `Pasar los ${n} puntos al punch list`);

/** Lo que dice cada documento de la lista: «6 páginas · sin leer», «leído · 18 puntos». */
export function documentoDice(documento, filas = []) {
  const paginas = paginasDice(documento?.paginas);
  if (!documento?.leido_at) return `${paginas} · sin leer`;
  const suyos = lista(filas).filter(f => documentosDe(f).includes(String(documento.id))).length;
  const sinLeer = paginasDicen(documento.paginas_sin_leer);
  return `${paginas} · leído${suyos ? ` · ${cuantos(suyos, "punto en el borrador", "puntos en el borrador")}` : ""}${sinLeer ? ` · no se pudo leer ${sinLeer}` : ""}`;
}

// ── La lista: lo que falta completar a mano ──

const tieneAcuerdo = (o, puntos) => !!limpio(puntos?.[o.id]?.acuerdo);
const tieneQuien = (o, responsables) => quienesLaArreglan(o, responsables).length > 0;

// «Sin comentario» es lo que antes se llamaba «Sin acuerdo»: el comentario de la matriz es el acuerdo con el cliente.
export const FALTAS = [
  { id: "todos", dice: "Todos" },
  { id: "sinFecha", dice: "Sin fecha" },
  { id: "sinHorario", dice: "Sin horario" },
  { id: "sinResponsable", dice: "Sin responsable" },
  { id: "sinAcuerdo", dice: "Sin comentario" },
  // La realización se escribe a mano (realizacion.js). «Culminó» no tiene filtro: lo pone FOREMAN.
  { id: "sinRealizacion", dice: "Sin realización" },
];

const tieneHorario = (o, puntos) => !!(limpio(puntos?.[o.id]?.hora_ingreso) || limpio(puntos?.[o.id]?.hora_salida));

export function leFaltaCompletar(observacion, falta = "todos", { puntos = {}, responsables = {} } = {}) {
  if (falta === "sinAcuerdo") return !tieneAcuerdo(observacion, puntos);
  if (falta === "sinFecha") return !observacion?.fecha_limite;
  if (falta === "sinHorario") return !tieneHorario(observacion, puntos);
  if (falta === "sinResponsable") return !tieneQuien(observacion, responsables);
  if (falta === "sinRealizacion") return sinRealizacion(puntos?.[observacion?.id]);
  return true;
}

/** Cuántos puntos hay de cada cosa que falta completar. */
export function loQueFaltaCompletar(observaciones = [], datos = {}) {
  const todas = lista(observaciones);
  return Object.fromEntries(FALTAS.map(f => [f.id, todas.filter(o => leFaltaCompletar(o, f.id, datos)).length]));
}

/** Los que arreglan un punto, para el casillero: los del equipo y el contratista escrito a mano. */
export function arreglanDe(observacion, responsables = {}) {
  const delEquipo = lista(responsables?.[observacion?.id]).map(r => ({ id: r.usuario_id, name: r.nombre || "" })).filter(r => r.id != null);
  if (!delEquipo.length && observacion?.responsable_id != null) delEquipo.push({ id: observacion.responsable_id, name: observacion.responsable_nombre || "" });
  return { delEquipo, externo: limpio(observacion?.responsable_externo) };
}

export { mismo };
