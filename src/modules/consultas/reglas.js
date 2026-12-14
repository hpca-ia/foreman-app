// LAS CONSULTAS AL DISEÑADOR (RFI): reglas, sin pantalla ni base.
//
// Hernán, 12/12/2026: «Consultas al diseñador (RFIs): pregunta, documento o
// rubro, responsable (puede ser externo), plazo, respuesta oficial e impacto
// estimado en costo y plazo», y «Ok» al diseño (docs/cde-diagnostico.md, 16).
//
// El número, los estados y quién firma los fija la base (migración 516). Acá
// está lo que se calcula al mirar —la fecha que se propone, si está vencida,
// quién la tiene, qué puede hacer cada uno— y cómo se dice cada cosa.
//
// NINGÚN NÚMERO SALE DE ACÁ: el impacto lo escribe una persona. No se suma, no
// se reparte y no se estima nada.
//
// DÓNDE SE VEN (Hernán, 13/12/2026: «Consultas y observaciones son distintos??
// Podrían se rio mismo no?»; y el 14/12, de tres maneras dibujadas, «La A»):
// adentro de Observaciones, como una pestaña más de cada proyecto, y sin
// entrada propia en el menú. Una consulta puede salir de una observación
// —«Consultar al diseñador»— y entonces cada una muestra a la otra.

import { pelado } from "../../lib/buscarRubros.js";
import { loVe } from "../documentos/reglas.js";

const texto = t => String(t ?? "").trim();
const mismo = (a, b) => a != null && b != null && String(a) === String(b);
const ZONA = "America/Guayaquil";
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

// ── Los estados ──

/** «Vencida» no está: es una abierta con la fecha pasada, y se calcula al mirar. */
export const ESTADOS = {
  abierta:    { dice: "Abierta" },
  respondida: { dice: "Respondida" },
  cerrada:    { dice: "Cerrada" },
  anulada:    { dice: "Anulada" },
};
export const estadoDice = e => ESTADOS[e]?.dice || String(e || "—");

// ── Las fechas ──
// Un día es un texto «AAAA-MM-DD»: así no lo corre la zona horaria del aparato.

const aDia = t => { const [a, m, d] = String(t).slice(0, 10).split("-").map(Number); return new Date(Date.UTC(a, m - 1, d)); };
const deDia = f => f.toISOString().slice(0, 10);

/** Hoy en Ecuador, «AAAA-MM-DD», aunque el aparato esté en otra hora. */
export function hoyEn(ahora = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit" }).format(ahora);
}

export function sumarDias(fecha, n) {
  const f = aDia(fecha);
  f.setUTCDate(f.getUTCDate() + n);
  return deDia(f);
}

/** Cuántos días van de una fecha a otra; negativo si la segunda es anterior. */
export const diasEntre = (desde, hasta) => Math.round((aDia(hasta) - aDia(desde)) / 86400000);

export const esFinDeSemana = fecha => [0, 6].includes(aDia(fecha).getUTCDay());

/** Tantos días hábiles después: no cuenta sábado ni domingo. Los feriados sí cuentan. */
export function diasHabilesDespues(fecha, n) {
  let f = String(fecha).slice(0, 10);
  for (let faltan = Math.max(0, Math.round(n)); faltan > 0;) {
    f = sumarDias(f, 1);
    if (!esFinDeSemana(f)) faltan--;
  }
  return f;
}

/** Hernán, 12/12/2026: la fecha se propone a 3 días hábiles, y se puede cambiar. */
export const DIAS_PARA_RESPONDER = 3;
export const fechaPropuesta = hoy => diasHabilesDespues(hoy, DIAS_PARA_RESPONDER);

/** ¿Es una fecha de verdad, escrita «AAAA-MM-DD»? */
export function esFecha(t) {
  const s = String(t ?? "");
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && deDia(aDia(s)) === s;
}

/** «17 dic», y con el año si no es el de hoy: «17 dic 2027». */
export function fechaCorta(fecha, hoy = "") {
  if (!fecha) return "";
  const [a, m, d] = String(fecha).slice(0, 10).split("-").map(Number);
  if (!a || !m || !d) return "";
  return `${d} ${MESES[m - 1]}${hoy && String(hoy).slice(0, 4) === String(a) ? "" : ` ${a}`}`;
}

/** Un momento, en la hora de Ecuador: «11 dic 2026, 16:40». */
export function fechaYHora(momento) {
  if (!momento) return "";
  const f = new Date(momento);
  if (Number.isNaN(f.getTime())) return "";
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(f).map(x => [x.type, x.value]));
  return `${Number(p.day)} ${MESES[Number(p.month) - 1]} ${p.year}, ${p.hour === "24" ? "00" : p.hour}:${p.minute}`;
}

const tantosDias = n => (Math.abs(n) === 1 ? "1 día" : `${Math.abs(n)} días`);

/**
 * Cómo viene el plazo de una consulta. Solo una abierta puede estar vencida:
 * con respuesta, cerrada o anulada ya no espera a nadie.
 * @returns { vencida, dias, dice, tono: "" | "pronto" | "vencida" }
 */
