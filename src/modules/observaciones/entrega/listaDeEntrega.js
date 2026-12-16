// LA LISTA DE ENTREGA (el punch list): reglas, sin pantalla ni base.
//
// Hernán preguntó por el punch list el 9/12/2026 y aprobó la propuesta («Sí,
// con tus propuestas»); el 16/12/2026, «Sí punch list». No es una lista nueva:
// es un recorrido más, de tipo «Entrega», que se camina al final de la obra con
// el cliente o el fiscalizador. Cada punto es una observación de obra —la foto
// de cómo estaba y la de cómo quedó, quién la arregla, su estado— y, si se
// marcó en un plano, su pin. Lo que agrega el tipo:
//  · el AVANCE: «faltan 7 de 32», y por responsable;
//  · el PDF de la lista: la tabla con las fotos, y cada hoja de plano con sus
//    pines numerados;
//  · el cliente la ve por su enlace y da por bueno cada punto, igual que en un
//    recorrido «Con el cliente»;
//  · se CIERRA al terminar la visita: ya no recibe observaciones —las que tiene
//    se siguen resolviendo y verificando— y queda como la lista de ese día.
//
// No hay tablas nuevas: el tipo va en `obra_recorridas.tipo` y el cierre en
// `cerrada_at`, que están desde la migración 072. Va detrás de `cde.ver`.
//
// ESTE ARCHIVO NO TRAE NADA DE AFUERA, a propósito: lo usan la pantalla de
// Observaciones y el enlace del cliente, que se cargan de entrada, y no tiene
// que arrastrar con él las reglas de los planos. Lo que va escrito en el PDF y
// en el mensaje —que sí las necesita— está en filasDeEntrega.js.

/** El tipo de recorrido que es una lista de entrega. */
export const ENTREGA = "entrega";
export const esEntrega = recorrido => recorrido?.tipo === ENTREGA;

/** Cerrada: ya no se le anotan observaciones. */
export const estaCerrada = recorrido => !!recorrido?.cerrada_at;

/** Los recorridos que le llegan al cliente por su enlace: los que se caminan con él. */
export const TIPOS_QUE_VE_EL_CLIENTE = ["cliente", ENTREGA];
export const laVeElCliente = tipo => TIPOS_QUE_VE_EL_CLIENTE.includes(tipo);

/** Los estados de una observación, como se leen (los mismos de observaciones.js, que acá no se puede traer: lee la base). */
export const ESTADO_DE_LA_OBSERVACION = { abierta: "Abierta", en_proceso: "En proceso", resuelta: "Resuelta", verificada: "Verificada", anulada: "Anulada" };

const sinTildes = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const llano = t => sinTildes(t).toLowerCase().replace(/\s+/g, " ").trim();

/**
 * ¿Esta observación es de una lista de entrega? Las de una lista de entrega se
 * ven siempre en su lista, también las que se anotaron en un plano sin pin: un
 * punch list al que le faltan renglones no sirve. Las demás observaciones sin
 * pin siguen viéndose solo en la lista de su plano (Hernán, 10/12/2026).
 */
export function esDeUnaEntrega(observacion, recorridos = []) {
  if (observacion?.recorrida_id == null) return false;
  return (Array.isArray(recorridos) ? recorridos : []).some(r => esEntrega(r) && String(r.id) === String(observacion.recorrida_id));
}

/**
 * El número de cada observación en su lista: en el orden en que se anotó. La
 * que se anula conserva el suyo, así el 7 de la hoja impresa sigue siendo el 7
 * de la pantalla.
 * @returns { [observacion_id]: número }
 */
export function numerosDeLaLista(observaciones = []) {
  const enOrden = (Array.isArray(observaciones) ? observaciones : []).filter(o => o && o.id != null).sort((a, b) => Number(a.id) - Number(b.id));
  return Object.fromEntries(enOrden.map((o, i) => [o.id, i + 1]));
}

/**
 * Cuánto falta. Una observación está lista cuando alguien fue a verla y quedó
 * bien (verificada): «resuelta» es que dicen que está. Lo anulado no cuenta.
 * `conformes` y `noConformes` son lo que contestó el cliente por su enlace.
 */
export function avanceDe(observaciones = []) {
  const a = { total: 0, abiertas: 0, enProceso: 0, porVerificar: 0, verificadas: 0, anuladas: 0, faltan: 0, conformes: 0, noConformes: 0 };
  for (const o of Array.isArray(observaciones) ? observaciones : []) {
    if (!o) continue;
    if (o.estado === "anulada") { a.anuladas += 1; continue; }
    a.total += 1;
    if (o.estado === "verificada") a.verificadas += 1;
    else if (o.estado === "resuelta") a.porVerificar += 1;
    else if (o.estado === "en_proceso") a.enProceso += 1;
    else a.abiertas += 1;
    if (o.cliente_visto_at) { if (o.cliente_conforme) a.conformes += 1; else a.noConformes += 1; }
  }
  a.faltan = a.total - a.verificadas;
  return a;
}

