// LA APROBACIÓN DE MATERIALES (submittals): reglas, sin pantalla ni base.
//
// Hernán, 17/12/2026: «siguiente tema de el prompt CDE?» —el 4: «Aprobación de
// materiales (submittals): ficha técnica o muestra ligada a un rubro, ciclo
// técnico (aprobado, con observaciones, rechazado, reenviar) y luego, si
// corresponde, la aprobación del cliente con el mecanismo actual»—. El 20/12,
// a qué programar primero, contestó «Las d[os]»: esta es la primera parte.
//
// El número, los estados y quién firma los fija la base (migración 519). Acá
// está lo que se calcula al mirar —si está vencido, quién lo tiene, qué
// contestó el cliente, qué puede hacer cada uno— y cómo se dice cada cosa.
//
// LA CANTIDAD FINAL NO ES LA DEL PRESUPUESTO (Hernán, 17/12/2026: «la del
// presupuesto no es siempre la final, esta es la final y que se ejecuta, el
// presupuesto siempre es referencial»). La final la escribe una persona; la
// del presupuesto se lee del rubro y va al lado, como referencia. Ninguna pisa
// a la otra, y acá no se estima ni se reparte nada: lo único que se suma son
// las cantidades del presupuesto de los rubros del material, y solo cuando
// llevan la misma unidad.

import { pelado } from "../../lib/buscarRubros.js";
import { hoyEn, diasEntre, diasHabilesDespues, esFecha, fechaCorta, fechaYHora, plazoDe as plazoDeConsulta, comoLlegoLaRespuesta as comoLlegoLaDeConsulta,
  POR_DONDE, MEDIOS, aQuienDe, porQueNoSube, TOPE_DE_ARCHIVO_MB, esImagen } from "../consultas/reglas.js";
import { medidaDice } from "./plano/medicion.js";

// Las fechas, por dónde llegó algo, a quién y los archivos se dicen igual que en Consultas.
export { hoyEn, esFecha, fechaCorta, fechaYHora, MEDIOS, aQuienDe, porQueNoSube, TOPE_DE_ARCHIVO_MB, esImagen };

const texto = t => String(t ?? "").trim();
const mismo = (a, b) => a != null && b != null && String(a) === String(b);
const diaDe = momento => (momento ? hoyEn(new Date(momento)) : "");
// « el 17 dic», o nada si no hay fecha: una frase no termina en «el».
const elDia = (cuando, hoy) => { const d = diaDe(cuando); return d ? ` el ${fechaCorta(d, hoy)}` : ""; };

// ── Los estados y las cuatro respuestas ──

/** «Vencido» no está: es uno en revisión con la fecha pasada, y se calcula al mirar. */
export const ESTADOS = {
  por_presentar:              { dice: "Por presentar" },
  en_revision:                { dice: "En revisión" },
  aprobado:                   { dice: "Aprobado" },
  aprobado_con_observaciones: { dice: "Aprobado con observaciones" },
  para_reenviar:              { dice: "Para reenviar" },
  rechazado:                  { dice: "Rechazado" },
  anulado:                    { dice: "Anulado" },
};
export const estadoDice = e => ESTADOS[e]?.dice || String(e || "—");

/**
 * Las cuatro respuestas de quien revisa (Hernán, prompt del CDE: «aprobado,
 * con observaciones, rechazado, reenviar»). `pide`: lo que hay que escribir;
 * en «Aprobado» el texto no es obligatorio.
 */
export const RESPUESTAS = {
  aprobado:                   { dice: "Aprobado", quiere: "Va tal como se presentó.", pide: "", tono: "bien" },
  aprobado_con_observaciones: { dice: "Aprobado con observaciones", quiere: "Va, respetando lo que se anote.", pide: "Las observaciones", tono: "bien" },
  reenviar:                   { dice: "Reenviar", quiere: "Falta algo o hay que corregir: se presenta de nuevo.", pide: "Qué hay que corregir o completar", tono: "ojo" },
  rechazado:                  { dice: "Rechazado", quiere: "Ese material no va.", pide: "Por qué se rechaza", tono: "mal" },
};
export const respuestaDice = r => RESPUESTAS[r]?.dice || "";
export const estaAprobado = material => material?.estado === "aprobado" || material?.estado === "aprobado_con_observaciones";

/** «1ª presentación», «2ª presentación». */
export const presentacionDice = n => `${Number(n) || 1}ª presentación`;

// ── La fecha ──

/** La fecha se propone a 5 días hábiles, y se puede cambiar. (Consultas usa 3.) */
export const DIAS_PARA_REVISAR = 5;
export const fechaPropuesta = hoy => diasHabilesDespues(hoy, DIAS_PARA_REVISAR);

/**
 * Cómo viene el plazo de un material. Solo uno en revisión puede estar vencido.
 * @returns { vencida, dias, dice, tono: "" | "pronto" | "vencida" }
 */
export function plazoDe(material, hoy) {
  const r = plazoDeConsulta({ fecha_limite: material?.fecha_limite, estado: material?.estado === "en_revision" ? "abierta" : "otro" }, hoy);
  return r.vencida ? { ...r, dice: r.dice.replace(/^Vencida/, "Vencido") } : r;
}

/** Cuándo llegó la respuesta de una presentación y si llegó a tiempo. @returns null o { dia, tarde, dice } */
export const comoLlegoLaRespuesta = presentacion =>
  comoLlegoLaDeConsulta({ respondida_at: presentacion?.respuesta_at, fecha_limite: presentacion?.fecha_limite });

// ── El cliente ──

// Un momento, en número, para comparar. Sin fecha, cero.
const instante = t => { const n = t ? new Date(t).getTime() : 0; return Number.isFinite(n) ? n : 0; };
/**
 * Cuándo entró un pedido al registro. `created_at` lo pone la base y
 * `pedida_at` el aparato de quien pidió: para comparar con una presentación
 * —que fecha la base— vale el primero, y así un reloj atrasado no cambia nada.
 */
const entroEl = f => instante(f?.created_at || f?.pedida_at);
/**
 * Los pedidos de un punto, en el orden en que ENTRARON al registro: por su
 * número, que lo da la base. La hora del pedido (`pedida_at`) la pone el
 * aparato de quien pidió: con un reloj adelantado, un pedido viejo pasaría por
 * el último, y lo que el cliente contestó entonces se contaría como de ahora.
 */
const enOrdenDePedido = (a, b) => (Number(a.id) || 0) - (Number(b.id) || 0) || entroEl(a) - entroEl(b);

/**
 * Qué pasa con la aprobación del cliente, leyendo el registro que FOREMAN ya
 * lleva (`aprobaciones_cliente`). Del material solo sale CON QUÉ PUNTO del
 * checklist se le pidió; lo que contestó está en ese registro, y el último
 * pedido de ese punto es el que vale.
 *
 * El mismo punto sirve para una presentación y para la que sigue. Por eso de
 * él cuentan solo los pedidos hechos DESPUÉS de presentar la que está en
 * vigencia: lo que el cliente contestó antes era por otra, y nunca se le
 * cuenta a esta.
 *
 * @param filas  las de `aprobaciones_cliente` (alcanza con las de ese punto)
 * @returns null si el cliente no lo aprueba ·
 *   { estado: "todavia_no" }   primero va la revisión técnica
 *   { estado: "falta_pedir" }  ya tiene la aprobación técnica y nadie se lo pidió (o el pedido se retiró)
 *   { estado: "pendiente", pedida_at, vence_el }
 *   { estado: "aprobado" | "observado", cuando, nota }
 */
export function clienteDe(material, filas = []) {
  if (!material?.con_cliente || material.estado === "anulado") return null;
  if (!estaAprobado(material)) return { estado: "todavia_no" };
  if (!material.aprobacion_task_id) return { estado: "falta_pedir" };
  const desde = instante(material.presentado_at);
  const suyas = (Array.isArray(filas) ? filas : []).filter(f => f && mismo(f.task_id, material.aprobacion_task_id) && entroEl(f) >= desde).sort(enOrdenDePedido);
  const f = suyas[suyas.length - 1];
  // Se anotó el punto pero el registro no trae nada de esta presentación (no se pudo leer, o no entró): sigue esperando.
  if (!f) return { estado: "pendiente", pedida_at: null, vence_el: null };
  if (f.respuesta === "aprobado" || f.respuesta === "observado") return { estado: f.respuesta, cuando: f.respuesta_at || null, nota: texto(f.respuesta_nota), pedida_at: f.pedida_at || null };
  if (f.retirada_at) return { estado: "falta_pedir", retirado: true };
  return { estado: "pendiente", pedida_at: f.pedida_at || null, vence_el: f.vence_el ? String(f.vence_el).slice(0, 10) : null };
}

