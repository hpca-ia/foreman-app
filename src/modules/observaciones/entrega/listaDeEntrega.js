// LA LISTA DE ENTREGA (el punch list): reglas, sin pantalla ni base.
//
// Hernán preguntó por el punch list el 9/12/2026 y aprobó la propuesta («Sí,
// con tus propuestas»); el 16/12/2026, «Sí punch list». No es una lista nueva:
// es un recorrido más, de tipo «Entrega», que se camina al final de la obra con
// el cliente o el fiscalizador. Cada punto es una observación de obra —la foto
// de cómo estaba y la de cómo quedó, quién la arregla, su estado— y, si se
// marcó en un plano, su pin. Lo que agrega el tipo:
//  · el AVANCE: «faltan 7 de 32 · 3 esperan visto bueno», y por responsable;
//  · el PDF de la lista: la tabla con las fotos, y cada hoja de plano con sus
//    pines numerados;
//  · el cliente la ve por su enlace y da por bueno cada punto, igual que en un
//    recorrido «Con el cliente»;
//  · se CIERRA al terminar la visita: ya no recibe observaciones —las que tiene
//    se siguen resolviendo y verificando— y queda como la lista de ese día.
//
// No hay tablas nuevas: el tipo va en `obra_recorridas.tipo` y el cierre en
// `cerrada_at`, que están desde la migración 072. Va detrás de `cde.ver` o de su
// interruptor propio, `cde.punchList` (ver, más abajo, «Quién lo ve»).
//
// TIENE SU ENTRADA EN EL MENÚ, «Punch list» (Hernán, 16/12/2026: «quería decir
// que lo pongas en el menú principal… Digamos que las observaciones son
// internas o con el cliente en recorrido. Punch list tiene otro esquema
// distinto»). En la base sigue siendo lo mismo; lo que cambió es dónde se ve y
// dónde se empieza: ver, más abajo, «Dónde se ve».
//
// ESTE ARCHIVO CASI NO TRAE NADA DE AFUERA, a propósito: lo usan la pantalla de
// Observaciones y el enlace del cliente, que se cargan de entrada, y no tiene
// que arrastrar con él las reglas de los planos. Lo que va escrito en el PDF y
// en el mensaje —que sí las necesita— está en filasDeEntrega.js. Lo único que
// trae son los cinco estados de un punto (estadosDelPunto.js), que tampoco
// traen nada.
import { estadoDelPunto, vistosBuenos, leFaltaAlPunto, estaTerminado, estaPorResolver, esperaElVistoBueno, faltanYEsperanDice, tantosDice } from "./estadosDelPunto.js";

/** El tipo de recorrido que es una lista de entrega. */
export const ENTREGA = "entrega";
export const esEntrega = recorrido => recorrido?.tipo === ENTREGA;

/** Cerrada: ya no se le anotan observaciones. */
export const estaCerrada = recorrido => !!recorrido?.cerrada_at;

/** Los recorridos que le llegan al cliente por su enlace: los que se caminan con él. */
export const TIPOS_QUE_VE_EL_CLIENTE = ["cliente", ENTREGA];
export const laVeElCliente = tipo => TIPOS_QUE_VE_EL_CLIENTE.includes(tipo);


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
 * Los puntos EN EL ORDEN DE SUS NÚMEROS, que es el orden en que se anotaron (Hernán, 26/12/2026: «Poner el listado en
 * el mismo orden siempre, debería ser en su orden numérico»). Ni el apuro ni el estado mueven a nadie: el 7 va después
 * del 6, esté como esté. No toca la lista que recibe.
 */
export function enOrdenDeNumero(observaciones = []) {
  return (Array.isArray(observaciones) ? observaciones : []).filter(o => o && o.id != null).sort((a, b) => Number(a.id) - Number(b.id));
}

/**
 * Entre qué puntos está el que se mira en su ficha, para sus flechas de anterior y siguiente: entre los que se están
 * viendo, en el orden de sus números. Si el punto ya no está entre ellos (se acaba de cerrar o de cancelar y se mira
 * «lo que falta»), son sus vecinos por número: así se sigue de largo, sin tener que cerrar la ficha y abrir la otra.
 * @param visibles  los puntos que se están viendo (con el filtro puesto)
 * @param numeros   { [observacion_id]: número en la lista }
 * @param id        el del punto abierto
 * @returns { anterior, siguiente, lugar: { i, total } | null }  `lugar` es null si el punto no está entre los que se ven
 */