export function plazoDe(consulta, hoy) {
  const fecha = consulta?.fecha_limite ? String(consulta.fecha_limite).slice(0, 10) : "";
  if (!fecha) return { vencida: false, dias: null, dice: "", tono: "" };
  const dias = diasEntre(hoy, fecha);
  if (consulta.estado !== "abierta") return { vencida: false, dias, dice: fechaCorta(fecha, hoy), tono: "" };
  if (dias < 0) return { vencida: true, dias, dice: `Vencida hace ${tantosDias(dias)}`, tono: "vencida" };
  if (dias === 0) return { vencida: false, dias, dice: "Vence hoy", tono: "pronto" };
  if (dias === 1) return { vencida: false, dias, dice: "Vence mañana", tono: "pronto" };
  return { vencida: false, dias, dice: `${fechaCorta(fecha, hoy)} · en ${tantosDias(dias)}`, tono: "" };
}

/**
 * Cuándo llegó la respuesta y si llegó a tiempo. `respondida_at` es el momento
 * en que la consulta dejó de esperar: si después la respuesta se reemplaza por
 * otra, no cambia. Se compara con la fecha que tenía la consulta ese día.
 * @returns null si no tiene respuesta, o { dia, tarde, dice: "a tiempo" | "2 días tarde" }
 */
export function comoLlegoLaRespuesta(consulta) {
  if (!consulta?.respondida_at || !consulta.fecha_limite) return null;
  const dia = hoyEn(new Date(consulta.respondida_at));
  const dias = diasEntre(String(consulta.fecha_limite).slice(0, 10), dia);
  return { dia, tarde: dias > 0, dice: dias > 0 ? `${tantosDias(dias)} tarde` : "a tiempo" };
}

// ── Quién la tiene ──

/**
 * A quién espera la consulta. Abierta: a quien se le preguntó, salvo que haya
 * pedido una aclaración —entonces a quien preguntó—. Respondida: a quien
 * preguntó, que la tiene que leer y cerrar. Cerrada o anulada: a nadie.
 * @returns { rol: "responsable" | "pregunto" | "nadie", nombre, falta }
 */
export function quienLaTiene(consulta) {
  const c = consulta || {};
  const pregunto = texto(c.creado_nombre) || "Quien preguntó";
  if (c.estado === "abierta") {
    return c.aclaracion_pendiente
      ? { rol: "pregunto", nombre: pregunto, falta: "falta que aclare lo que le pidieron" }
      : { rol: "responsable", nombre: texto(c.responsable_nombre), falta: "falta que responda" };
  }
  if (c.estado === "respondida") return { rol: "pregunto", nombre: pregunto, falta: "falta que la lea y la cierre" };
  return { rol: "nadie", nombre: "", falta: "" };
}

/** ¿Esta consulta espera algo de esta persona? Es lo que cuenta el número del menú. */
export function laTengoYo(consulta, usuarioId) {
  const t = quienLaTiene(consulta);
  if (t.rol === "responsable") return mismo(consulta.responsable_id, usuarioId);
  if (t.rol === "pregunto") return mismo(consulta.creado_por, usuarioId);
  return false;
}

/**
 * Quién la tiene, dicho para quien mira: «Vos» si le toca a esa persona. De un
 * externo dice su empresa; de alguien del equipo, qué falta.
 * @returns { nombre, nota, yo }
 */
export function laTieneDice(consulta, usuarioId) {
  const c = consulta || {};
  const t = quienLaTiene(c);
  const yo = laTengoYo(c, usuarioId);
  if (t.rol === "responsable") {
    if (yo) return { nombre: "Vos", nota: `te la preguntó ${texto(c.creado_nombre) || "alguien del equipo"}`, yo };
    return { nombre: t.nombre, nota: c.responsable_id ? t.falta : ["externo", texto(c.responsable_empresa)].filter(Boolean).join(" · "), yo };
  }
  if (t.rol === "pregunto") {
    if (yo) return { nombre: "Vos", nota: c.estado === "respondida" ? "te falta leerla y cerrarla" : "te pidieron una aclaración", yo };
    return { nombre: t.nombre, nota: t.falta, yo };
  }
  return { nombre: "", nota: "", yo: false };
}

/** «Solo las mías»: las que preguntó o las que le preguntaron. */
export const esMia = (consulta, usuarioId) => mismo(consulta?.creado_por, usuarioId) || mismo(consulta?.responsable_id, usuarioId);

export const lasQueMeEsperan = (consultas = [], usuarioId) => consultas.filter(c => laTengoYo(c, usuarioId));

/**
 * Cuántas hay en cada proyecto: { [lead_id]: cuántas }. Con las que esperan
 * algo de quien mira, es el número que lleva cada proyecto en la lista de
 * Observaciones.
 */
export function cuantasPorProyecto(consultas = []) {
  const cuenta = {};
  for (const c of consultas) if (c?.lead_id != null) cuenta[c.lead_id] = (cuenta[c.lead_id] || 0) + 1;
  return cuenta;
}

/**
 * Lo que dice una observación, sin abrirla, de las consultas que salieron de
 * ella: «Consultada» mientras alguna espera la respuesta del diseñador, y
 * «Con respuesta» cuando ya respondió y falta leerla y cerrarla. Con todas
 * cerradas o anuladas no dice nada: ya no hay nada esperando.
 * @returns null o { dice, tono: "espera" | "respondida", pista }
 */
export function enLaObservacionDice(consultas = []) {
  if (consultas.some(c => c?.estado === "abierta")) return { dice: "Consultada", tono: "espera", pista: "Se le consultó al diseñador y todavía no respondió" };
  if (consultas.some(c => c?.estado === "respondida")) return { dice: "Con respuesta", tono: "respondida", pista: "El diseñador respondió: falta leer la respuesta y cerrar la consulta" };
  return null;
}