/**
 * Lo que el cliente contestó sobre una presentación ANTERIOR.
 *
 * Al presentar de nuevo, el material deja de apuntar al punto del checklist con
 * que se le pidió; la presentación lo conserva. Ese mismo punto se puede volver
 * a usar para la presentación que sigue, así que de él valen los pedidos hechos
 * DESPUÉS de presentar esta y ANTES de que se presentara la siguiente: el
 * último de esos es el de esta.
 *
 * @param siguiente  la presentación que vino después (por su `created_at`)
 * @param filas      las de `aprobaciones_cliente`
 * @returns null si por esa presentación no se le pidió ·
 *   { estado: "aprobado" | "observado", cuando, nota, pedida_at } ·
 *   { estado: "sin_respuesta", pedida_at }  se le pidió y no llegó a contestar
 */
export function clienteDeLaPresentacion(presentacion, siguiente, filas = []) {
  const p = presentacion || {};
  if (!p.aprobacion_task_id) return null;
  const desde = instante(p.created_at);
  const hasta = siguiente?.created_at ? instante(siguiente.created_at) : Infinity;
  const suyas = (Array.isArray(filas) ? filas : []).filter(f => f && mismo(f.task_id, p.aprobacion_task_id) && entroEl(f) >= desde && entroEl(f) < hasta).sort(enOrdenDePedido);
  const f = suyas[suyas.length - 1];
  if (!f) return null;
  if (f.respuesta === "aprobado" || f.respuesta === "observado") return { estado: f.respuesta, cuando: f.respuesta_at || null, nota: texto(f.respuesta_nota), pedida_at: f.pedida_at || null };
  return { estado: "sin_respuesta", pedida_at: f.pedida_at || null };
}

/** Cómo se dice, en una línea, lo que el cliente contestó sobre una presentación anterior. "" si no se le pidió. */
export function clienteDeAntesDice(c) {
  if (!c) return "";
  const cuando = c.cuando ? ` el ${fechaYHora(c.cuando)}` : "";
  if (c.estado === "aprobado") return `El cliente la aprobó${cuando}${c.nota ? `: «${c.nota}»` : "."}`;
  if (c.estado === "observado") return `El cliente la observó${cuando}${c.nota ? `: «${c.nota}»` : "."}`;
  return `Se le pidió al cliente${c.pedida_at ? ` el ${fechaYHora(c.pedida_at)}` : ""} y no llegó a contestar: el pedido se retiró.`;
}

/** El título del punto del checklist con que se le pide al cliente aprobar un material. */
export const tituloDelPedido = material => `Aprobar material ${texto(material?.codigo)} · ${texto(material?.nombre)}`;

/** Lo que se le propone escribirle al cliente: qué se presentó. La persona lo corrige antes de pedir. */
export function descripcionParaElCliente(presentacion) {
  const p = presentacion || {};
  return [texto(p.marca) && `Marca: ${texto(p.marca)}.`, texto(p.modelo) && `Modelo: ${texto(p.modelo)}.`,
    p.muestra && (texto(p.muestra_donde) ? `Hay una muestra para verla: ${texto(p.muestra_donde)}.` : "Hay una muestra física para verla.")].filter(Boolean).join(" ");
}

// ── Cómo está, en una palabra ──

/**
 * Lo que dice la lista. «Aprobado», en verde, quiere decir que tiene TODAS las
 * aprobaciones que le tocan: la técnica y, si corresponde, la del cliente.
 * @param cliente  lo que devuelve clienteDe. Sin él, a uno que también aprueba el cliente todavía le falta.
 * @returns { id, dice, tono: "bien" | "ojo" | "mal" | "espera" | "nada", vencido }
 */
export function situacionDe(material, cliente = null, hoy = "") {
  const e = material?.estado;
  if (e === "anulado") return { id: "anulado", dice: "Anulado", tono: "nada", vencido: false };
  if (e === "por_presentar") return { id: "por_presentar", dice: "Por presentar", tono: "nada", vencido: false };
  if (e === "en_revision") return { id: "en_revision", dice: "En revisión", tono: "espera", vencido: !!hoy && plazoDe(material, hoy).vencida };
  if (e === "para_reenviar") return { id: "para_reenviar", dice: "Para reenviar", tono: "ojo", vencido: false };
  if (e === "rechazado") return { id: "rechazado", dice: "Rechazado", tono: "mal", vencido: false };
  if (!estaAprobado(material)) return { id: "otro", dice: estadoDice(e), tono: "nada", vencido: false };
  // Si también lo aprueba el cliente y acá no llegó qué contestó, se toma lo prudente: todavía falta. Nunca verde de más.
  const c = cliente ?? (material.con_cliente ? clienteDe(material, []) : null);
  if (c?.estado === "falta_pedir") return { id: "falta_pedir", dice: "Falta pedirle al cliente", tono: "ojo", vencido: false };
  if (c?.estado === "pendiente") return { id: "espera_al_cliente", dice: "Espera al cliente", tono: "espera", vencido: !!hoy && !!c.vence_el && diasEntre(hoy, c.vence_el) < 0 };
  if (c?.estado === "observado") return { id: "observado", dice: "Lo observó el cliente", tono: "ojo", vencido: false };
  return { id: "aprobado", dice: e === "aprobado_con_observaciones" ? "Aprobado con observaciones" : "Aprobado", tono: "bien", vencido: false };
}

// ── Quién lo tiene ──

/**
 * A quién espera el material.
 * @returns { quien: "revisor" | "presento" | "anoto" | "cliente" | "", id, nombre, nota }
 */
export function quienLoTiene(material, cliente = null) {
  const m = material || {};
  const presento = { quien: "presento", id: m.presento_id ?? m.creado_por ?? null, nombre: texto(m.presento_nombre) || texto(m.creado_nombre) };
  if (m.estado === "por_presentar") return { quien: "anoto", id: m.creado_por ?? null, nombre: texto(m.creado_nombre), nota: "falta presentarlo" };
  if (m.estado === "en_revision") return { quien: "revisor", id: m.revisor_id ?? null, nombre: texto(m.revisor_nombre), nota: "lo está revisando" };
  if (m.estado === "para_reenviar") return { ...presento, nota: "hay que presentarlo de nuevo" };
  if (estaAprobado(m)) {
    if (cliente?.estado === "falta_pedir") return { ...presento, nota: "falta pedirle la aprobación al cliente" };
    if (cliente?.estado === "pendiente") return { quien: "cliente", id: null, nombre: "El cliente", nota: "tiene el pedido de aprobación" };
    if (cliente?.estado === "observado") return { ...presento, nota: "el cliente lo observó: hay que presentarlo de nuevo o volver a pedírselo" };
  }
  return { quien: "", id: null, nombre: "", nota: "" };
}

/** Lo mismo, dicho para quien mira: a él se le habla de vos. @returns { nombre, nota, yo } */
export function loTieneDice(material, usuarioId, cliente = null) {
  const t = quienLoTiene(material, cliente);
  const yo = t.quien !== "cliente" && mismo(t.id, usuarioId);
  if (!yo) return { nombre: t.nombre, nota: t.nota, yo: false };
  const nota = t.quien === "revisor" ? "te toca revisarlo" : t.quien === "anoto" ? "te falta presentarlo"
    : cliente?.estado === "falta_pedir" ? "te falta pedirle la aprobación al cliente"
    : cliente?.estado === "observado" ? "el cliente lo observó: te toca presentarlo de nuevo o volver a pedírselo"
    : "te toca presentarlo de nuevo";
  return { nombre: "Vos", nota, yo: true };
}

/**
 * ¿Este material espera algo de esta persona? Es lo que cuenta el número del
 * menú: los que le toca revisar y los que le devolvieron para reenviar. No
 * mira al cliente: el menú no carga el registro de aprobaciones.
 */
export const loTengoYo = (material, usuarioId) =>
  (material?.estado === "en_revision" && mismo(material.revisor_id, usuarioId)) || (material?.estado === "para_reenviar" && mismo(material.presento_id, usuarioId));
export const losQueMeEsperan = (materiales = [], usuarioId) => materiales.filter(m => loTengoYo(m, usuarioId));
export const esMio = (material, usuarioId) => mismo(material?.creado_por, usuarioId) || mismo(material?.presento_id, usuarioId) || mismo(material?.revisor_id, usuarioId);
export const teEsperanDice = n => (n > 0 ? (n === 1 ? "1 material te espera" : `${n} materiales te esperan`) : "");

// ── La lista ──

export const FICHAS = [
  { id: "todos", dice: "Todos" },
  { id: "en_revision", dice: "En revisión" },
  { id: "para_reenviar", dice: "Para reenviar" },
  { id: "cliente", dice: "Esperan al cliente" },
  { id: "aprobados", dice: "Aprobados" },
  { id: "por_presentar", dice: "Por presentar" },
];

/** En qué ficha cae un material. Uno que observó el cliente vuelve a «para reenviar». */
export function fichaDe(material, cliente = null) {
  const s = situacionDe(material, cliente).id;
  if (s === "en_revision" || s === "por_presentar" || s === "para_reenviar") return s;
  if (s === "observado") return "para_reenviar";
  if (s === "falta_pedir" || s === "espera_al_cliente") return "cliente";
  if (s === "aprobado") return "aprobados";
  return s; // rechazado y anulado: solo en «Todos»
}