export function vecinosDeLaFicha(visibles = [], numeros = {}, id = null) {
  const n = o => numeros?.[o.id] ?? 1e9;
  const enOrden = [...(visibles || [])].sort((a, b) => n(a) - n(b));
  if (id == null || !enOrden.length) return { anterior: null, siguiente: null, lugar: null };
  const esta = enOrden.findIndex(o => o.id === id);
  if (esta >= 0) return { anterior: enOrden[esta - 1] || null, siguiente: enOrden[esta + 1] || null, lugar: { i: esta + 1, total: enOrden.length } };
  const antes = enOrden.filter(o => n(o) < (numeros?.[id] ?? 1e9)).length;
  return { anterior: enOrden[antes - 1] || null, siguiente: enOrden[antes] || null, lugar: null };
}

/**
 * Cuánto falta (Hernán, 25/12/2026: «dice 40 de 40, eso quiere decir que no se ha resuelto nada, lo que no es así»).
 *  · `faltan`: lo que está POR RESOLVER, que nadie marcó terminado (lo abierto, lo que está en espera de confirmación
 *    y lo que se está ejecutando);
 *  · `esperan`: lo TERMINADO que todavía no tiene los dos vistos buenos. No falta: espera el visto bueno;
 *  · `sinCerrar`: las dos cosas juntas. Hasta ese día eso era «faltan», y una lista con todo terminado decía
 *    «Faltan 40 de 40» hasta que el cliente contestara por su enlace.
 * La lista está COMPLETA cuando no queda nada sin cerrar: cada punto terminado, con nuestro visto bueno y el del
 * cliente (estadosDelPunto.js). Lo cancelado no cuenta. `conformes` y `noConformes` son lo que contestó el cliente
 * por su enlace, si todavía vale.
 * @param puntos  { [observacion_id]: { hora_ingreso } }: sin ellos no se sabe cuáles están planificados, y se cuentan todos como abiertos
 */
export function avanceDe(observaciones = [], puntos = {}) {
  // `porConfirmar` son las que están en espera de confirmación; `esperan`, otra cosa: lo terminado que espera el visto bueno.
  const a = { total: 0, abiertas: 0, porConfirmar: 0, ejecutando: 0, terminadas: 0, cerradas: 0, canceladas: 0, faltan: 0, esperan: 0, sinCerrar: 0, conformes: 0, noConformes: 0 };
  const donde = { abierta: "abiertas", confirmar: "porConfirmar", ejecutando: "ejecutando", terminada: "terminadas", cerrada: "cerradas" };
  for (const o of Array.isArray(observaciones) ? observaciones : []) {
    if (!o) continue;
    const estado = estadoDelPunto(o, (puntos || {})[o.id] || o);
    if (estado === "cancelada") { a.canceladas += 1; continue; }
    a.total += 1;
    a[donde[estado]] += 1;
    const cliente = vistosBuenos(o).cliente;
    if (cliente === "si") a.conformes += 1; else if (cliente === "no") a.noConformes += 1;
  }
  a.faltan = a.abiertas + a.porConfirmar + a.ejecutando;
  a.esperan = a.terminadas;
  a.sinCerrar = a.total - a.cerradas;
  return a;
}

/** «Faltan 7 de 32 · 3 esperan visto bueno»; con todo terminado, «Todo terminado · 32 esperan visto bueno». */
export function fraseDelAvance(avance) {
  const a = avance || {};
  if (!a.total) return "Todavía no hay nada anotado.";
  return faltanYEsperanDice(a) || (a.total === 1 ? "La única observación está cerrada." : `Las ${a.total} observaciones están cerradas.`);
}