/** «1 consulta te espera» / «3 consultas te esperan»; con cero, nada. */
export const teEsperanDice = n => (n > 0 ? (n === 1 ? "1 consulta te espera" : `${n} consultas te esperan`) : "");

// ── La lista ──

export const FICHAS = [
  { id: "todas", dice: "Todas" },
  { id: "esperan", dice: "Esperan respuesta" },
  { id: "por_cerrar", dice: "Respondidas por cerrar" },
  { id: "cerradas", dice: "Cerradas" },
];

const enFicha = { todas: () => true, esperan: c => c.estado === "abierta", por_cerrar: c => c.estado === "respondida", cerradas: c => c.estado === "cerrada" };

/** Cuántas hay en cada ficha, y cuántas de las que esperan respuesta están vencidas. */
export function cuentaDeFichas(consultas = [], hoy) {
  const cuenta = { todas: consultas.length, esperan: 0, vencidas: 0, por_cerrar: 0, cerradas: 0, anuladas: 0 };
  for (const c of consultas) {
    if (c.estado === "abierta") { cuenta.esperan++; if (plazoDe(c, hoy).vencida) cuenta.vencidas++; }
    else if (c.estado === "respondida") cuenta.por_cerrar++;
    else if (c.estado === "cerrada") cuenta.cerradas++;
    else if (c.estado === "anulada") cuenta.anuladas++;
  }
  return cuenta;
}

/**
 * Las de la ficha elegida que dicen lo que se busca. «Todas» trae también las
 * anuladas: así no parece que falta un número.
 * @param nombres  { [lead_id]: nombre del proyecto }, para buscar también por proyecto
 */
export function filtrarConsultas(consultas = [], { ficha = "todas", soloMias = false, usuarioId = null, busca = "", leadId = null, nombres = {} } = {}) {
  const q = pelado(busca);
  const palabras = q ? q.split(" ") : [];
  return consultas.filter(c => {
    if (!(enFicha[ficha] || enFicha.todas)(c)) return false;
    if (leadId != null && leadId !== "" && !mismo(c.lead_id, leadId)) return false;
    if (soloMias && !esMia(c, usuarioId)) return false;
    if (!palabras.length) return true;
    const donde = pelado([c.codigo, c.asunto, c.pregunta, c.responsable_nombre, c.responsable_empresa, c.creado_nombre,
      c.documento_codigo, c.documento_titulo, c.rubro_nombre, c.observacion_titulo, nombres[c.lead_id]].filter(Boolean).join(" "));
    return palabras.every(p => donde.includes(p));
  });
}

/**
 * El orden de la lista. Las que esperan respuesta, por fecha: la más atrasada
 * primero. Las demás fichas, la más nueva primero.
 */