/**
 * Cuántos hay en cada ficha. Los anulados no cuentan en «Todos»: quedan en la
 * lista para que no parezca que falta un número.
 * @param clientes  { [material_id]: lo que devuelve clienteDe }
 */
export function cuentaDeFichas(materiales = [], clientes = {}, hoy = "") {
  const cuenta = { todos: 0, en_revision: 0, para_reenviar: 0, cliente: 0, aprobados: 0, por_presentar: 0, vencidos: 0, rechazados: 0, anulados: 0 };
  for (const m of materiales) {
    if (m.estado === "anulado") { cuenta.anulados++; continue; }
    cuenta.todos++;
    const f = fichaDe(m, clientes[m.id] ?? null);
    if (f === "rechazado") cuenta.rechazados++;
    else if (cuenta[f] != null) cuenta[f]++;
    if (m.estado === "en_revision" && hoy && plazoDe(m, hoy).vencida) cuenta.vencidos++;
  }
  return cuenta;
}

/** Las cuentas de cada proyecto, para la primera pantalla: { [lead_id]: cuentaDeFichas }. */
export function cuentaPorProyecto(materiales = [], clientes = {}, hoy = "") {
  const porLead = {};
  for (const m of materiales) (porLead[m.lead_id] = porLead[m.lead_id] || []).push(m);
  return Object.fromEntries(Object.entries(porLead).map(([id, lista]) => [id, cuentaDeFichas(lista, clientes, hoy)]));
}

/**
 * @param presentaciones  { [material_id]: la presentación en vigencia }: se busca también por marca, modelo y proveedor
 * @param rubros          { [material_id]: [rubro] }: y por el número o el nombre del rubro
 */
export function filtrarMateriales(materiales = [], { ficha = "todos", soloMios = false, usuarioId = null, busca = "", clientes = {}, presentaciones = {}, rubros = {} } = {}) {
  const palabras = pelado(busca).split(" ").filter(Boolean);
  return materiales.filter(m => {
    if (ficha !== "todos" && fichaDe(m, clientes[m.id] ?? null) !== ficha) return false;
    if (soloMios && !esMio(m, usuarioId)) return false;
    if (!palabras.length) return true;
    const p = presentaciones[m.id] || {};
    const donde = pelado([m.codigo, m.nombre, m.revisor_nombre, m.presento_nombre, p.marca, p.modelo, p.proveedor_nombre,
      ...(rubros[m.id] || []).flatMap(r => [r.rubro_numero, r.rubro_nombre])].filter(Boolean).join(" "));
    return palabras.every(x => donde.includes(x));
  });
}

const ORDEN_DE_LA_LISTA = ["en_revision", "para_reenviar", "observado", "falta_pedir", "espera_al_cliente", "aprobado", "rechazado", "por_presentar", "otro", "anulado"];

/**
 * Primero lo que espera algo: en revisión —lo que vence antes, arriba—, para
 * reenviar, lo del cliente; después lo aprobado, lo rechazado y lo que falta
 * presentar. Los anulados, al final. Adentro de cada grupo, el más nuevo arriba.
 * @param clientes  { [material_id]: clienteDe }
 */
export function enOrden(materiales = [], clientes = {}) {
  const grupo = m => { const i = ORDEN_DE_LA_LISTA.indexOf(situacionDe(m, clientes[m.id] ?? null).id); return i < 0 ? ORDEN_DE_LA_LISTA.length : i; };
  return [...materiales].sort((a, b) => grupo(a) - grupo(b)
    || (a.estado === "en_revision" && b.estado === "en_revision" ? String(a.fecha_limite || "9").localeCompare(String(b.fecha_limite || "9")) : 0)
    || Number(b.numero) - Number(a.numero));
}

/**
 * La columna «quién lo tiene» de la lista: a quién espera y, debajo, el plazo
 * o lo que pasó. A quien mira se le habla de vos.
 * @param equipo  ids de quienes son del equipo: de quien no lo es se dice «externo»
 * @returns { nombre, nota, yo, tono: "" | "pronto" | "vencida" }
 */
export function quienYCuandoDice(material, { cliente = null, usuarioId = null, hoy = "" } = {}) {
  const m = material || {};
  const h = hoy || hoyEn();
  const tiene = loTieneDice(m, usuarioId, cliente);
  if (m.estado === "anulado") return { nombre: "—", nota: `anulado${elDia(m.anulado_at, h)}`, yo: false, tono: "" };
  if (m.estado === "por_presentar") return { nombre: tiene.yo ? "Vos" : "Sin presentar", nota: tiene.yo ? "te falta presentarlo" : "falta presentarlo", yo: tiene.yo, tono: "" };
  if (m.estado === "en_revision") {
    const plazo = plazoDe(m, h);
    const cuando = plazo.vencida ? plazo.dice.toLowerCase() : plazo.tono ? plazo.dice.toLowerCase() : `para el ${fechaCorta(m.fecha_limite, h)}`;
    return { nombre: tiene.nombre || "—", nota: [m.revisor_id == null ? "externo" : "", cuando].filter(Boolean).join(" · "), yo: tiene.yo, tono: plazo.tono };
  }
  if (m.estado === "rechazado") return { nombre: texto(m.revisor_nombre) || "—", nota: `lo rechazó${elDia(m.respondido_at, h)}`, yo: false, tono: "" };
  if (m.estado === "para_reenviar") return { nombre: tiene.nombre || "—", nota: tiene.yo ? "te toca presentarlo de nuevo" : "hay que presentarlo de nuevo", yo: tiene.yo, tono: "" };
  // Aprobado por quien lo revisa: lo que falte es del cliente.
  if (cliente?.estado === "pendiente") {
    const vencido = !!cliente.vence_el && diasEntre(h, cliente.vence_el) < 0;
    return { nombre: "El cliente", nota: cliente.vence_el ? (vencido ? `tenía hasta el ${fechaCorta(cliente.vence_el, h)}` : `tiene hasta el ${fechaCorta(cliente.vence_el, h)}`) : "todavía no contestó", yo: false, tono: vencido ? "vencida" : "" };
  }
  if (cliente?.estado === "falta_pedir" || cliente?.estado === "observado") return { nombre: tiene.nombre || "—", nota: tiene.nota, yo: tiene.yo, tono: "" };
  const aprobo = `lo aprobó${elDia(m.respondido_at, h)}`;
  const elCliente = elDia(cliente?.cuando, h);
  return { nombre: texto(m.revisor_nombre) || "—", nota: cliente?.estado === "aprobado" ? `y el cliente${elCliente ? `,${elCliente}` : ""}` : aprobo, yo: false, tono: "" };
}

/**
 * El renglón chico de la lista: de qué rubro es, qué se presentó y en qué va.
 * @param presentacion  la que está en vigencia (alcanza con marca, modelo, numero, respuesta_texto)
 * @param rubros        las filas de `material_rubros` de ese material
 * @returns [texto]: los pedazos, para unirlos con « · »
 */
export function detalleDice(material, { presentacion = null, rubros = [], cliente = null } = {}) {
  const m = material || {}, p = presentacion || {};
  const r = rubros || [];
  const deQue = !r.length ? "sin rubro" : r.length === 1 ? [texto(r[0].rubro_numero), texto(r[0].rubro_nombre)].filter(Boolean).join(" ") : rubrosDice(r.map(x => x.rubro_numero));
  const partes = [deQue, [texto(p.marca), texto(p.modelo)].filter(Boolean).join(" ")];
  if (Number(m.presentacion_numero) > 1 && m.estado !== "anulado") partes.push(presentacionDice(m.presentacion_numero));
  if ((m.estado === "para_reenviar" || m.estado === "rechazado" || m.estado === "aprobado_con_observaciones") && texto(p.respuesta_texto)) {
    const dicho = texto(p.respuesta_texto).replace(/\s+/g, " ");
    partes.push(`«${dicho.length > 90 ? `${dicho.slice(0, 88).trimEnd()}…` : dicho}»`);
  }
  if (cliente?.estado === "observado" && cliente.nota) partes.push(`el cliente: «${cliente.nota.length > 90 ? `${cliente.nota.slice(0, 88).trimEnd()}…` : cliente.nota}»`);
  if (estaAprobado(m) && (!cliente || cliente.estado === "aprobado")) partes.push(m.con_cliente ? "revisión técnica y cliente" : "solo revisión técnica");
  if (m.estado === "anulado" && texto(m.anulado_motivo)) partes.push(texto(m.anulado_motivo));
  return partes.filter(Boolean);
}

// ── La cantidad final y la del presupuesto ──

/**
 * Un número como se escribe acá: «25,6», «1.250,5». Hasta cuatro decimales —los
 * que guarda la base—, sin ceros de más: lo que se escribió se lee igual, sin
 * redondear («0,125» no pasa a ser «0,13»).
 */