/** «3 abiertas · 1 en espera de confirmación · 2 se están ejecutando · 2 terminadas · 25 cerradas»: solo lo que hay. */
export function detalleDelAvance(avance) {
  const a = avance || {};
  return [
    tantosDice("abierta", a.abiertas), tantosDice("confirmar", a.porConfirmar), tantosDice("ejecutando", a.ejecutando), tantosDice("terminada", a.terminadas),
    tantosDice("cerrada", a.cerradas), tantosDice("cancelada", a.canceladas),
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
    a.conformes ? `dio su visto bueno en ${a.conformes}` : "",
    a.noConformes ? `dijo «todavía no» en ${a.noConformes}` : "",
  ].filter(Boolean).join(" y ");
  return corto ? dice.charAt(0).toUpperCase() + dice.slice(1) : `El cliente ${dice}`;
}

/**
 * BORRAR LA LISTA ENTERA, PARA EMPEZAR DE NUEVO (Hernán, 22/12/2026: «quiero
 * poder borrar la lista realizada, para empezar de nuevo»). No se puede
 * deshacer: antes del botón se dice qué se lleva, con los números que la lista
 * tiene en la base en ese momento. Lo ya arreglado y lo que contestó el cliente
 * se nombran aparte: es lo que más cuesta volver a tener.
 * @param tiene   { puntos, documentos, sinPasar } (datosDeEntrega.js → loQueTieneLaLista)
 * @param avance  el de la lista (avanceDe)
 * @returns [frase]
 */
export function alBorrarLaListaDice(tiene = {}, avance = null) {
  const cuantos = n => Math.max(0, Math.round(Number(n)) || 0);
  const puntos = cuantos(tiene?.puntos), documentos = cuantos(tiene?.documentos), sinPasar = cuantos(tiene?.sinPasar);
  const a = avance || {};
  const frases = [!puntos ? "La lista no tiene puntos."
    : puntos === 1 ? "Se borra su único punto, con su fecha, su horario, su asignación, su comentario y sus fotos."
      : `Se borran sus ${puntos} puntos, con sus fechas, horarios, asignación, comentarios y fotos.`];
  const cerrados = cuantos(a.cerradas), terminados = cuantos(a.terminadas), hechos = cerrados + terminados;
  if (puntos && hechos) {
    const cuales = [cerrados ? `${cerrados} ${cerrados === 1 ? "cerrado" : "cerrados"}` : "", terminados ? `${terminados} ${terminados === 1 ? "terminado" : "terminados"}` : ""].filter(Boolean).join(" y ");
    frases.push(`Ya hay ${cuales}: ${hechos === 1 ? "se borra" : "se borran"} igual.`);
  }
  const contesto = cuantos(a.conformes) + cuantos(a.noConformes);
  if (puntos && contesto) frases.push(`El cliente ya contestó ${contesto === 1 ? "1 punto" : `${contesto} puntos`}: eso también se borra.`);
  if (documentos || sinPasar) {
    const papeles = documentos === 1 ? "su documento, con lo que NOVA leyó de él" : documentos ? `sus ${documentos} documentos, con lo que NOVA leyó de ellos` : "";
    const borrador = sinPasar === 1 ? "el punto del borrador que no pasó a la lista" : sinPasar ? `los ${sinPasar} puntos del borrador que no pasaron a la lista` : "";
    frases.push(`También ${[papeles, borrador].filter(Boolean).join(", y ")}.`);
  }
  frases.push("El cliente y los responsables dejan de verla. No se puede deshacer.");
  return frases;
}