/** «Faltan 7 de 32». */
export function fraseDelAvance(avance) {
  const a = avance || {};
  if (!a.total) return "Todavía no hay nada anotado.";
  if (!a.faltan) return a.total === 1 ? "La única observación está verificada." : `Las ${a.total} observaciones están verificadas.`;
  return a.faltan === 1 ? `Falta 1 de ${a.total}` : `Faltan ${a.faltan} de ${a.total}`;
}

/** «3 abiertas · 2 en proceso · 2 por verificar · 25 verificadas»: solo lo que hay. */
export function detalleDelAvance(avance) {
  const a = avance || {};
  const parte = (n, uno, varios) => (n > 0 ? `${n} ${n === 1 ? uno : varios}` : "");
  return [
    parte(a.abiertas, "abierta", "abiertas"), parte(a.enProceso, "en proceso", "en proceso"),
    parte(a.porVerificar, "por verificar", "por verificar"), parte(a.verificadas, "verificada", "verificadas"),
    parte(a.anuladas, "anulada", "anuladas"),
  ].filter(Boolean).join(" · ");
}

/**
 * Lo que contestó el cliente de los puntos de la lista, o nada si todavía no
 * contestó ninguno. Con `corto`, sin nombrarlo: para donde ya dice «Cliente».
 */
export function loQueDijoElClienteDeLaLista(avance, { corto = false } = {}) {
  const a = avance || {};
  if (!a.conformes && !a.noConformes) return "";
  const dice = [
    a.conformes ? `dio por ${a.conformes === 1 ? "buena 1" : `buenas ${a.conformes}`}` : "",
    a.noConformes ? `dijo «todavía no» en ${a.noConformes}` : "",
  ].filter(Boolean).join(" y ");
  return corto ? dice.charAt(0).toUpperCase() + dice.slice(1) : `El cliente ${dice}`;
}

/**
 * Quiénes arreglan una observación: los del equipo y, si hay, el contratista
 * escrito por su nombre.
 * @param responsables  { [observacion_id]: [{ nombre }] } (observaciones.js → responsablesDe)
 */
export function quienesLaArreglan(observacion, responsables = {}) {
  // Como se escribió, sin los espacios de más.
  const prolijo = t => String(t || "").replace(/\s+/g, " ").trim();
  const delEquipo = ((responsables || {})[observacion?.id] || []).map(r => prolijo(r?.nombre)).filter(Boolean);
  const nombres = delEquipo.length ? delEquipo : [prolijo(observacion?.responsable_nombre)];
  const vistos = new Set();
  return [...nombres, prolijo(observacion?.responsable_externo)].filter(n => {
    if (!n || vistos.has(llano(n))) return false;
    vistos.add(llano(n));
    return true;
  });
}

export const SIN_RESPONSABLE = "Sin responsable";

/**
 * El avance por responsable: de cada persona, cuántas observaciones tiene y
 * cuántas le faltan. La de dos personas cuenta para las dos. El contratista
 * escrito de dos maneras («Gasfitero Pérez», «gasfitero perez») es uno solo.
 * Primero, a quien más le falta; al final, lo que no tiene a nadie.
 * @returns [{ nombre, total, faltan }]
 */
export function avancePorResponsable(observaciones = [], responsables = {}) {
  const grupos = new Map();
  for (const o of Array.isArray(observaciones) ? observaciones : []) {
    if (!o || o.estado === "anulada") continue;
    const quienes = quienesLaArreglan(o, responsables);
    for (const nombre of quienes.length ? quienes : [SIN_RESPONSABLE]) {
      const clave = llano(nombre);
      if (!grupos.has(clave)) grupos.set(clave, { nombre, total: 0, faltan: 0 });
      const g = grupos.get(clave);
      g.total += 1;
      if (o.estado !== "verificada") g.faltan += 1;
    }
  }
  const sinNadie = g => (g.nombre === SIN_RESPONSABLE ? 1 : 0);
  return [...grupos.values()].sort((a, b) => sinNadie(a) - sinNadie(b) || b.faltan - a.faltan || b.total - a.total || a.nombre.localeCompare(b.nombre, "es"));
}

/** Lo que contestó el cliente de un punto: «Conforme», «Todavía no», o nada si no contestó. */
export const loQueDijoElCliente = observacion => (observacion?.cliente_visto_at ? (observacion.cliente_conforme ? "Conforme" : "Todavía no") : "");