export function numeroDice(n) {
  const v = Number(n);
  if (n == null || n === "" || !Number.isFinite(v)) return "";
  const [entero, decimal = ""] = (Math.round(Math.abs(v) * 10000) / 10000).toFixed(4).split(".");
  const fino = decimal.replace(/0+$/, "");
  return `${v < 0 ? "−" : ""}${entero.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}${fino ? `,${fino}` : ""}`;
}

/** «25,6 m²». Sin número, nada. */
export const cantidadDice = (n, unidad) => (numeroDice(n) ? `${numeroDice(n)}${texto(unidad) ? ` ${texto(unidad)}` : ""}` : "");

// Los miles, bien agrupados: de una a tres cifras y después de a tres. «1.2.3» no es un número.
const sonMiles = grupos => /^\d{1,3}$/.test(grupos[0]) && grupos.slice(1).every(g => /^\d{3}$/.test(g));

/**
 * La cantidad que escribió una persona, como se escribe un número en el resto
 * de FOREMAN (la calculadora, los casilleros del presupuesto):
 *
 *   · UN SOLO punto o UNA SOLA coma es el decimal: «25,6» y «25.6» son lo
 *     mismo, y «1.250» y «1,250» son uno y un cuarto —una cantidad con tres
 *     decimales existe: 2,375 m³—. Mil doscientos cincuenta se escribe «1250».
 *   · Con los dos, o con el mismo repetido, es un número con sus miles:
 *     «1.250,5», «1,250.5», «1.234.567».
 *   · Va SOLO el número: «12,5 m2» no se lee —el 2 de la unidad no se le pega
 *     a la cantidad—, y «1 250» o «12 x 3» tampoco. No se adivina.
 *
 * La pantalla muestra al lado lo que se entendió.
 * @returns el número, mayor que cero, o null
 */
export function cantidadDeTexto(t) {
  const s = String(t ?? "").trim(); // «12,» es un 12 a medio escribir: el decimal, todavía sin cifras
  if (!/^[.,]?\d[\d.,]*$/.test(s)) return null;
  const puntos = s.split(".").length - 1, comas = s.split(",").length - 1;
  let limpio;
  if (puntos && comas) {
    const decimal = s.lastIndexOf(".") > s.lastIndexOf(",") ? "." : ",";
    if ((decimal === "." ? puntos : comas) > 1) return null;
    const [entero, resto] = s.split(decimal);
    if (!sonMiles(entero.split(decimal === "." ? "," : "."))) return null;
    limpio = `${entero.replace(/[.,]/g, "")}.${resto}`;
  } else if (puntos > 1 || comas > 1) {
    if (!sonMiles(s.split(puntos ? "." : ","))) return null;
    limpio = s.replace(/[.,]/g, "");
  } else {
    limpio = s.replace(",", ".");
  }
  const n = Math.round(Number(limpio) * 10000) / 10000;
  return Number.isFinite(n) && n > 0 && n < 1e10 ? n : null;
}

/** ¿Lo escrito en «¿Cuánto?» no es una cantidad? Vacío no cuenta: vacío es «sin cantidad final». */
export const noEsCantidad = f => !!texto(f?.cantidad) && cantidadDeTexto(f.cantidad) == null;

/** ¿Es la misma unidad? «m2» y «m²» lo son; «M2» también. No adivina más que eso. */
export const unidadPelada = u => texto(u).toLowerCase().replace(/²/g, "2").replace(/³/g, "3").replace(/[.\s]/g, "");
export const mismaUnidad = (a, b) => !!unidadPelada(a) && unidadPelada(a) === unidadPelada(b);

/**
 * LA REFERENCIA: lo que dice el presupuesto de los rubros de un material. Se
 * lee del rubro tal como está hoy; si el rubro ya no está en el presupuesto,
 * queda su nombre y no hay cantidad.
 *
 * Se suma SOLO lo que lleva la misma unidad. Es la cantidad del rubro, no del
 * material: si dos materiales comparten un rubro, los dos muestran la misma.
 *
 * @param rubrosDelMaterial  filas de `material_rubros`
 * @param rubrosDeLaObra     filas de `obra_rubros` (id, numero, descripcion, unidad, cantidad)
 * @returns { rubros: [{ id, numero, nombre, unidad, cantidad, esta }], sumas: [{ unidad, cantidad, numeros }] }
 */
export function referenciaDe(rubrosDelMaterial = [], rubrosDeLaObra = []) {
  const porId = new Map((rubrosDeLaObra || []).map(r => [String(r.id), r]));
  const rubros = (rubrosDelMaterial || []).map(x => {
    const r = porId.get(String(x.obra_rubro_id));
    const cantidad = r && r.cantidad != null && r.cantidad !== "" && Number.isFinite(Number(r.cantidad)) ? Number(r.cantidad) : null;
    return {
      id: x.obra_rubro_id, esta: !!r,
      numero: texto(r?.numero ?? x.rubro_numero), nombre: texto(r?.descripcion ?? x.rubro_nombre),
      unidad: texto(r?.unidad ?? x.rubro_unidad), cantidad,
    };
  });
  const sumas = [];
  for (const r of rubros) {
    if (r.cantidad == null || !r.unidad) continue;
    const s = sumas.find(x => mismaUnidad(x.unidad, r.unidad));
    if (s) { s.cantidad = Math.round((s.cantidad + r.cantidad) * 10000) / 10000; s.numeros.push(r.numero); }
    else sumas.push({ unidad: r.unidad, cantidad: r.cantidad, numeros: [r.numero] });
  }
  return { rubros, sumas };
}

/** «rubro 8.01» · «rubros 8.03 y 8.05» · «rubros 8.01, 8.03 y 8.05». */
export function rubrosDice(numeros = []) {
  const n = numeros.map(texto).filter(Boolean);
  if (!n.length) return "";
  if (n.length === 1) return `rubro ${n[0]}`;
  return `rubros ${n.slice(0, -1).join(", ")} y ${n[n.length - 1]}`;
}

/**
 * La final contra la referencia, cuando se pueden comparar: el presupuesto
 * trae UNA sola unidad y es la misma de la cantidad final. Si no, no se
 * compara nada: no se le pone al lado un número que nadie dio.
 * @returns "" o «la final es 1,6 m² más» · «… menos» · «igual a la del presupuesto»
 */
export function diferenciaDice(material, referencia) {
  const f = laFinalDe(material);
  const sumas = referencia?.sumas || [];
  // Lo medido en el plano con marcas todavía sin medir es una suma a medias: no se compara.
  if (f.cantidad == null || (f.origen === "plano" && f.plano.sinMedir > 0) || sumas.length !== 1 || !mismaUnidad(sumas[0].unidad, f.unidad)) return "";
  const d = Math.round((f.cantidad - sumas[0].cantidad) * 10000) / 10000;
  if (d === 0) return "igual a la del presupuesto";
  return `la final es ${cantidadDice(Math.abs(d), f.unidad)} ${d > 0 ? "más" : "menos"}`;
}

/** De dónde salió la cantidad final. Hoy, a mano; el plano y Revit llegan con las entregas que siguen. */
export const ORIGENES = { mano: "a mano", plano: "del plano", revit: "de Revit" };
export function origenDice(material) {
  if (material?.cantidad_final == null) return "";
  const de = ORIGENES[material.cantidad_origen] || "";
  if (material.cantidad_origen !== "mano") return de;
  return texto(material.cantidad_nombre) ? `${de} · la escribió ${texto(material.cantidad_nombre)}` : de;
}

// ── La final: escrita a mano o medida en el plano ──

/**
 * LA CANTIDAD FINAL de un material, la que se ejecuta, sale de uno de dos
 * lados (Hernán, 17/12/2026: «sale del pdf... sale de revit o sale de un
 * ingreso manual?? o las 3»):
 *   · ESCRITA A MANO (`cantidad_final`, migración 519), o
 *   · MEDIDA EN EL PLANO (`medido`, migración 528): la suma de todo lo marcado
 *     de ese material, en todas sus hojas.
 * Con una sola, es esa. Con las dos, la que una persona eligió
 * (`cantidad_vale`), y la otra queda a la vista; mientras nadie elija sigue
 * valiendo la que ya estaba, y eso lo anota la base al aparecer la segunda.
 * Ninguna pisa a la otra, y ninguna toca el presupuesto.
 *
 * Lo medido con marcas todavía sin medir —una hoja sin escala, una pared sin
 * alto— es una suma a medias: `plano.sinMedir` dice cuántas faltan.
 * @returns { origen: "" | "mano" | "plano", cantidad, unidad, mano, plano, hayDos }
 *   `mano`: null o { cantidad, unidad } · `plano`: null o { cantidad, unidad, sinMedir }
 */