/** Lo que se dice cuando ya se borró: «Se borró la lista del 21 dic («Opción B»), con sus 52 puntos y sus 2 documentos.» */
export function seBorroLaListaDice(fecha, borrado = {}, nombre = "") {
  const puntos = Number(borrado?.puntos) || 0, documentos = Number(borrado?.documentos) || 0;
  const con = [puntos === 1 ? "su punto" : puntos ? `sus ${puntos} puntos` : "", documentos === 1 ? "su documento" : documentos ? `sus ${documentos} documentos` : ""].filter(Boolean).join(" y ");
  return `Se borró la lista${fecha ? ` del ${fecha}` : ""}${nombre ? ` («${nombre}»)` : ""}${con ? `, con ${con}` : ""}.`;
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
 * El avance por responsable: de cada persona, cuántas observaciones tiene,
 * cuántas le faltan (están por resolver) y cuántas terminó y esperan el visto
 * bueno. La de dos personas cuenta para las dos. El contratista
 * escrito de dos maneras («Gasfitero Pérez», «gasfitero perez») es uno solo.
 * Primero, a quien más le falta; al final, lo que no tiene a nadie.
 * @returns [{ nombre, total, faltan, esperan, sinCerrar }]
 */
export function avancePorResponsable(observaciones = [], responsables = {}) {
  const grupos = new Map();
  for (const o of Array.isArray(observaciones) ? observaciones : []) {
    if (!o || o.estado === "anulada") continue;   // lo cancelado no es de nadie
    const quienes = quienesLaArreglan(o, responsables);
    for (const nombre of quienes.length ? quienes : [SIN_RESPONSABLE]) {
      const clave = llano(nombre);
      if (!grupos.has(clave)) grupos.set(clave, { nombre, total: 0, faltan: 0, esperan: 0, sinCerrar: 0 });
      const g = grupos.get(clave);
      g.total += 1;
      if (estaPorResolver(o)) g.faltan += 1;
      if (esperaElVistoBueno(o)) g.esperan += 1;
      if (leFaltaAlPunto(o)) g.sinCerrar += 1;
    }
  }
  const sinNadie = g => (g.nombre === SIN_RESPONSABLE ? 1 : 0);
  return [...grupos.values()].sort((a, b) => sinNadie(a) - sinNadie(b) || b.faltan - a.faltan || b.sinCerrar - a.sinCerrar || b.total - a.total || a.nombre.localeCompare(b.nombre, "es"));
}

/**
 * Lo que se dice de cada uno en «Por responsable»: «faltan 2 de 5 · 1 espera visto bueno»; si terminó todo lo suyo,
 * «todo terminado · 3 esperan visto bueno»; y con todo cerrado, «sus 5 están cerradas».
 * @param grupo  uno de los de avancePorResponsable
 */
export function aCadaResponsableDice(grupo) {
  const g = grupo || {};
  return faltanYEsperanDice(g, { minuscula: true }) || (g.total === 1 ? "la suya está cerrada" : `sus ${g.total || 0} están cerradas`);
}

/**
 * ¿Este punto es de esta persona? (Hernán, 23/12/2026: «la lista por responsables para poder enviar solo a cada
 * quien sus responsabilidades».) El nombre es el de «Por responsable» (avancePorResponsable): alguien del equipo, un
 * Externo como quedó escrito —sin mirar tildes ni mayúsculas— o SIN_RESPONSABLE, para los que no tienen a nadie. El
 * punto de dos personas es de las dos. El cancelado sigue siendo de quien era: así ve que ya no se hace.
 */
export function esDe(observacion, responsables = {}, nombre = "") {
  if (!observacion) return false;
  const quienes = quienesLaArreglan(observacion, responsables);
  if (nombre === SIN_RESPONSABLE) return !quienes.length;
  const clave = llano(nombre);
  return !!clave && quienes.some(q => llano(q) === clave);
}

/** Los puntos de una persona, entre los de la lista. Sin nombre, todos. */
export function losDe(observaciones = [], responsables = {}, nombre = "") {
  const todas = (Array.isArray(observaciones) ? observaciones : []).filter(Boolean);
  return nombre ? todas.filter(o => esDe(o, responsables, nombre)) : todas;
}

/** Lo que contestó el cliente de un punto: «Dio el visto bueno», «Todavía no», o nada si no contestó (o si lo que contestó ya no vale). */
export const loQueDijoElCliente = observacion => ({ si: "Dio el visto bueno", no: "Todavía no" }[vistosBuenos(observacion).cliente] || "");

/** ¿A este punto todavía le falta cerrarse? Todo lo que no está cerrado ni cancelado: lo que se mira en «Sin cerrar». */
export const leFalta = leFaltaAlPunto;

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

// ── Quién lo ve ─────────────────────────────────────────────────────────
//
// Hernán, 22/12/2026: «el punch list lo debe ver el residente como opción en
// ajustes… ¿crees que deba ver todo el CDE?». Se le recomendó que no, y eligió
// programarlo. Hasta ese día lo abría un solo interruptor, «Gestión técnica
// (CDE)», que abre todo junto: los documentos, las consultas, los materiales y
// los planos. Ahora el punch list tiene además EL SUYO, apagado para todos los
// cargos de fábrica: se le prende a quien cierra la obra sin abrirle lo demás.
//
// «Gestión técnica (CDE)» lo sigue abriendo, como siempre: alcanza con
// cualquiera de los dos. Y el «No» puesto a una persona en uno no le saca lo
// que le da el otro.

/** El interruptor que abre todo el CDE, y el que abre solo el punch list (src/lib/permisos.js). */
export const PERMISO_DEL_CDE = "cde.ver";
export const PERMISO_DEL_PUNCH_LIST = "cde.punchList";

/**
 * ¿Esta persona tiene la entrada «Punch list»?
 * @param puede  permiso => si lo tiene (src/lib/permisos.js → crearPuede)
 */
export function tieneElPunchList(puede) {
  if (typeof puede !== "function") return false;
  return !!puede(PERMISO_DEL_CDE) || !!puede(PERMISO_DEL_PUNCH_LIST);
}

// ── Dónde se ve: su entrada en el menú ──────────────────────────────────
//
// El punch list no es un tipo más de recorrido de Observaciones: tiene su
// entrada en el menú, para quien lo ve (arriba, «Quién lo ve»).
//  · En «Punch list» van solo las listas de entrega y sus puntos, y ahí se
//    empieza una.
//  · En «Observaciones», quien tiene esa entrada ve solo los recorridos
//    internos y con el cliente; de los puntos del punch list se le dice dónde
//    están. Al empezar un recorrido ya no se ofrece «Entrega», a nadie.
//  · Quien NO tiene esa entrada sigue viendo la lista en «Observaciones», como
//    un recorrido más: si no, el responsable de un punto que no tiene ninguno
//    de los dos permisos no tendría dónde subir su foto ni marcarlo resuelto.

/**
 * Qué observaciones y qué recorridos van en la pantalla que se está mirando.
 * @param punchList     se está mirando «Punch list»
 * @param conPunchList  esta persona tiene esa entrada en el menú (tieneElPunchList)
 * @param sinPin        Set con los ids de las observaciones anotadas en un plano sin pin: esas se ven solo en la
 *                      lista de su plano (Hernán, 10/12/2026), salvo los puntos de un punch list, que no pierde renglones
 * @returns { observaciones, recorridos, enSuPlano, listasAparte, puntosAparte }
 *   `enSuPlano`: las que no van acá porque se ven en la lista de su plano.
 *   `listasAparte` y `puntosAparte`: el punch list del proyecto, cuando se ve en su entrada y no acá.
 */
export function loQueVaEnCadaPantalla(observaciones = [], recorridos = [], { punchList = false, conPunchList = false, sinPin = null } = {}) {
  const todas = (Array.isArray(observaciones) ? observaciones : []).filter(Boolean);
  const todos = (Array.isArray(recorridos) ? recorridos : []).filter(Boolean);
  const esPunto = o => esDeUnaEntrega(o, todos);
  const nada = { enSuPlano: [], listasAparte: [], puntosAparte: [] };
  if (punchList) return { ...nada, observaciones: todas.filter(esPunto), recorridos: todos.filter(esEntrega) };
  const sinSuPin = o => !!sinPin && typeof sinPin.has === "function" && sinPin.has(o.id);
  const soloEnSuPlano = o => sinSuPin(o) && !esPunto(o);
  const deAca = conPunchList ? todas.filter(o => !esPunto(o)) : todas;
  return {
    observaciones: deAca.filter(o => !soloEnSuPlano(o)),
    recorridos: conPunchList ? todos.filter(r => !esEntrega(r)) : todos,
    enSuPlano: deAca.filter(soloEnSuPlano),
    listasAparte: conPunchList ? todos.filter(esEntrega) : [],
    puntosAparte: conPunchList ? todas.filter(esPunto) : [],
  };
}

/**
 * La lista que se abre al entrar al punch list de un proyecto: la más nueva que
 * sigue abierta; si están todas cerradas, la más nueva. Nunca «todas juntas»:
 * cuánto falta, el PDF, mandarla y cerrarla son de UNA lista.
 * @param recorridos  los del proyecto, del más nuevo al más viejo (observaciones.js → cargarRecorridas)
 */
export function listaQueSeAbre(recorridos = []) {
  const listas = (Array.isArray(recorridos) ? recorridos : []).filter(esEntrega);
  return listas.find(r => !estaCerrada(r)) || listas[0] || null;
}

/**
 * En «Observaciones», para quien tiene la entrada «Punch list»: qué pasa con
 * el punch list de este proyecto, que ahí no se ve.
 */
export function elPunchListDeAcaDice(puntos = []) {
  const a = avanceDe(puntos);
  if (!a.total) return "Este proyecto tiene punch list, todavía sin puntos.";
  if (!a.sinCerrar) return a.total === 1 ? "El punch list de este proyecto está completo: su punto está cerrado." : `El punch list de este proyecto está completo: sus ${a.total} puntos están cerrados.`;
  const tiene = `El punch list de este proyecto tiene ${a.total === 1 ? "1 punto" : `${a.total} puntos`}`;
  const esperan = a.esperan ? `${a.esperan === 1 ? "1 espera" : `${a.esperan} esperan`} visto bueno` : "";
  // Con todo terminado ya no falta nada por resolver: lo que queda es el visto bueno.
  if (!a.faltan) return a.total === 1 ? `${tiene}: está terminado y espera visto bueno.` : `${tiene}: están todos terminados y ${esperan}.`;
  return `${tiene}: ${a.faltan === 1 ? "falta 1" : `faltan ${a.faltan}`}${esperan ? ` y ${esperan}` : ""}.`;
}

/** Lo que dice de su punch list cada proyecto, en la lista de proyectos de «Punch list». */
export function enLaListaDeProyectosDice(avance) {
  const a = avance || {};
  if (!a.total) return "Sin puntos todavía";
  return faltanYEsperanDice(a) || (a.total === 1 ? "Completo · 1 punto" : `Completo · ${a.total} puntos`);
}

/**
 * El punch list de cada proyecto, para la lista de proyectos de «Punch list»:
 * cuántas listas tiene y cuánto le falta, sumando todas las suyas.
 * @param listas     las de todos los proyectos: [{ id, lead_id }]
 * @param puntos     los de esas listas: [{ recorrida_id, estado, resuelta_at, visible_cliente, cliente_visto_at, cliente_conforme }]
 * @param sinPuntos  los puntos no se pudieron leer: se dice que tiene lista, sin un número que sería mentira
 * @returns { [lead_id]: { listas, avance, completo, dice } }  un proyecto sin lista no está
 */
export function punchListPorProyecto(listas = [], puntos = [], { sinPuntos = false } = {}) {
  const deQuien = new Map();
  const juntos = new Map();
  for (const l of Array.isArray(listas) ? listas : []) {
    if (!l || l.id == null || l.lead_id == null) continue;
    deQuien.set(String(l.id), String(l.lead_id));
    if (!juntos.has(String(l.lead_id))) juntos.set(String(l.lead_id), { listas: 0, puntos: [] });
    juntos.get(String(l.lead_id)).listas += 1;
  }
  for (const p of Array.isArray(puntos) ? puntos : []) {
    const lead = p && p.recorrida_id != null ? deQuien.get(String(p.recorrida_id)) : undefined;
    if (lead !== undefined) juntos.get(lead).puntos.push(p);
  }
  return Object.fromEntries([...juntos].map(([lead, x]) => {
    const avance = avanceDe(sinPuntos ? [] : x.puntos);
    return [lead, { listas: x.listas, avance, completo: avance.total > 0 && !avance.sinCerrar, dice: sinPuntos ? "Tiene punch list" : enLaListaDeProyectosDice(avance) }];
  }));
}

// ── El número de «Punch list», en el menú y en el tablero ───────────────
//
// Hernán, 25/12/2026: «Veo un (1) en el dashboard de punch list… el (1) engaña: deberíamos saber cuántas están por
// resolver… todos; de ahí cada usuario puede saber cuántas le faltan». Hasta ese día el número era solo lo que esa
// persona tenía A SU CARGO: con 25 actividades sin terminar, quien tenía una veía «1» y parecía que faltaba una sola.
// Ahora son TODAS las que están por resolver —las que nadie marcó terminadas— en los proyectos que esa persona ve
// en «Punch list»: la suma de los «Faltan» de esa lista de proyectos. Cuántas son suyas se dice al lado.

/**
 * Cuántas actividades están por resolver en los punch lists que esta persona ve.
 * @param deCadaProyecto  { [lead_id]: { avance } } (punchListPorProyecto); null o undefined si no se pudo leer
 * @param proyectos       los que ve en la lista de proyectos de «Punch list»: [{ id }]
 * @returns el número, o null si no se sabe
 */
export function porResolverEnTotal(deCadaProyecto, proyectos = []) {
  if (!deCadaProyecto) return null;
  return (Array.isArray(proyectos) ? proyectos : []).reduce((t, l) => t + (Number(deCadaProyecto[l?.id]?.avance?.faltan) || 0), 0);
}

/**
 * El número que va al lado de «Punch list» en el menú: todas las que están por resolver. Si no se pudo saber,
 * las que esta persona tiene a su cargo, como antes: un número menor es mejor que ninguno. Nunca menos que las suyas.
 * @param todas  porResolverEnTotal
 * @param mias   cuántas tiene a su cargo sin terminar (repartirLasMias → puntos)
 */
export function numeroDelPunchList(todas, mias = 0) {
  const suyas = Math.max(0, Number(mias) || 0);
  return todas == null ? suyas : Math.max(Number(todas) || 0, suyas);
}

/**
 * Las observaciones que una persona tiene encima, repartidas entre las dos
 * entradas del menú: los puntos de un punch list se cuentan en «Punch list», y
 * el resto en «Observaciones». Un pendiente contado donde no se lo encuentra es
 * un pendiente que nadie resuelve. Quien no tiene «Punch list» los tiene todos
 * en Observaciones, que es donde los ve.
 * @param mias          [{ id, recorrida_id }]  (observaciones.js → misObservaciones)
 * @param idsDeListas   de los recorridos de esas observaciones, los que son listas de entrega
 * @returns { observaciones, puntos }
 */
export function repartirLasMias(mias = [], idsDeListas = [], conPunchList = false) {
  const todas = (Array.isArray(mias) ? mias : []).filter(Boolean);
  if (!conPunchList) return { observaciones: todas, puntos: [] };
  const listas = new Set((Array.isArray(idsDeListas) ? idsDeListas : []).map(String));
  const esPunto = o => o.recorrida_id != null && listas.has(String(o.recorrida_id));
  return { observaciones: todas.filter(o => !esPunto(o)), puntos: todas.filter(esPunto) };
}

/**
 * Lo que se le dice al cliente de su lista de entrega, en su enlace: cuántos
 * puntos son, cuántos ya se arreglaron y cuántos dio por buenos. Él ve solo los
 * que se le muestran: la cuenta es de esos.
 */
export function avanceParaElCliente(observaciones = []) {
  const suyas = (Array.isArray(observaciones) ? observaciones : []).filter(o => o && o.estado !== "anulada");
  const total = suyas.length;
  const arreglados = suyas.filter(estaTerminado).length;
  const conformes = suyas.filter(o => estaTerminado(o) && vistosBuenos(o).cliente === "si").length;
  // Los que esperan su visto bueno: terminados, y todavía no lo dio (o dijo que todavía no).
  const esperan = suyas.filter(o => estaTerminado(o) && ["falta", "no"].includes(vistosBuenos(o).cliente)).length;
  const cancelados = (Array.isArray(observaciones) ? observaciones : []).filter(o => o && o.estado === "anulada").length;
  if (!total) return { total, arreglados, conformes, esperan, cancelados, frase: cancelados ? (cancelados === 1 ? "1 punto cancelado" : `${cancelados} puntos cancelados`) : "" };
  const frase = [
    total === 1 ? "1 punto" : `${total} puntos`,
    arreglados === total ? (total === 1 ? "ya terminado" : "todos terminados") : `${arreglados} ${arreglados === 1 ? "terminado" : "terminados"}`,
    conformes ? `${conformes} con tu visto bueno` : "",
    esperan ? `${esperan} ${esperan === 1 ? "espera" : "esperan"} tu visto bueno` : "",
    cancelados ? `${cancelados} ${cancelados === 1 ? "cancelado" : "cancelados"}` : "",
  ].filter(Boolean).join(" · ");
  return { total, arreglados, conformes, esperan, cancelados, frase };
}