/** ¿A esta observación todavía le falta? Todo lo que no está verificado ni anulado. */
export const leFalta = observacion => !!observacion && observacion.estado !== "verificada" && observacion.estado !== "anulada";

/**
 * Dónde está marcada cada observación, para dibujarla en su hoja: su pin de la
 * revisión abierta de Observaciones; si ahí no tiene, el más nuevo. Una
 * observación general, sin pin, no tiene lugar: va solo en la tabla.
 * @param marcas  [{ id, observacion_id, documento_id, revision_id, hoja, x, y, tipo, borrada_at, ronda: { cerrada_at } }]
 * @returns [{ observacion_id, documento_id, revision_id, hoja, x, y }]
 */
export function pinesDeLaLista(marcas = []) {
  const porObservacion = new Map();
  const enLaAbierta = m => !m.ronda?.cerrada_at;
  for (const m of Array.isArray(marcas) ? marcas : []) {
    if (!m || m.observacion_id == null || m.documento_id == null || m.borrada_at || m.tipo !== "pin" || m.x == null || m.y == null) continue;
    const antes = porObservacion.get(m.observacion_id);
    const mejor = !antes || (enLaAbierta(m) && !enLaAbierta(antes)) || (enLaAbierta(m) === enLaAbierta(antes) && Number(m.id) > Number(antes.id));
    if (mejor) porObservacion.set(m.observacion_id, m);
  }
  return [...porObservacion.values()].map(m => ({
    observacion_id: m.observacion_id, documento_id: m.documento_id, revision_id: m.revision_id, hoja: Number(m.hoja) || 1, x: Number(m.x), y: Number(m.y),
  }));
}

/**
 * Las hojas de plano que van al PDF: una por cada hoja que tiene pines de la
 * lista, con los suyos. Solo de los documentos que esta persona ve, en la
 * versión en que está cada pin —una anterior, solo si su cargo las ve— y que se
 * pueda dibujar (un CAD solo no se dibuja). La observación cuyo plano no sale
 * queda igual en la tabla, con dónde está escrito.
 * @param documentos  los del proyecto (documentos/datos.js → cargarDocumentos): [{ id, codigo, titulo, revision_vigente_id, revisiones: [{ id, revision }] }]
 * @param seDibuja    (revision) → si tiene un PDF o una imagen para mostrar
 * @returns [{ documento, revision, hoja, pines }], en orden de código y de hoja
 */
export function hojasDeLaLista(pines = [], documentos = [], { verAnteriores = true, seDibuja = () => true } = {}) {
  const grupos = new Map();
  for (const p of Array.isArray(pines) ? pines : []) {
    const documento = (documentos || []).find(d => d && String(d.id) === String(p.documento_id));
    const revision = documento && (documento.revisiones || []).find(r => r && String(r.id) === String(p.revision_id));
    if (!revision) continue;
    if (!verAnteriores && String(revision.id) !== String(documento.revision_vigente_id)) continue;
    if (!seDibuja(revision)) continue;
    const clave = `${documento.id}:${revision.id}:${p.hoja}`;
    if (!grupos.has(clave)) grupos.set(clave, { documento, revision, hoja: p.hoja, pines: [] });
    grupos.get(clave).pines.push(p);
  }
  return [...grupos.values()].sort((a, b) =>
    String(a.documento.codigo || "").localeCompare(String(b.documento.codigo || ""), "es", { numeric: true })
    || Number(a.documento.id) - Number(b.documento.id) || Number(a.revision.id) - Number(b.revision.id) || a.hoja - b.hoja);
}

/**
 * Lo que se le dice al cliente de su lista de entrega, en su enlace: cuántos
 * puntos son, cuántos ya se arreglaron y cuántos dio por buenos. Él ve solo los
 * que se le muestran: la cuenta es de esos.
 */
export function avanceParaElCliente(observaciones = []) {
  const suyas = (Array.isArray(observaciones) ? observaciones : []).filter(o => o && o.estado !== "anulada");
  const total = suyas.length;
  const arreglados = suyas.filter(o => o.estado === "resuelta" || o.estado === "verificada").length;
  const conformes = suyas.filter(o => o.cliente_visto_at && o.cliente_conforme).length;
  if (!total) return { total, arreglados, conformes, frase: "" };
  const frase = [
    total === 1 ? "1 punto" : `${total} puntos`,
    arreglados === total ? (total === 1 ? "ya arreglado" : "todos arreglados") : `${arreglados} ${arreglados === 1 ? "arreglado" : "arreglados"}`,
    conformes ? `${conformes} ${conformes === 1 ? "que diste por bueno" : "que diste por buenos"}` : "",
  ].filter(Boolean).join(" · ");
  return { total, arreglados, conformes, frase };
}