export function laFinalDe(m) {
  const n = v => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
  const mano = n(m?.cantidad_final) != null ? { cantidad: n(m.cantidad_final), unidad: texto(m.cantidad_unidad) } : null;
  const plano = n(m?.medido) != null ? { cantidad: n(m.medido), unidad: texto(m.medido_unidad), sinMedir: Math.max(0, Math.trunc(n(m.medido_sin_medir) || 0)) } : null;
  const origen = mano && plano ? (m.cantidad_vale === "plano" ? "plano" : "mano") : plano ? "plano" : mano ? "mano" : "";
  const vale = origen === "plano" ? plano : origen === "mano" ? mano : null;
  return { origen, cantidad: vale ? vale.cantidad : null, unidad: vale ? vale.unidad : "", mano, plano, hayDos: !!mano && !!plano };
}

/** «falta medir 1 marca» · «faltan medir 3 marcas». Sin ninguna, nada. */
export const faltanMedirDice = n => (!(n > 0) ? "" : n === 1 ? "falta medir 1 marca" : `faltan medir ${n} marcas`);

/** Lo que le falta a la final para estar completa: «faltan medir 2 marcas», si es la medida en el plano y hay marcas sin medir. */
export const aMediasDice = m => { const f = laFinalDe(m); return f.origen === "plano" ? faltanMedirDice(f.plano.sinMedir) : ""; };

/** Marcado en el plano pero todavía sin ninguna medida (a la hoja le falta la escala, o a la pared su alto): «marcado en el plano · falta medir 1 marca». */
export function soloMarcadoDice(m) {
  const n = Math.max(0, Math.trunc(Number(m?.medido_sin_medir) || 0));
  return laFinalDe(m).plano || !n ? "" : `marcado en el plano · ${faltanMedirDice(n)}`;
}

/** La final, dicha: «25,6 m²» si es la escrita a mano —como se escribió—; «4,80 m²» si es la medida, siempre con dos decimales. */
export function finalDice(m) {
  const f = laFinalDe(m);
  return f.origen === "plano" ? medidaDice(f.cantidad, f.unidad) : f.origen === "mano" ? cantidadDice(f.cantidad, f.unidad) : "";
}

/** De dónde sale la final: «medida en el plano · faltan medir 2 marcas» · «a mano · la escribió Ana». */
export function deDondeSaleDice(m) {
  const f = laFinalDe(m);
  if (f.origen === "plano") return ["medida en el plano", faltanMedirDice(f.plano.sinMedir)].filter(Boolean).join(" · ");
  return f.origen === "mano" ? origenDice(m) : "";
}

/** Cuando hay las dos, la que NO vale: «escrita a mano: 25,6 m²» · «medida en el plano: 19,65 m²». Queda a la vista. */
export function laOtraDice(m) {
  const f = laFinalDe(m);
  if (!f.hayDos) return "";
  return f.origen === "plano" ? `escrita a mano: ${cantidadDice(f.mano.cantidad, f.mano.unidad)}`
    : [`medida en el plano: ${medidaDice(f.plano.cantidad, f.plano.unidad)}`, faltanMedirDice(f.plano.sinMedir)].filter(Boolean).join(" · ");
}

/** La cantidad final, como la tiene el formulario: lo escrito, la unidad y la nota. */
export function cantidadDelMaterial(material = {}, unidadPropuesta = "") {
  return {
    cantidad: material.cantidad_final == null ? "" : numeroDice(material.cantidad_final).replace(/\./g, ""),
    unidad: texto(material.cantidad_unidad) || texto(unidadPropuesta),
    nota: texto(material.cantidad_nota),
  };
}

/** Lo que se guarda: sin número no va nada. @returns { cantidad, unidad, nota } */
export function cantidadParaGuardar(f = {}) {
  const cantidad = cantidadDeTexto(f.cantidad);
  return cantidad == null ? { cantidad: null, unidad: null, nota: null } : { cantidad, unidad: texto(f.unidad).slice(0, 20) || null, nota: texto(f.nota).slice(0, 500) || null };
}

/** Se escribió de dónde sale y falta el número: la nota es de la cantidad, y sola no se guarda. */
export const notaSinCantidad = (f = {}) => !texto(f.cantidad) && !!texto(f.nota);

/**
 * ¿Lo escrito es distinto de lo guardado? Con número y sin unidad todavía no
 * se guarda. Y si lo escrito no es una cantidad, no se guarda NI SE QUITA
 * nada: un error de tipeo no borra la que estaba. Se quita solo dejándola vacía.
 */
export function cambioLaCantidad(material = {}, f = {}) {
  if (noEsCantidad(f)) return false;
  const g = cantidadParaGuardar(f);
  if (g.cantidad != null && !g.unidad) return false;
  const guardada = material.cantidad_final == null ? null : Number(material.cantidad_final);
  return guardada !== g.cantidad || (texto(material.cantidad_unidad) || null) !== g.unidad || (texto(material.cantidad_nota) || null) !== g.nota;
}

// ── Lo que se presentó y lo que se respondió ──

/** Lo presentado, en pares para mostrar: [[etiqueta, valor]]. */
export function loPresentado(p = {}) {
  return [
    ["Marca", texto(p.marca)],
    ["Modelo", texto(p.modelo)],
    ["Proveedor", texto(p.proveedor_nombre)],
    ["Muestra", p.muestra ? (texto(p.muestra_donde) ? `Hay una muestra física: ${texto(p.muestra_donde)}` : "Hay una muestra física") : ""],
  ].filter(([, v]) => v);
}

/**
 * Quién dio la respuesta, por dónde y quién la anotó: «Arq. Paz · Estudio Paz,
 * por WhatsApp. La anotó Hernán Cueva.» Escrita acá, solo el nombre.
 */
export function firmaDeLaRespuesta(p = {}) {
  const quien = [texto(p.respuesta_de_nombre), texto(p.respuesta_de_empresa)].filter(Boolean).join(" · ") || "—";
  if (!p.respuesta_por_donde || p.respuesta_por_donde === "foreman") return quien;
  const anoto = texto(p.respuesta_anotada_nombre);
  return `${quien}, ${POR_DONDE[p.respuesta_por_donde]?.dice || "por otro medio"}.${anoto ? ` La anotó ${anoto}.` : ""}`;
}

/** Los archivos de una presentación, separados: los que se presentaron y los de la respuesta. */
export function archivosDe(presentacion, archivos = []) {
  const suyos = (archivos || []).filter(a => mismo(a.presentacion_id, presentacion?.id));
  return { presentados: suyos.filter(a => !a.de_la_respuesta), deLaRespuesta: suyos.filter(a => a.de_la_respuesta) };
}

// ── La historia ──

const deLaHistoria = t => { try { const j = JSON.parse(t); return j && typeof j === "object" ? j : null; } catch { return null; } };
const cantidadDeLaHistoria = t => {
  const j = deLaHistoria(t);
  if (!j || j.cantidad == null) return "";
  return j.origen === "plano" ? medidaDice(j.cantidad, j.unidad) : cantidadDice(j.cantidad, j.unidad);
};

/** Una línea de la historia, dicha. */
export function movimientoDice(m = {}, hoy = "") {
  const de = texto(m.de), a = texto(m.a), detalle = texto(m.detalle);
  switch (m.que) {
    case "creado": return "anotó el material";
    case "nombre": return `cambió el nombre: «${de}» → «${a}»`;
    case "rubros": return !de ? `le puso ${a.includes(",") ? "los rubros" : "el rubro"} ${a}` : !a ? `le quitó ${de.includes(",") ? "los rubros" : "el rubro"} (${de})` : `cambió los rubros: de ${de} a ${a}`;
    case "presentado": {
      const [n, fecha] = detalle.split("|");
      const cual = Number(n) > 1 ? `lo presentó de nuevo (${presentacionDice(n)})` : "lo presentó";
      return `${cual}${a ? `: lo revisa ${a}` : ""}${fecha ? `, para el ${fechaCorta(fecha, hoy)}` : ""}`;
    }
    case "respuesta": {
      const [quien, por] = detalle.split("|");
      const que = respuestaDice(a) || a;
      return !por || por === "foreman" ? `respondió: ${que}` : `anotó la respuesta de ${quien || "quien lo revisa"}, ${POR_DONDE[por]?.dice || "por otro medio"}: ${que}`;
    }
    case "revisor": return `cambió quién lo revisa: de ${de || "—"} a ${a || "—"}`;
    case "fecha": return `cambió la fecha: del ${fechaCorta(de, hoy)} al ${fechaCorta(a, hoy)}`;
    case "con_cliente": return a === "si" ? "marcó que también lo aprueba el cliente" : "marcó que no hace falta la aprobación del cliente";
    case "pedido_al_cliente": return `le pidió la aprobación al cliente${detalle ? `, hasta el ${fechaCorta(detalle, hoy)}` : ""}`;
    case "cantidad": {
      const antes = cantidadDeLaHistoria(de), ahora = cantidadDeLaHistoria(a);
      // Había dos —la escrita a mano y la medida en el plano— y eligió cuál es la final (migración 528).
      if (/^Vale la /.test(detalle)) {
        const cual = deLaHistoria(a)?.origen === "plano" ? "la medida en el plano" : "la escrita a mano";
        return `eligió cuál es la cantidad final: ${cual}${ahora ? `, ${ahora}` : ""}${antes ? ` (la otra, ${antes}, queda a la vista)` : ""}`;
      }
      if (!ahora) return `quitó la cantidad final${antes ? ` (era ${antes})` : ""}`;
      return antes ? `cambió la cantidad final: de ${antes} a ${ahora}` : `anotó la cantidad final: ${ahora}`;
    }
    case "medido": {
      // Se aplicó una versión nueva del plano y con ella cambió lo medido (migración 529). El detalle: «rev. de antes|rev. nueva|código del plano».
      const [deRev, aRev, ...resto] = detalle.split("|");
      const plano = resto.join("|");
      const antes = cantidadDeLaHistoria(de), ahora = cantidadDeLaHistoria(a);
      const cual = `aplicó la rev. ${aRev || "nueva"}${plano ? ` del plano ${plano}` : ""}${deRev ? ` (estaba marcado sobre la rev. ${deRev})` : ""}`;
      return `${cual}: lo medido ${antes && ahora ? `pasó de ${antes} a ${ahora}` : ahora ? `quedó en ${ahora}` : antes ? `quedó sin medida (era ${antes})` : "no cambió"}`;
    }
    case "anulado": return `anuló el material${detalle ? `: ${detalle}` : ""}`;
    case "aviso": return `le avisó por correo a ${a || "quien lo revisa"}`;
    default: return texto(m.que);
  }
}