export function enOrden(consultas = [], ficha = "todas") {
  const nuevaPrimero = (a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")) || Number(b.id) - Number(a.id);
  if (ficha !== "esperan") return [...consultas].sort(nuevaPrimero);
  return [...consultas].sort((a, b) => String(a.fecha_limite || "").localeCompare(String(b.fecha_limite || "")) || nuevaPrimero(a, b));
}

/**
 * Sobre qué es la consulta: el documento con la revisión que estaba en
 * vigencia ese día, el rubro, y la observación de obra de la que salió. Salen
 * de lo copiado al preguntar: siguen diciendo lo mismo aunque el documento
 * cambie de revisión o la observación se borre.
 * @returns { documento, rubro, observacion }: cada uno, su texto o ""
 */
export function sobreQue(consulta) {
  const c = consulta || {};
  return {
    documento: c.documento_codigo ? [texto(c.documento_codigo), texto(c.documento_titulo), c.documento_revision && `rev. ${texto(c.documento_revision)}`].filter(Boolean).join(" · ") : "",
    rubro: c.rubro_nombre ? [texto(c.rubro_numero), texto(c.rubro_nombre)].filter(Boolean).join(" · ") : "",
    observacion: texto(c.observacion_titulo),
  };
}

// ── El impacto ──
// Lo escribe el equipo al leer la respuesta (Hernán, 12/12/2026). De más es
// positivo y de menos, negativo.

export const SI_NO = { no: "No", si: "Sí", no_se_sabe: "Todavía no se sabe" };

const plata = v => `$${Math.abs(Number(v)).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function costoDice(costo, monto) {
  if (costo === "no") return "No cambia";
  if (costo !== "si") return "Todavía no se sabe";
  if (!Number(monto)) return "Cambia; falta estimar cuánto";
  return `${Number(monto) > 0 ? "Sube" : "Baja"} ${plata(monto)}`;
}

export function plazoDice(plazo, dias) {
  if (plazo === "no") return "No cambia";
  if (plazo !== "si") return "Todavía no se sabe";
  if (!Number(dias)) return "Cambia; falta estimar cuánto";
  return `${Number(dias) > 0 ? "Suma" : "Resta"} ${tantosDias(Number(dias))}`;
}

export const hayImpactoAnotado = c => !!c && (c.costo !== "no_se_sabe" || c.plazo !== "no_se_sabe");

const minuscula = s => s.charAt(0).toLowerCase() + s.slice(1);

/** En una línea, para la lista: «Costo: sube $1.250,00 · Plazo: no cambia». */
export function impactoDice(c) {
  if (!hayImpactoAnotado(c)) return "Impacto: todavía no se sabe";
  return `Costo: ${minuscula(costoDice(c.costo, c.costo_monto))} · Plazo: ${minuscula(plazoDice(c.plazo, c.plazo_dias))}`;
}

/**
 * El monto que escribió una persona. Acepta «1250», «1250,50», «1.250,50» y
 * «1,250.50». Un solo punto o una sola coma con justo tres cifras detrás y de
 * una a tres adelante —sin empezar en cero— se leen como miles: «1.250» es mil
 * doscientos cincuenta, porque un impacto con tres decimales no existe. La
 * pantalla muestra al lado lo que se entendió.
 * @returns el número, sin signo, o null si no hay un monto
 */
export function montoDeTexto(t) {
  let s = String(t ?? "").replace(/[^\d.,]/g, "");
  if (!/\d/.test(s)) return null;
  const punto = s.lastIndexOf("."), coma = s.lastIndexOf(",");
  if (punto >= 0 && coma >= 0) {
    const [miles, decimal] = punto > coma ? [",", "."] : [".", ","];
    s = s.split(miles).join("").replace(decimal, ".");
  } else if (punto >= 0 || coma >= 0) {
    const signo = punto >= 0 ? "." : ",";
    const partes = s.split(signo);
    const sonMiles = partes.length > 2 || (partes[1].length === 3 && /^[1-9]\d{0,2}$/.test(partes[0]));
    s = sonMiles ? partes.join("") : partes.join(".");
  }
  const n = Math.round(Number(s) * 100) / 100;
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Los días que escribió una persona: un entero mayor que cero, o null. */
export function diasDeTexto(t) {
  const s = String(t ?? "").replace(/[^\d]/g, "");
  const n = s ? Number(s) : 0;
  return Number.isInteger(n) && n > 0 && n < 100000 ? n : null;
}

/** El impacto de una consulta, como lo tiene el formulario: palabras, sentido y lo escrito. */
export function impactoDeConsulta(c = {}) {
  const monto = Number(c.costo_monto) || 0, dias = Number(c.plazo_dias) || 0;
  return {
    costo: SI_NO[c.costo] ? c.costo : "no_se_sabe", sube: monto >= 0, monto: monto ? String(Math.abs(monto)).replace(".", ",") : "",
    plazo: SI_NO[c.plazo] ? c.plazo : "no_se_sabe", suma: dias >= 0, dias: dias ? String(Math.abs(dias)) : "",
    nota: texto(c.impacto_nota),
  };
}

/** Lo que se guarda de lo que hay en el formulario: sin «sí» no hay monto ni días. */
export function impactoParaGuardar(f = {}) {
  const costo = SI_NO[f.costo] ? f.costo : "no_se_sabe", plazo = SI_NO[f.plazo] ? f.plazo : "no_se_sabe";
  const monto = costo === "si" ? montoDeTexto(f.monto) : null;
  const dias = plazo === "si" ? diasDeTexto(f.dias) : null;
  return {
    costo, monto: monto == null ? null : (f.sube === false ? -monto : monto),
    plazo, dias: dias == null ? null : (f.suma === false ? -dias : dias),
    nota: texto(f.nota).slice(0, 1000) || null,
  };
}

/** ¿Lo del formulario dice algo distinto de lo guardado? Si no, no se guarda de nuevo. */
export function cambioElImpacto(consulta = {}, f = {}) {
  const g = impactoParaGuardar(f);
  const num = v => (v == null || v === "" ? null : Number(v));
  return g.costo !== consulta.costo || g.plazo !== consulta.plazo || num(g.monto) !== num(consulta.costo_monto)
    || num(g.dias) !== num(consulta.plazo_dias) || (g.nota || null) !== (texto(consulta.impacto_nota) || null);
}

// ── Lo que se dijo ──

/** Por dónde llegó un mensaje. «foreman»: lo escribió acá la misma persona. */
export const POR_DONDE = {
  foreman:  { dice: "en FOREMAN" },
  whatsapp: { dice: "por WhatsApp", elige: "WhatsApp" },
  telefono: { dice: "por teléfono", elige: "Teléfono" },
  correo:   { dice: "por correo", elige: "Correo" },
  obra:     { dice: "en obra", elige: "En obra" },
  reunion:  { dice: "en una reunión", elige: "En una reunión" },
  otro:     { dice: "por otro medio", elige: "Otro medio" },
};
/** Los medios que se eligen al anotar algo que llegó por otro lado. */
export const MEDIOS = Object.entries(POR_DONDE).filter(([, m]) => m.elige).map(([id, m]) => ({ id, dice: m.elige }));

const TITULOS = { pide_aclaracion: "Pedido de aclaración", aclaracion: "Aclaración", respuesta: "Respuesta oficial", repregunta: "Se volvió a preguntar" };

/**
 * Quién dijo un mensaje, por dónde y quién lo anotó: «Ing. Pérez · Estructuras
 * S.A., por WhatsApp. Lo anotó Hernán Cueva.» Escrito acá, solo el nombre.
 */
export function firmaDelMensaje(m = {}) {
  const quien = [texto(m.de_nombre), texto(m.de_empresa)].filter(Boolean).join(" · ") || "—";
  if (!m.por_donde || m.por_donde === "foreman") return quien;
  const anoto = texto(m.anotado_nombre);
  return `${quien}, ${POR_DONDE[m.por_donde]?.dice || "por otro medio"}.${anoto ? ` Lo anotó ${anoto}.` : ""}`;
}

/**
 * La conversación, en orden: cada mensaje con su título, su firma y sus
 * archivos. De las respuestas, una sola está en vigencia; las demás quedan a
 * la vista como «Respuesta anterior».
 */
export function hiloDe(consulta = {}, mensajes = [], archivos = []) {
  return [...mensajes].sort((a, b) => String(a.created_at || "").localeCompare(String(b.created_at || "")) || Number(a.id) - Number(b.id)).map(m => {
    const vigente = m.tipo === "respuesta" && mismo(m.id, consulta.respuesta_id);
    return {
      ...m, vigente,
      titulo: m.tipo === "respuesta" && !vigente ? "Respuesta anterior" : TITULOS[m.tipo] || "Mensaje",
      firma: firmaDelMensaje(m),
      archivos: archivos.filter(a => mismo(a.mensaje_id, m.id)),
    };
  });
}

/** Los archivos de la pregunta: los que no son de ningún mensaje. */
export const archivosDeLaPregunta = (archivos = []) => archivos.filter(a => a.mensaje_id == null);

// ── La historia ──

function impactoDeLaHistoria(t) {
  try {
    const x = JSON.parse(t);
    return `costo: ${minuscula(costoDice(x.costo, x.monto))}; plazo: ${minuscula(plazoDice(x.plazo, x.dias))}`;
  } catch { return ""; }
}

/** Una línea de la historia, dicha en palabras. El nombre de quién va aparte. */
export function movimientoDice(m = {}, hoy = "") {
  const medio = m.detalle && m.detalle !== "foreman" ? ` ${POR_DONDE[m.detalle]?.dice || ""}`.trimEnd() : "";
  const deOtro = texto(m.a) && texto(m.a) !== texto(m.autor_nombre);
  switch (m.que) {
    case "creada": return `preguntó a ${m.a || "—"}${m.detalle ? `, para el ${fechaCorta(m.detalle, hoy)}` : ""}`;
    case "pide_aclaracion": return deOtro ? `anotó que ${m.a} pidió una aclaración${medio}` : "pidió una aclaración";
    case "aclaracion": return deOtro ? `anotó una aclaración de ${m.a}${medio}` : "aclaró";
    case "respuesta": {
      const otra = m.de === "respondida" ? ", que reemplaza a la anterior" : "";
      return deOtro ? `anotó la respuesta de ${m.a}${medio}${otra}` : `respondió${otra}`;
    }
    case "repregunta": return `volvió a preguntar${m.a ? `, para el ${fechaCorta(m.a, hoy)}` : ""}`;
    case "cerrada": return "cerró la consulta";
    case "reabierta": return `reabrió la consulta${m.detalle ? `: ${m.detalle}` : ""}`;
    case "anulada": return `anuló la consulta${m.detalle ? `: ${m.detalle}` : ""}`;
    case "fecha": return `cambió la fecha: del ${fechaCorta(m.de, hoy)} al ${fechaCorta(m.a, hoy)}`;
    case "responsable": return `cambió a quién se le pregunta: de ${m.de || "—"} a ${m.a || "—"}`;
    case "impacto": return `anotó el impacto (${impactoDeLaHistoria(m.a) || "sin datos"})${m.detalle ? `: ${m.detalle}` : ""}`;
    case "aviso": return `avisó por correo a ${m.a || "—"}`;
    default: return String(m.que || "");
  }
}

// ── Preguntar ──

/** Una consulta nueva, antes de enviarla. Se guarda en el aparato mientras se escribe. */
export const BORRADOR_VACIO = {
  leadId: "", asunto: "", pregunta: "", documentoId: "", rubroId: "",
  // De qué observación sale, si se llegó por «Consultar al diseñador».
  observacionId: "", observacionTitulo: "",
  para: "", paraNombre: "", paraEmpresa: "", fecha: "", fechaTocada: false, avisar: false,
};

/** Dónde se guarda el borrador de esta persona en su aparato. */
export const claveDelBorrador = usuarioId => `foreman-consulta-nueva-${usuarioId ?? "x"}`;

/** Un borrador leído del aparato, con solo lo que se espera. */
export function borradorLimpio(b) {
  const x = b && typeof b === "object" ? b : {};
  const t = (v, largo) => String(v ?? "").slice(0, largo);
  return {
    leadId: t(x.leadId, 20), asunto: t(x.asunto, 200), pregunta: t(x.pregunta, 6000), documentoId: t(x.documentoId, 20), rubroId: t(x.rubroId, 20),
    // La observación va con su título o no va: sin él no se sabría decir de cuál sale.
    observacionId: t(x.observacionTitulo, 300).trim() ? t(x.observacionId, 20) : "", observacionTitulo: t(x.observacionId, 20) ? t(x.observacionTitulo, 300) : "",
    para: t(x.para, 30), paraNombre: t(x.paraNombre, 200), paraEmpresa: t(x.paraEmpresa, 200),
    fecha: esFecha(x.fecha) ? x.fecha : "", fechaTocada: !!x.fechaTocada && esFecha(x.fecha), avisar: !!x.avisar,
  };
}

/** ¿Hay algo escrito que valga la pena guardar o recuperar? */
export const hayBorrador = b => !!b && !!(texto(b.asunto) || texto(b.pregunta));

/**
 * Lo que se pide al tocar «Consultar al diseñador» en una observación: la
 * consulta nace en su proyecto, unida a ella, con su título de asunto y —si
 * la observación está marcada en un plano— sobre ese plano.
 * @param observacion  la fila de obra_observaciones
 * @param documentoId  el plano donde está marcada, si lo está
 */
export function pedidoDesdeObservacion(observacion, documentoId = null) {
  const o = observacion || {};
  return {
    leadId: String(o.lead_id ?? ""), fijo: true,
    observacionId: String(o.id ?? ""), observacionTitulo: texto(o.titulo).slice(0, 300),
    asunto: texto(o.titulo).slice(0, 200),
    ...(documentoId ? { documentoId: String(documentoId) } : {}),
  };
}

/**
 * El borrador con el que abre «Nueva consulta»: lo que quedó escrito en el
 * aparato, acomodado a lo que se pidió.
 *
 * - Con el proyecto puesto por el pedido (se está adentro de un proyecto, o se
 *   viene de un documento o de una observación), lo escrito pasa a ese
 *   proyecto y se suelta lo que era del otro: el documento, el rubro, la
 *   observación y el externo.
 * - El documento y la observación que trae el pedido reemplazan a los de antes.
 * - El asunto del pedido vale solo si no había nada escrito: nunca pisa.
 * - Sin proyecto puesto, el del pedido vale solo si lo escrito no tiene uno.
 *
 * @param guardado  lo leído del aparato (o null)
 * @param pedida    { leadId, fijo, documentoId, observacionId, observacionTitulo, asunto }
 * @returns { b, recuperado }
 */
export function borradorAlAbrir(guardado, pedida = null, { unicoProyecto = "" } = {}) {
  const limpio = borradorLimpio(guardado);
  const recuperado = hayBorrador(limpio);
  const b = recuperado ? limpio : { ...BORRADOR_VACIO };
  const p = pedida || {};
  const pone = !!(p.fijo || p.documentoId || p.observacionId);
  if (pone && texto(p.leadId)) {
    if (String(p.leadId) !== b.leadId) {
      Object.assign(b, { leadId: String(p.leadId), documentoId: "", rubroId: "", observacionId: "", observacionTitulo: "", para: b.para.startsWith("x:") ? "" : b.para });
    }
    if (p.documentoId) b.documentoId = String(p.documentoId);
    if (p.observacionId && texto(p.observacionTitulo)) {
      b.observacionId = String(p.observacionId);
      b.observacionTitulo = texto(p.observacionTitulo).slice(0, 300);
    }
  } else if (!b.leadId && texto(p.leadId)) {
    b.leadId = String(p.leadId);
  }
  if (!texto(b.asunto) && !texto(b.pregunta) && texto(p.asunto)) b.asunto = texto(p.asunto).slice(0, 200);
  if (!b.leadId && unicoProyecto) b.leadId = String(unicoProyecto);
  return { b, recuperado };
}

/**
 * A quién se le pregunta, según lo elegido en el formulario. `para` es
 * «u:12» (alguien del equipo), «x:4» (un externo con enlace) u «otra».
 * @returns { responsableId, accesoId, nombre, empresa, usuario, acceso }
 */
export function aQuienDe(b = {}, { usuarios = [], accesos = [] } = {}) {
  const [tipo, id] = String(b.para || "").split(":");
  if (tipo === "u") {
    const usuario = usuarios.find(u => mismo(u.id, id)) || null;
    return { responsableId: usuario ? usuario.id : null, accesoId: null, nombre: usuario?.name || "", empresa: "", usuario, acceso: null };
  }
  if (tipo === "x") {
    const acceso = accesos.find(a => mismo(a.id, id)) || null;
    return { responsableId: null, accesoId: acceso ? acceso.id : null, nombre: acceso?.nombre || "", empresa: acceso?.empresa || "", usuario: null, acceso };
  }
  if (tipo === "otra") return { responsableId: null, accesoId: null, nombre: texto(b.paraNombre), empresa: texto(b.paraEmpresa), usuario: null, acceso: null };
  return { responsableId: null, accesoId: null, nombre: "", empresa: "", usuario: null, acceso: null };
}

/** Por qué no se puede enviar la consulta, o "" si está completa. */
export function porQueNoSePregunta(b = {}, opciones = {}) {
  if (!texto(b.leadId)) return "Falta elegir el proyecto.";
  if (!texto(b.asunto)) return "Falta el asunto: de qué se trata, en pocas palabras.";
  if (!texto(b.pregunta)) return "Falta la pregunta.";
  if (!aQuienDe(b, opciones).nombre) return "Falta a quién se le pregunta.";
  if (!esFecha(b.fecha)) return "Falta para cuándo se necesita la respuesta.";
  return "";
}

/**
 * Lo que conviene saber antes de enviar, sin frenar nada: que la fecha ya pasó
 * o cae en fin de semana, o que la persona elegida no ve ese documento por su
 * cargo —y entonces tampoco va a ver la consulta—.
 */
export function avisosAlPreguntar(b = {}, { usuarios = [], accesos = [], documento = null, hoy = "" } = {}) {
  const avisos = [];
  const quien = aQuienDe(b, { usuarios, accesos });
  if (documento && quien.usuario && !loVe(documento.cargos, quien.usuario.role)) {
    avisos.push(`${quien.usuario.name} no ve ${documento.codigo} por su cargo: tampoco va a ver esta consulta. Elegí a otra persona o preguntá sin nombrar el documento.`);
  }
  if (esFecha(b.fecha) && hoy) {
    if (diasEntre(hoy, b.fecha) < 0) avisos.push("Esa fecha ya pasó: la consulta va a nacer vencida.");
    else if (esFinDeSemana(b.fecha)) avisos.push("Esa fecha cae en fin de semana.");
  }
  return avisos;
}

// ── Decir algo en una consulta ──

/** Lo que se puede decir en una consulta ya enviada. */
export const MODOS = {
  responder:  { falta: "Falta la respuesta." },
  pedir:      { falta: "Falta qué hay que aclarar." },
  aclarar:    { falta: "Falta la aclaración." },
  repregunta: { falta: "Falta qué quedó sin responder." },
};

/** Lo que se está escribiendo en una consulta. Queda en el aparato hasta que se envía. */
export const LO_ESCRITO_VACIO = { modo: "", texto: "", porDonde: "", deNombre: "", deEmpresa: "", fecha: "" };

export const claveDeLoEscrito = (consultaId, usuarioId) => `foreman-consulta-${consultaId}-${usuarioId ?? "x"}`;

/** Lo escrito, leído del aparato, con solo lo que se espera. */
export function loEscritoLimpio(x) {
  const e = x && typeof x === "object" ? x : {};
  const t = (v, largo) => String(v ?? "").slice(0, largo);
  return {
    modo: MODOS[e.modo] ? e.modo : "", texto: t(e.texto, 6000), porDonde: POR_DONDE[e.porDonde]?.elige ? e.porDonde : "",
    deNombre: t(e.deNombre, 200), deEmpresa: t(e.deEmpresa, 200), fecha: esFecha(e.fecha) ? e.fecha : "",
  };
}

/**
 * ¿Se anota lo que dijo otra persona? A quien se le preguntó escribe acá su
 * respuesta o su pedido de aclaración. Cualquier otro anota lo que esa persona
 * dijo por otro lado: por dónde llegó y quién lo dijo. Aclarar y volver a
 * preguntar son siempre de quien escribe.
 */
export const seAnotaDeOtro = (modo, consulta, usuarioId) => (modo === "responder" || modo === "pedir") && !mismo(consulta?.responsable_id, usuarioId);

/** Lo escrito al empezar a decir algo: si se anota de otro, ya trae a quién se le preguntó. */
export function alEmpezarADecir(modo, consulta, usuarioId, hoy = "") {
  const deOtro = seAnotaDeOtro(modo, consulta, usuarioId);
  return {
    ...LO_ESCRITO_VACIO, modo,
    deNombre: deOtro ? texto(consulta?.responsable_nombre) : "", deEmpresa: deOtro ? texto(consulta?.responsable_empresa) : "",
    fecha: modo === "repregunta" && hoy ? fechaPropuesta(hoy) : "",
  };
}

/** Por qué no se puede enviar lo escrito, o "" si está completo. */
export function porQueNoSeDice(e = {}, { consulta = null, usuarioId = null } = {}) {
  if (!MODOS[e.modo]) return "Falta elegir qué se va a decir.";
  if (!texto(e.texto)) return MODOS[e.modo].falta;
  if (seAnotaDeOtro(e.modo, consulta, usuarioId)) {
    if (!POR_DONDE[e.porDonde]?.elige) return "Falta por dónde llegó.";
    if (!texto(e.deNombre)) return "Falta quién lo dijo.";
  }
  if (e.modo === "repregunta" && !esFecha(e.fecha)) return "Falta para cuándo se necesita la respuesta.";
  return "";
}

/** Lo que se manda a la base de lo escrito. Lo propio va «en FOREMAN», sin nombre: firma la sesión. */
export function paraDecir(e = {}, { consulta = null, usuarioId = null } = {}) {
  const deOtro = seAnotaDeOtro(e.modo, consulta, usuarioId);
  return {
    texto: texto(e.texto), porDonde: deOtro ? e.porDonde : "foreman",
    deNombre: deOtro ? texto(e.deNombre) : "", deEmpresa: deOtro ? texto(e.deEmpresa) : "",
    fecha: e.modo === "repregunta" ? e.fecha : "",
  };
}

// ── Qué puede hacer cada uno ──

/**
 * Lo que esta persona puede hacer con esta consulta. Lo cuida la pantalla,
 * como en el resto del CDE: la base comprueba el estado y quién la ve.
 *
 *   · Responder y aclarar: cualquiera que entra al proyecto —a quien se le
 *     preguntó responde; los demás anotan lo que llegó por otro lado—.
 *   · El impacto, cerrar, volver a preguntar, la fecha, a quién, anular y
 *     reabrir: quien preguntó, o quien edita el proyecto.
 *   · Quien preguntó y a quien se le preguntó entran a SU consulta aunque no
 *     entren al proyecto: la consulta es entre ellos dos.
 *
 * @param nivel  "editar" | "ver" | null: cómo entra esta persona al proyecto
 */
export function quePuedeHacer(consulta, { usuarioId = null, nivel = null } = {}) {
  const nada = { ver: false, soyResponsable: false, pregunteYo: false, responder: false, pedirAclaracion: false, aclarar: false, adjuntarALaPregunta: false,
    impacto: false, cerrar: false, volverAPreguntar: false, cambiarFecha: false, cambiarResponsable: false, anular: false, reabrir: false };
  if (!consulta) return nada;
  const e = consulta.estado;
  const pregunteYo = mismo(consulta.creado_por, usuarioId);
  const soyResponsable = mismo(consulta.responsable_id, usuarioId);
  if (!nivel && !pregunteYo && !soyResponsable) return nada;
  const manda = pregunteYo || nivel === "editar";
  return {
    ...nada, ver: true, pregunteYo, soyResponsable,
    responder: e === "abierta" || e === "respondida",
    pedirAclaracion: e === "abierta",
    // La aclaración se suma a la pregunta: la da quien preguntó o alguien del
    // proyecto. A quien se le preguntó le toca responder o pedir que le aclaren.
    aclarar: e === "abierta" && !soyResponsable,
    adjuntarALaPregunta: e === "abierta" && pregunteYo,
    impacto: manda && (e === "respondida" || e === "cerrada"),
    cerrar: manda && e === "respondida",
    volverAPreguntar: manda && e === "respondida",
    cambiarFecha: manda && e === "abierta",
    cambiarResponsable: manda && e === "abierta",
    anular: manda && (e === "abierta" || e === "respondida"),
    reabrir: manda && e === "cerrada",
  };
}

// ── Los archivos ──

export const TOPE_DE_ARCHIVO_MB = 25;

/** Por qué no se sube un archivo, o "" si entra. */
export function porQueNoSube(archivo) {
  if (!archivo || !archivo.size) return "Ese archivo está vacío.";
  if (archivo.size > TOPE_DE_ARCHIVO_MB * 1024 * 1024) return `«${archivo.name}» pesa más de ${TOPE_DE_ARCHIVO_MB} MB.`;
  return "";
}

/** La carpeta de una consulta en el depósito. La base solo anota archivos que estén ahí. */
export const carpetaDe = consulta => `consultas/${consulta.lead_id}/${consulta.id}/`;

/** Dónde se guarda un archivo: en la carpeta de su consulta, con la hora adelante para que no se pisen. */
export function rutaDelArchivo(consulta, nombre, ahora = Date.now(), orden = 0) {
  const limpio = String(nombre || "archivo").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]/g, "_").replace(/_+/g, "_").slice(-70) || "archivo";
  return `${carpetaDe(consulta)}${ahora}${orden ? `-${orden}` : ""}-${limpio}`;
}

export const esImagen = a => /^image\//i.test(String(a?.tipo || "")) || /\.(jpe?g|png|gif|webp|heic|heif)$/i.test(String(a?.nombre || ""));

// ── La constancia ──

/**
 * La constancia de una consulta, armada: lo que va escrito en el PDF. Sale
 * solo de lo que quedó guardado. Lleva la pregunta, todo lo que se dijo
 * después, en orden, y el impacto si alguien lo anotó.
 *
 * @returns { archivo, titulo, estado, datos: [[etiqueta, valor]], bloques: [{ titulo, firma, texto, archivos }], impacto: [[etiqueta, valor]], pie }
 */
export function constanciaDeConsulta({ consulta, mensajes = [], archivos = [], proyecto = "", hoy = "" }) {
  const c = consulta;
  const de = sobreQue(c);
  const sobre = [de.documento, de.rubro && `Rubro ${de.rubro}`, de.observacion && `Salió de la observación «${de.observacion}»`].filter(Boolean);
  const nombres = lista => lista.map(a => a.nombre).filter(Boolean);
  const estado = c.estado === "anulada" ? `Anulada el ${fechaYHora(c.anulada_at)}${c.anulada_nombre ? `, por ${c.anulada_nombre}` : ""}: ${texto(c.anulada_motivo)}`
    : c.estado === "cerrada" ? `Cerrada el ${fechaYHora(c.cerrada_at)}${c.cerrada_nombre ? `, por ${c.cerrada_nombre}` : ""}`
    : c.estado === "respondida" ? "Respondida, sin cerrar"
    : plazoDe(c, hoy || hoyEn()).vencida ? `Abierta · ${plazoDe(c, hoy || hoyEn()).dice.toLowerCase()}` : "Abierta, sin respuesta";
  const hilo = hiloDe(c, mensajes, archivos);
  const hayRespuesta = hilo.some(m => m.vigente);
  return {
    archivo: `${c.codigo} - ${texto(c.asunto).replace(/[^\p{L}\p{N} ._-]/gu, "").trim().slice(0, 60) || "consulta"}.pdf`,
    titulo: `Consulta ${c.codigo}`,
    estado,
    datos: [
      ["Proyecto", proyecto],
      ["Asunto", texto(c.asunto)],
      ["Preguntó", [texto(c.creado_nombre), fechaYHora(c.created_at)].filter(Boolean).join(" · ")],
      ["A quién", [texto(c.responsable_nombre), texto(c.responsable_empresa)].filter(Boolean).join(" · ")],
      ["Para cuándo", fechaCorta(c.fecha_limite)],
      ["Sobre", sobre.join("\n")],
      ["Estado", estado],
    ].filter(([, v]) => texto(v)),
    bloques: [
      { titulo: "La pregunta", firma: [texto(c.creado_nombre), fechaYHora(c.created_at)].filter(Boolean).join(" · "), texto: texto(c.pregunta), archivos: nombres(archivosDeLaPregunta(archivos)) },
      ...hilo.map(m => ({ titulo: m.titulo, firma: `${m.firma}${m.firma.endsWith(".") ? "" : " ·"} ${fechaYHora(m.created_at)}`.trim(), texto: texto(m.texto), archivos: nombres(m.archivos), vigente: m.vigente })),
    ],
    impacto: hayRespuesta ? [
      ["¿Cambia el costo?", costoDice(c.costo, c.costo_monto)],
      ["¿Cambia el plazo?", plazoDice(c.plazo, c.plazo_dias)],
      ["Nota", texto(c.impacto_nota)],
      ["Lo anotó", hayImpactoAnotado(c) ? [texto(c.impacto_nombre), fechaYHora(c.impacto_at)].filter(Boolean).join(" · ") : ""],
    ].filter(([, v]) => texto(v)) : [],
    pie: "Esta constancia dice lo que quedó registrado en FOREMAN. El impacto es una estimación que anotó el equipo al leer la respuesta.",
  };
}