// ── Anotar y presentar: el formulario ──

/** Lo que se escribe al anotar un material y al presentarlo. Queda en el aparato hasta que se envía. */
export const BORRADOR_VACIO = {
  leadId: "", nombre: "", rubros: [], conCliente: false,
  marca: "", modelo: "", proveedorId: "", proveedorNombre: "", muestra: false, muestraDonde: "", nota: "",
  para: "", paraNombre: "", paraEmpresa: "", fecha: "", fechaTocada: false, avisar: false,
};
export const claveDelBorrador = usuarioId => `foreman-material-nuevo-${usuarioId ?? "x"}`;
export const claveDeLaPresentacion = (materialId, usuarioId) => `foreman-material-${materialId}-presentar-${usuarioId ?? "x"}`;

/** Lo guardado en el aparato, con la forma de hoy: lo que no se entiende se descarta. */
export function borradorLimpio(b) {
  const x = b && typeof b === "object" ? b : {};
  const t = (v, tope) => String(v ?? "").slice(0, tope);
  return {
    leadId: t(x.leadId, 20), nombre: t(x.nombre, 200),
    rubros: Array.isArray(x.rubros) ? [...new Set(x.rubros.map(String).filter(r => /^\d+$/.test(r)))].slice(0, 60) : [],
    conCliente: !!x.conCliente,
    marca: t(x.marca, 200), modelo: t(x.modelo, 200), proveedorId: /^\d+$/.test(String(x.proveedorId ?? "")) ? String(x.proveedorId) : "", proveedorNombre: t(x.proveedorNombre, 200),
    muestra: !!x.muestra, muestraDonde: t(x.muestraDonde, 300), nota: t(x.nota, 6000),
    para: /^(u:\d+|x:\d+|otra)$/.test(String(x.para ?? "")) ? String(x.para) : "", paraNombre: t(x.paraNombre, 200), paraEmpresa: t(x.paraEmpresa, 200),
    fecha: esFecha(x.fecha) ? x.fecha : "", fechaTocada: !!x.fechaTocada && esFecha(x.fecha), avisar: !!x.avisar,
  };
}
/** ¿Hay algo escrito que valga la pena guardar? El proyecto solo no cuenta: se pone solo. Los rubros elegidos, sí. */
export const hayBorrador = b => !!b && !!(texto(b.nombre) || texto(b.marca) || texto(b.modelo) || texto(b.nota) || texto(b.proveedorNombre) || (Array.isArray(b.rubros) && b.rubros.length));
/** ¿Se escribió algo de la presentación? Con eso el formulario sabe que se quiere presentar ya. */
export const hayPresentacion = b => !!b && !!(texto(b.marca) || texto(b.modelo) || texto(b.nota) || texto(b.proveedorNombre) || b.proveedorId || b.muestra || b.para);

/**
 * ¿Lo que se está por presentar es distinto de lo que se propuso al abrirlo?
 * Si no se cambió nada, descartarlo no pierde nada y no hace falta preguntar.
 * @param b     lo que está en pantalla
 * @param base  lo que se propuso al abrirlo (borradorDesde)
 */
export function tocoLaPresentacion(b, base) {
  if (!b || !base) return false;
  const escritos = ["marca", "modelo", "proveedorId", "proveedorNombre", "muestraDonde", "nota", "para", "paraNombre", "paraEmpresa"];
  return escritos.some(c => texto(b[c]) !== texto(base[c])) || !!b.muestra !== !!base.muestra || !!b.avisar !== !!base.avisar || (!!b.fechaTocada && b.fecha !== base.fecha);
}

/** Por qué no se puede anotar el material, o "" si ya se puede: alcanza con el proyecto y el nombre. */
export function porQueNoSeAnota(b = {}) {
  if (!texto(b.leadId)) return "Falta elegir el proyecto.";
  if (!texto(b.nombre)) return "Falta el nombre del material.";
  return "";
}

/** Por qué no se puede presentar, o "": hace falta quién lo revisa y para cuándo. */
export function porQueNoSePresenta(b = {}, opciones = {}) {
  const q = aQuienDe(b, opciones);
  if (!texto(b.para)) return "Falta quién lo revisa.";
  if (!q.nombre) return b.para === "otra" ? "Falta el nombre de quien lo revisa." : "Esa persona ya no está en la lista: elegí de nuevo quién lo revisa.";
  if (!esFecha(b.fecha)) return "Falta para cuándo se necesita la respuesta.";
  return "";
}

/** Lo que conviene saber antes de presentar. No frena nada. */
export function avisosAlPresentar(b = {}, { archivos = 0, hoy = "" } = {}) {
  const avisos = [];
  if (!archivos && !texto(b.marca) && !texto(b.modelo) && !texto(b.nota) && !b.muestra) avisos.push("Va sin ficha, sin fotos y sin marca: quien lo revisa solo va a ver el nombre.");
  if (esFecha(b.fecha) && hoy && diasEntre(hoy, b.fecha) < 0) avisos.push("Esa fecha ya pasó: va a nacer vencido.");
  return avisos;
}

/**
 * El correo al que se le puede avisar que hay un material para revisar: el de
 * quien lo revisa, si es del equipo y lo tiene en su ficha. A uno mismo no se
 * le ofrece: quien presenta un material que revisa él ya lo sabe.
 * @param aQuien lo que devuelve aQuienDe
 */
export function correoDelAviso(aQuien, usuarioId) {
  const u = aQuien?.usuario;
  if (!u || String(u.id) === String(usuarioId ?? "")) return "";
  return texto(u.email);
}

/** Lo que va a la base al presentar. @param aQuien lo que devuelve aQuienDe */
export function paraPresentar(b = {}, aQuien = {}) {
  const porNombre = !aQuien.responsableId && !aQuien.accesoId;
  const conProveedor = /^\d+$/.test(String(b.proveedorId ?? ""));
  return {
    fecha: b.fecha,
    revisorId: aQuien.responsableId ?? null, accesoId: aQuien.accesoId ?? null,
    revisorNombre: porNombre ? aQuien.nombre || null : null, revisorEmpresa: porNombre ? aQuien.empresa || null : null,
    marca: texto(b.marca) || null, modelo: texto(b.modelo) || null,
    proveedorId: conProveedor ? Number(b.proveedorId) : null, proveedorNombre: conProveedor ? null : texto(b.proveedorNombre) || null,
    muestra: !!b.muestra, muestraDonde: b.muestra ? texto(b.muestraDonde) || null : null, nota: texto(b.nota) || null,
  };
}

/**
 * Al presentar DE NUEVO se parte de lo que se presentó antes —casi siempre
 * cambia una cosa sola— y de quien lo revisaba.
 */
export function borradorDesde(material = {}, presentacion = {}, hoy = "") {
  return {
    ...BORRADOR_VACIO, leadId: String(material.lead_id ?? ""), nombre: texto(material.nombre), conCliente: !!material.con_cliente,
    marca: texto(presentacion.marca), modelo: texto(presentacion.modelo),
    proveedorId: presentacion.proveedor_id != null ? String(presentacion.proveedor_id) : "", proveedorNombre: presentacion.proveedor_id != null ? "" : texto(presentacion.proveedor_nombre),
    muestra: !!presentacion.muestra, muestraDonde: texto(presentacion.muestra_donde), nota: "",
    para: material.revisor_id != null ? `u:${material.revisor_id}` : material.acceso_id != null ? `x:${material.acceso_id}` : texto(material.revisor_nombre) ? "otra" : "",
    paraNombre: material.revisor_id == null && material.acceso_id == null ? texto(material.revisor_nombre) : "",
    paraEmpresa: material.revisor_id == null && material.acceso_id == null ? texto(material.revisor_empresa) : "",
    fecha: hoy ? fechaPropuesta(hoy) : "", fechaTocada: false, avisar: false,
  };
}

// ── Responder ──

export const LO_ESCRITO_VACIO = { respuesta: "", texto: "", porDonde: "", deNombre: "", deEmpresa: "" };
export const claveDeLoEscrito = (materialId, usuarioId) => `foreman-material-${materialId}-${usuarioId ?? "x"}`;

export function loEscritoLimpio(x) {
  const e = x && typeof x === "object" ? x : {};
  return {
    respuesta: RESPUESTAS[e.respuesta] ? e.respuesta : "", texto: String(e.texto ?? "").slice(0, 6000),
    porDonde: MEDIOS.some(m => m.id === e.porDonde) ? e.porDonde : "", deNombre: String(e.deNombre ?? "").slice(0, 200), deEmpresa: String(e.deEmpresa ?? "").slice(0, 200),
  };
}

/**
 * Lo que se estaba respondiendo vale para UNA presentación: se guarda diciendo
 * de cuál es (`de`). Si la que está en vigencia es otra —se presentó de nuevo—,
 * la respuesta elegida NO pasa: nadie aprueba ni rechaza con un toque lo que no
 * vio. Lo escrito no se pierde: queda el texto, y se avisa (`deOtra`).
 * @param guardado        lo que había en el aparato, o lo que se tenía en pantalla, con su `de`
 * @param presentacionId  la presentación en vigencia
 * @returns { escrito, deOtra }
 */
export function loEscritoPara(guardado, presentacionId) {
  const e = loEscritoLimpio(guardado);
  const de = guardado && typeof guardado === "object" ? guardado.de : null;
  if (mismo(de, presentacionId)) return { escrito: e, deOtra: false };
  return { escrito: { ...LO_ESCRITO_VACIO, texto: e.texto }, deOtra: !!texto(e.texto) };
}
/** ¿Hay algo de la respuesta que valga la pena guardar en el aparato? */
export const hayAlgoEscrito = e => !!e && !!(e.respuesta || texto(e.texto));

/** ¿Se anota lo que dijo otro? Sí, salvo que quien escribe sea quien lo revisa. */
export const seAnotaDeOtro = (material, usuarioId) => !mismo(material?.revisor_id, usuarioId);

/** Por qué no se puede guardar la respuesta, o "". */
export function porQueNoSeResponde(e = {}, { material = null, usuarioId = null } = {}) {
  if (!RESPUESTAS[e.respuesta]) return "Falta elegir la respuesta.";
  if (e.respuesta !== "aprobado" && !texto(e.texto)) return `Falta escribir: ${RESPUESTAS[e.respuesta].pide.toLowerCase()}.`;
  if (seAnotaDeOtro(material, usuarioId) && !MEDIOS.some(m => m.id === e.porDonde)) return "Falta por dónde llegó la respuesta.";
  return "";
}

/** Lo que va a la base al responder. Si la anota otro y no dice quién la dio, fue quien lo revisa. */
export function paraResponder(e = {}, { material = null, usuarioId = null } = {}) {
  const deOtro = seAnotaDeOtro(material, usuarioId);
  return {
    respuesta: e.respuesta, texto: texto(e.texto) || null,
    porDonde: deOtro ? e.porDonde : "foreman",
    deNombre: deOtro ? texto(e.deNombre) || null : null, deEmpresa: deOtro ? texto(e.deEmpresa) || null : null,
  };
}

// ── Quién puede qué ──

/** ¿Ya se le pidió al cliente, por la presentación que sea? Desde ahí, que él lo aprueba no se saca: lo que contestó no se deja de lado destildando. */
export const seLePidioAlCliente = (presentaciones = []) => (Array.isArray(presentaciones) ? presentaciones : []).some(p => !!p?.pedido_al_cliente_at);

/**
 * Lo que esta persona puede hacer con un material. La base firma y cuida los
 * estados; quién puede cada cosa lo cuida la pantalla, como en el resto del CDE:
 *
 *   · Anotar, presentar y escribir la cantidad final: cualquiera que entra al proyecto.
 *   · Responder: quien lo revisa. Los demás del proyecto anotan la respuesta
 *     que llegó por otro lado.
 *   · Presentar de nuevo, pedirle al cliente, la fecha, quién revisa, los
 *     rubros y anular: quien lo anotó o lo presentó, o quien edita el proyecto.
 *   · Quien lo revisa entra a SU material aunque no entre al proyecto.
 *
 * @param nivel           "editar" | "ver" | null: cómo entra esta persona al proyecto
 * @param cliente         lo que devuelve clienteDe
 * @param presentacion    la que está en vigencia
 * @param presentaciones  todas las del material: si por alguna ya se le pidió al cliente, que él lo aprueba no se cambia
 */
export function quePuedeHacer(material, { usuarioId = null, nivel = null, cliente = null, presentacion = null, presentaciones = [] } = {}) {
  const nada = { ver: false, soyRevisor: false, esPropio: false, presentar: false, presentarDeNuevo: false, responder: false, cambiarFecha: false, cambiarRevisor: false,
    rubros: false, conCliente: false, renombrar: false, pedirAlCliente: false, cantidad: false, adjuntarALaPresentacion: false, adjuntarALaRespuesta: false, anular: false };
  if (!material) return nada;
  const e = material.estado;
  const soyRevisor = mismo(material.revisor_id, usuarioId);
  const esPropio = mismo(material.creado_por, usuarioId) || mismo(material.presento_id, usuarioId);
  if (!nivel && !soyRevisor && !esPropio) return nada;
  const manda = esPropio || nivel === "editar";
  const vivo = e !== "anulado";
  const delProyecto = !!nivel || esPropio;
  return {
    ...nada, ver: true, soyRevisor, esPropio,
    presentar: delProyecto && e === "por_presentar",
    presentarDeNuevo: manda && vivo && e !== "por_presentar",
    responder: e === "en_revision" && (soyRevisor || delProyecto),
    cambiarFecha: manda && e === "en_revision",
    cambiarRevisor: manda && e === "en_revision",
    rubros: manda && vivo,
    conCliente: manda && vivo && !material.aprobacion_task_id && !seLePidioAlCliente(presentaciones),
    renombrar: manda && e === "por_presentar",
    pedirAlCliente: manda && !!material.con_cliente && estaAprobado(material) && (cliente?.estado === "falta_pedir" || cliente?.estado === "observado"),
    cantidad: delProyecto && vivo,
    adjuntarALaPresentacion: e === "en_revision" && (mismo(material.presento_id, usuarioId) || nivel === "editar"),
    adjuntarALaRespuesta: vivo && !!presentacion?.respuesta && mismo(presentacion.respuesta_anotada_por, usuarioId) && mismo(presentacion.id, material.presentacion_id),
    anular: manda && vivo,
  };
}

// ── Los archivos ──

/** La carpeta con que se ven en los archivos del proyecto. */
export const CARPETA = "Materiales";
/** La carpeta de un material en el depósito. */
export const carpetaDe = material => `materiales/${material.lead_id}/${material.id}/`;

/** Dónde se guarda un archivo: en la carpeta de su material, con la hora adelante para que no se pisen. */
export function rutaDelArchivo(material, nombre, ahora = Date.now(), orden = 0) {
  const limpio = String(nombre || "archivo").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.-]/g, "_").replace(/_+/g, "_").slice(-70) || "archivo";
  return `${carpetaDe(material)}${ahora}${orden ? `-${orden}` : ""}-${limpio}`;
}

/** Lo que dice el archivo en los archivos del proyecto: de qué material y de qué presentación es. */
export const descripcionDelArchivo = (material, numero, deLaRespuesta = false) =>
  `${texto(material?.codigo)} · ${presentacionDice(numero)}${deLaRespuesta ? " · respuesta" : ""}`;

// ── La constancia y la lista, para el PDF ──

// «60×60» no puede quedar «6060» en el nombre del archivo, ni «1/2» quedar «12»: el signo pasa a ser una equis y la barra, un guion.
const limpioParaArchivo = t => texto(t).replace(/×/g, "x").replace(/[/\\]+/g, "-").replace(/[^\p{L}\p{N} ._-]/gu, "").replace(/\s+/g, " ").trim();

/**
 * La constancia de un material, armada: lo que va escrito en el PDF. Sale solo
 * de lo que quedó guardado: cada presentación con lo que se presentó y lo que
 * se respondió, en orden; lo que contestó el cliente; y la cantidad final con
 * la del presupuesto al lado, como referencia.
 *
 * @param cliente       lo que devuelve clienteDe: lo del cliente sobre la presentación vigente
 * @param aprobaciones  las filas de `aprobaciones_cliente`: con ellas sale lo que contestó sobre las anteriores
 * @returns { archivo, titulo, datos: [[etiqueta, valor]], bloques: [{ titulo, firma, texto, archivos, tono }], pie }
 */
export function constanciaDeMaterial({ material, rubros = [], presentaciones = [], archivos = [], referencia = null, cliente = null, aprobaciones = [], proyecto = "", hoy = "" }) {
  const m = material;
  const h = hoy || hoyEn();
  const s = situacionDe(m, cliente, h);
  const ref = referencia || referenciaDe(rubros, []);
  const nombres = lista => lista.map(a => texto(a.nombre)).filter(Boolean);
  const estado = m.estado === "anulado" ? `Anulado el ${fechaYHora(m.anulado_at)}${m.anulado_nombre ? `, por ${m.anulado_nombre}` : ""}: ${texto(m.anulado_motivo)}`
    : s.vencido && m.estado === "en_revision" ? `En revisión · ${plazoDe(m, h).dice.toLowerCase()}` : s.dice;
  const dicenLosRubros = ref.rubros.map(r => [r.numero, r.nombre].filter(Boolean).join(" · ")).filter(Boolean);
  const laReferencia = ref.sumas.map(x => `${cantidadDice(x.cantidad, x.unidad)} (${rubrosDice(x.numeros)})`).join(" · ");
  const bloques = [];
  const enOrdenDeNumero = [...presentaciones].sort((a, b) => Number(a.numero) - Number(b.numero));
  for (const [i, p] of enOrdenDeNumero.entries()) {
    const suyos = archivosDe(p, archivos);
    bloques.push({
      titulo: presentacionDice(p.numero), tono: "",
      firma: [texto(p.presentado_nombre), fechaYHora(p.created_at)].filter(Boolean).join(" · "),
      texto: [...loPresentado(p).map(([k, v]) => `${k}: ${v}`), texto(p.nota),
        [texto(p.revisor_nombre) && `Lo revisa: ${[texto(p.revisor_nombre), texto(p.revisor_empresa)].filter(Boolean).join(" · ")}`, p.fecha_limite && `para el ${fechaCorta(p.fecha_limite)}`].filter(Boolean).join(", ")].filter(Boolean).join("\n"),
      archivos: nombres(suyos.presentados),
    });
    if (p.respuesta) {
      const llego = comoLlegoLaRespuesta(p);
      bloques.push({
        titulo: `Respuesta: ${respuestaDice(p.respuesta)}`, tono: RESPUESTAS[p.respuesta]?.tono || "",
        firma: `${firmaDeLaRespuesta(p)}${firmaDeLaRespuesta(p).endsWith(".") ? "" : " ·"} ${fechaYHora(p.respuesta_at)}${llego ? ` · ${llego.dice}` : ""}`.trim(),
        texto: texto(p.respuesta_texto), archivos: nombres(suyos.deLaRespuesta),
      });
    } else if (p.reemplazada_at) {
      bloques.push({ titulo: "Sin respuesta", tono: "", firma: "", texto: "Se presentó de nuevo antes de que llegara la respuesta.", archivos: [] });
    }
    // Lo del cliente sobre la vigente va arriba, en los datos; acá, lo que contestó sobre las anteriores.
    const siguiente = enOrdenDeNumero[i + 1];
    const deAntes = siguiente ? clienteDeLaPresentacion(p, siguiente, aprobaciones) : null;
    if (deAntes) bloques.push({ titulo: "El cliente", tono: deAntes.estado === "aprobado" ? "bien" : deAntes.estado === "observado" ? "ojo" : "", firma: "", texto: clienteDeAntesDice(deAntes), archivos: [] });
  }
  const delCliente = !cliente || cliente.estado === "todavia_no" ? (m.con_cliente ? "También lo aprueba el cliente: se le pide después de la aprobación técnica" : "")
    : cliente.estado === "falta_pedir" ? "Falta pedirle la aprobación"
    : cliente.estado === "pendiente" ? `Se le pidió${cliente.pedida_at ? ` el ${fechaYHora(cliente.pedida_at)}` : ""}${cliente.vence_el ? `, hasta el ${fechaCorta(cliente.vence_el)}` : ""}: todavía no contestó`
    : cliente.estado === "aprobado" ? `Lo aprobó${cliente.cuando ? ` el ${fechaYHora(cliente.cuando)}` : ""}${cliente.nota ? `: ${cliente.nota}` : ""}`
    : `Lo observó${cliente.cuando ? ` el ${fechaYHora(cliente.cuando)}` : ""}${cliente.nota ? `: ${cliente.nota}` : ""}`;
  return {
    archivo: `${m.codigo} - ${limpioParaArchivo(m.nombre).slice(0, 60) || "material"}.pdf`,
    titulo: `Material ${m.codigo}`,
    datos: [
      ["Proyecto", proyecto],
      ["Material", texto(m.nombre)],
      ["Rubros", dicenLosRubros.join("\n")],
      ["Estado", estado],
      ["Cliente", delCliente],
      ["Cantidad final", finalDice(m) ? [finalDice(m), deDondeSaleDice(m), laFinalDe(m).origen === "mano" ? texto(m.cantidad_nota) : ""].filter(Boolean).join(" · ") : ""],
      ["La otra cantidad", laOtraDice(m) ? `${laOtraDice(m)} · queda a la vista: no es la que vale` : ""],
      ["Presupuesto", laReferencia ? `${laReferencia} · es una referencia${diferenciaDice(m, ref) ? `: ${diferenciaDice(m, ref)}` : ""}` : ""],
      ["Lo anotó", [texto(m.creado_nombre), fechaYHora(m.created_at)].filter(Boolean).join(" · ")],
    ].filter(([, v]) => texto(v)),
    bloques,
    pie: "Esta constancia dice lo que quedó registrado en FOREMAN. La cantidad final es la que se ejecuta; la del presupuesto es una referencia.",
  };
}

/**
 * La lista de materiales de un proyecto, para el PDF de la reunión de obra.
 * @param clientes        { [material_id]: clienteDe }
 * @param presentaciones  { [material_id]: la presentación en vigencia }
 * @param rubros          { [material_id]: [filas de material_rubros] }
 * @returns { archivo, titulo, subtitulo, columnas, filas, resumen, pie }
 */
export function listaDeMateriales({ materiales = [], clientes = {}, presentaciones = {}, rubros = {}, proyecto = "", hoy = "" }) {
  const h = hoy || hoyEn();
  const cuenta = cuentaDeFichas(materiales, clientes, h);
  const filas = enOrden(materiales, clientes).map(m => {
    const p = presentaciones[m.id] || {};
    const s = situacionDe(m, clientes[m.id] ?? null, h);
    const plazo = m.estado === "en_revision" ? plazoDe(m, h) : null;
    return [
      m.codigo,
      [texto(m.nombre), [texto(p.marca), texto(p.modelo)].filter(Boolean).join(" · ")].filter(Boolean).join("\n"),
      (rubros[m.id] || []).map(r => texto(r.rubro_numero)).filter(Boolean).join(", "),
      m.estado === "por_presentar" || m.estado === "anulado" ? "" : [texto(m.revisor_nombre), plazo ? (plazo.vencida ? plazo.dice : `para el ${fechaCorta(m.fecha_limite, h)}`) : ""].filter(Boolean).join("\n"),
      s.dice + (Number(m.presentacion_numero) > 1 && m.estado !== "anulado" ? `\n${presentacionDice(m.presentacion_numero)}` : ""),
      [finalDice(m), aMediasDice(m)].filter(Boolean).join("\n"),
    ];
  });
  const partes = [[cuenta.en_revision, "en revisión"], [cuenta.vencidos, cuenta.vencidos === 1 ? "vencido" : "vencidos"], [cuenta.para_reenviar, "para reenviar"], [cuenta.cliente, cuenta.cliente === 1 ? "espera al cliente" : "esperan al cliente"],
    [cuenta.aprobados, cuenta.aprobados === 1 ? "aprobado" : "aprobados"], [cuenta.por_presentar, "por presentar"], [cuenta.rechazados, cuenta.rechazados === 1 ? "rechazado" : "rechazados"]];
  return {
    archivo: `Materiales - ${limpioParaArchivo(proyecto).slice(0, 60) || "proyecto"} - ${h}.pdf`,
    titulo: "Aprobación de materiales",
    subtitulo: [proyecto, `al ${fechaCorta(h)}`].filter(Boolean).join(" · "),
    columnas: ["N°", "Material", "Rubros", "Lo revisa", "Estado", "Cantidad final"],
    filas,
    resumen: partes.filter(([n]) => n > 0).map(([n, dice]) => `${n} ${dice}`).join(" · "),
    pie: "«Aprobado» quiere decir con todas las aprobaciones que le tocan: la de quien lo revisa y, si corresponde, la del cliente. La cantidad final es la que se ejecuta; la del presupuesto es una referencia.",
  };
}
