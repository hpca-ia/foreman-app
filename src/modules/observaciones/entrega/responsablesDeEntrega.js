// A QUIÉN LE LLEGA LA LISTA DE ENTREGA (el punch list): reglas, sin pantalla ni base.
//
// Hernán, 16/12/2026: «El punch list llega a todos los responsables mediante un
// link, así todos tienen la misma info hecha en el recorrido?». Eligió la «A»:
// cada responsable ve la lista ENTERA, con lo suyo arriba.
//
// Hay tres clases de responsable:
//  · alguien del EQUIPO: la ve en FOREMAN, y se le avisa por correo;
//  · un EXTERNO del proyecto —alguien con enlace en Documentos → Externos—: la
//    ve por ese mismo enlace, sin cuenta; ahí sube la foto de cómo quedó y marca
//    lo suyo como terminado. Se le manda por correo, o se copia el enlace;
//  · un nombre ESCRITO A MANO («O un contratista, por su nombre») que no es de
//    ningún externo: todavía no tiene por dónde verla. Se le da un enlace.
//
// DE QUIÉN ES CADA PUNTO. No hay una tabla que lo diga: un punto es de un
// externo cuando lo escrito a mano es su nombre o el de su empresa, sin mirar
// tildes, mayúsculas ni signos. La misma regla, copiada, la usa el servidor
// (api/_entregaDelExterno.js): si cambia una, cambia la otra. Una prueba las compara.
//
// Este archivo casi no trae nada de afuera: lo usan el panel de la lista y la
// página del externo. Solo los cinco estados de un punto (estadosDelPunto.js).
import { ESTADOS_DEL_PUNTO, leFaltaAlPunto, estaPorResolver, esperaElVistoBueno, faltanYEsperanDice } from "./estadosDelPunto.js";

const sinTildes = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const prolijo = t => String(t || "").replace(/\s+/g, " ").trim();

/** Un nombre, como se compara: «Carpintería Ruiz S.A.» y «carpinteria ruiz sa» son el mismo. */
export const nombreLlano = t => sinTildes(t).toLowerCase().replace(/[^a-z0-9]+/g, "");

/** ¿Lo escrito en la observación nombra a este externo? Por su nombre, por su empresa o por los dos juntos. */
export function nombraA(texto, acceso) {
  const t = nombreLlano(texto);
  if (t.length < 2 || !acceso) return false;
  const n = nombreLlano(acceso.nombre), e = nombreLlano(acceso.empresa);
  return t === n || (!!e && (t === e || t === n + e || t === e + n));
}

const ES_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const esCorreo = t => ES_CORREO.test(String(t || "").trim());

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MESES_LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
// El día EN ECUADOR (UTC−5, sin horario de verano): lo que se marcó a las nueve de la noche es de ese día.
const diaDeAca = f => {
  const s = String(f || "");
  if (s.length <= 10) return s;
  const t = new Date(s).getTime();
  return Number.isFinite(t) ? new Date(t - 5 * 3600 * 1000).toISOString().slice(0, 10) : s.slice(0, 10);
};
const partes = fecha => diaDeAca(fecha).split("-").map(Number);
/** «20 dic», de «2026-12-20». */
export function diaCorto(fecha) {
  const [a, m, d] = partes(fecha);
  return a && m && d ? `${d} ${MESES[m - 1]}` : "";
}
/**
 * El día, en Ecuador, de un momento guardado en la base: «2026-12-17T01:30:00+00:00»
 * es todavía el 16 a la noche. Una fecha sola («2026-12-16») queda como está.
 */
export function diaDeUnMomento(momento) {
  const texto = String(momento || "");
  if (!texto.includes("T")) return texto.slice(0, 10);
  const n = Date.parse(texto);
  return Number.isFinite(n) ? new Date(n - 5 * 3600 * 1000).toISOString().slice(0, 10) : "";
}
/** «20/12/2026», como escribe Hernán las fechas: para lo que se lee adentro de FOREMAN. */
export function diaConBarras(fecha) {
  const [a, m, d] = partes(fecha);
  return a && m && d ? `${d}/${m}/${a}` : "";
}
/** «14 de diciembre de 2026». */
export function diaLargo(fecha) {
  const [a, m, d] = partes(fecha);
  return a && m && d ? `${d} de ${MESES_LARGOS[m - 1]} de ${a}` : "";
}

/** En qué está el enlace de un externo: si sirve hoy, y cómo decirlo. Vale todo el día en que vence. */
export function enlaceDelExternoDice(acceso, hoy) {
  if (!acceso?.token) return { vale: false, dice: "no tiene enlace" };
  if (acceso.cortado_at) return { vale: false, cortado: true, dice: "su enlace está desactivado" };
  const vence = acceso.vence_el ? String(acceso.vence_el).slice(0, 10) : "";
  if (vence && hoy && vence < hoy) return { vale: false, vencido: true, dice: `su enlace venció el ${diaConBarras(vence)}` };
  return { vale: true, dice: vence ? `enlace hasta el ${diaConBarras(vence)}` : "enlace sin vencimiento" };
}

// Lo cancelado no es de nadie. A un punto le FALTA mientras nadie lo marcó terminado: está por arreglar. Terminado,
// ESPERA EL VISTO BUENO hasta estar cerrado; y está sin cerrar mientras le pase una cosa o la otra
// (estadosDelPunto.js; Hernán, 25/12/2026).
const viva = o => !!o && o.estado !== "anulada";
const porArreglar = o => o.estado === "abierta" || o.estado === "en_proceso";

/**
 * A quiénes se les puede mandar la lista, con lo que tiene cada uno.
 *
 * @param observaciones  las de la lista, todas
 * @param responsables   { [observacion_id]: [{ usuario_id, nombre }] } (observaciones.js → responsablesDe)
 * @param usuarios       los del equipo: [{ id, nombre, email, activo }]
 * @param accesos        los externos del proyecto: [{ id, nombre, empresa, email, token, vence_el, cortado_at, ultima_apertura_at }]
 * @param avisos         lo ya mandado de esta lista: [{ usuario_id, acceso_id, created_at }]
 * @returns { equipo, externos, sueltos, sinNadie, libres }
 *   equipo y externos: [{ tipo, id, nombre, empresa, email, puntos, faltan, esperan, sinCerrar, porArreglar, mandadoEl, … }]
 *   sueltos: nombres escritos a mano que no son de ningún externo: [{ nombre, puntos, faltan, esperan, sinCerrar, porArreglar, ids }]
 *   sinNadie: cuántos puntos no tienen a nadie; libres: los externos del proyecto que no figuran en la lista
 */
export function aQuienesMandar({ observaciones = [], responsables = {}, usuarios = [], accesos = [], avisos = [], hoy = "" } = {}) {
  const vivas = (Array.isArray(observaciones) ? observaciones : []).filter(viva);
  const ultimo = filtro => (Array.isArray(avisos) ? avisos : []).filter(filtro).map(a => String(a.created_at || "")).sort().pop() || null;
  const cuenta = puntos => ({
    puntos: puntos.length, faltan: puntos.filter(estaPorResolver).length, esperan: puntos.filter(esperaElVistoBueno).length,
    sinCerrar: puntos.filter(leFaltaAlPunto).length, porArreglar: puntos.filter(porArreglar).length,
  });
  const enOrden = filas => filas.sort((a, b) => b.porArreglar - a.porArreglar || b.sinCerrar - a.sinCerrar || b.puntos - a.puntos || a.nombre.localeCompare(b.nombre, "es"));

  // Los del equipo: los de la lista de responsables; si no hay ninguno, el responsable de antes.
  const delEquipo = new Map();
  const sumar = (id, nombre, o) => {
    if (id == null) return;
    const clave = String(id);
    if (!delEquipo.has(clave)) delEquipo.set(clave, { id: Number(id), nombre: prolijo(nombre), puntos: [] });
    delEquipo.get(clave).puntos.push(o);
  };
  let sinNadie = 0;
  const aMano = new Map();
  for (const o of vivas) {
    const suyos = ((responsables || {})[o.id] || []).filter(r => r && r.usuario_id != null);
    if (suyos.length) suyos.forEach(r => sumar(r.usuario_id, r.nombre, o));
    else if (o.responsable_id != null) sumar(o.responsable_id, o.responsable_nombre, o);
    const escrito = prolijo(o.responsable_externo);
    if (escrito) {
      const clave = nombreLlano(escrito) || escrito.toLowerCase();
      if (!aMano.has(clave)) aMano.set(clave, { nombre: escrito, puntos: [] });
      aMano.get(clave).puntos.push(o);
    }
    if (!suyos.length && o.responsable_id == null && !escrito) sinNadie += 1;
  }

  const equipo = enOrden([...delEquipo.values()].map(g => {
    const u = (usuarios || []).find(x => x && String(x.id) === String(g.id));
    return { tipo: "equipo", id: g.id, nombre: prolijo(u?.nombre) || g.nombre || "Alguien del equipo", empresa: "", email: prolijo(u?.email), activo: u ? u.activo !== false : true,
      ...cuenta(g.puntos), mandadoEl: ultimo(a => a.usuario_id != null && String(a.usuario_id) === String(g.id)) };
  }));

  // Lo escrito a mano: de cada externo que se llame así; si no es de ninguno, queda suelto.
  const delExterno = new Map();
  const sueltos = [];
  for (const g of aMano.values()) {
    const quienes = (accesos || []).filter(a => a && nombraA(g.nombre, a));
    if (!quienes.length) { sueltos.push({ tipo: "suelto", nombre: g.nombre, ...cuenta(g.puntos), ids: g.puntos.map(o => o.id) }); continue; }
    for (const a of quienes) {
      if (!delExterno.has(a.id)) delExterno.set(a.id, { acceso: a, puntos: new Map() });
      g.puntos.forEach(o => delExterno.get(a.id).puntos.set(o.id, o));
    }
  }
  const externos = enOrden([...delExterno.values()].map(({ acceso, puntos }) => ({
    tipo: "externo", id: acceso.id, acceso, nombre: prolijo(acceso.nombre), empresa: prolijo(acceso.empresa), email: prolijo(acceso.email),
    ...cuenta([...puntos.values()]), enlace: enlaceDelExternoDice(acceso, hoy), abrioEl: acceso.ultima_apertura_at || null,
    mandadoEl: ultimo(a => a.acceso_id != null && String(a.acceso_id) === String(acceso.id)),
  })));

  return { equipo, externos, sueltos: enOrden(sueltos), sinNadie, libres: (accesos || []).filter(a => a && !delExterno.has(a.id)) };
}

/** Por qué a esta persona no se le puede mandar por correo, o "" si se puede. */
export function porQueNoPorCorreo(fila) {
  if (!fila) return "";
  if (fila.tipo === "equipo") {
    if (!fila.activo) return "Ya no está activo en el equipo.";
    return esCorreo(fila.email) ? "" : "No tiene correo en su ficha: la ve al entrar a FOREMAN.";
  }
  if (fila.tipo === "externo") {
    if (!fila.enlace?.vale) {
      if (fila.enlace?.cortado) return "Su enlace está desactivado: activalo en Documentos → Externos.";
      const dice = String(fila.enlace?.dice || "su enlace venció");
      return `${dice.charAt(0).toUpperCase()}${dice.slice(1)}: extendelo para que pueda entrar.`;
    }
    return esCorreo(fila.email) ? "" : "No tiene correo: ponéselo, o copiá el enlace y mandáselo vos.";
  }
  return "Todavía no tiene enlace.";
}

/**
 * A quién se le manda si nadie toca nada: al que tiene algo por arreglar, se le
 * puede mandar y todavía no se le mandó esta lista. Volver a mandársela es un
 * recordatorio: se tilda a mano.
 */
export const vaMarcado = fila => !!fila && fila.porArreglar > 0 && !fila.mandadoEl && !porQueNoPorCorreo(fila);

/** «faltan 2 de 3 · 1 espera visto bueno», «falta 1 de 1», «todo terminado · 3 esperan visto bueno», «sus 3 están cerrados». */
export function cuantoLeFalta(fila) {
  const { puntos = 0, faltan = 0, esperan = 0 } = fila || {};
  return faltanYEsperanDice({ total: puntos, faltan, esperan }, { minuscula: true }) || (puntos === 1 ? "el suyo está cerrado" : `sus ${puntos} están cerrados`);
}

/** La dirección que se le manda a un externo: la de siempre, la de sus documentos. */
export const enlaceDe = (acceso, origen) => `${String(origen || "").replace(/\/+$/, "")}/?docs=${acceso?.token || ""}`;

/** El mensaje para mandarle el enlace por WhatsApp o por donde sea. Se le habla de usted, como en el correo. */
export function mensajeConElEnlace({ nombre = "", proyecto = "", puntos = 0, enlace = "" } = {}) {
  return [
    `Hola${nombre ? `, ${prolijo(nombre)}` : ""}. Le paso la lista de entrega (punch list)${proyecto ? ` de ${prolijo(proyecto)}` : ""}${puntos ? `: tiene ${puntos} ${puntos === 1 ? "punto" : "puntos"} a su cargo` : ""}.`,
    "Con este enlace, que es personal, ve la lista completa, sube la foto de cómo quedó cada punto suyo y lo marca terminado:",
    enlace,
  ].join("\n");
}

// ── Lo que lee el externo en su página ───────────────────────────────────────

const ES_FOTO = /\.(jpe?g|png|webp|heic|heif)$/i;
const EXTENSION_DE = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/heic": ".heic", "image/heif": ".heif" };

/**
 * El nombre con el que sube una foto. Algunos teléfonos la entregan sin
 * extensión, o con una que el servidor no reconoce («.jfif»): si el archivo es
 * una foto de un tipo conocido, se le pone la extensión de ese tipo.
 */
export function nombreParaSubir(nombre, tipo) {
  const n = String(nombre || "").trim();
  if (ES_FOTO.test(n)) return n;
  const extension = EXTENSION_DE[String(tipo || "").toLowerCase()];
  return extension ? `${n.replace(/\.[^./]*$/, "") || "foto"}${extension}` : n;
}

/**
 * El estado de un punto, como lo lee quien lo arregla: los mismos cinco, con las mismas palabras, que ve el equipo
 * (estadosDelPunto.js). El servidor manda cuál es en `estadoDelPunto`.
 * @returns {{ dice, tinta, pista }}
 */
export function estadoParaElExterno(punto) {
  const e = ESTADOS_DEL_PUNTO[punto?.estadoDelPunto] || ESTADOS_DEL_PUNTO.abierta;
  return { dice: e.label, tinta: e.tinta, pista: e.pista };
}

/**
 * «Faltan 8 de 11 · 2 esperan visto bueno», de la lista entera que ve. Falta lo que nadie marcó terminado; lo
 * terminado espera el visto bueno (el servidor manda `faltan` y `esperan`: api/_entregaDelExterno.js).
 */
export function cuantoFaltaDeLaLista(lista) {
  const { total = 0 } = lista || {};
  if (!total) return "";
  return faltanYEsperanDice(lista) || (total === 1 ? "El único punto está cerrado." : `Los ${total} puntos están cerrados.`);
}

/** ¿La lista que ve está completa? Todos sus puntos cerrados: ni falta ninguno ni espera el visto bueno. */
export const estaCompleta = lista => !!lista && Number(lista.total) > 0 && !Number(lista.faltan) && !Number(lista.esperan);

/** «Tenés 3 puntos a tu cargo: 2 por arreglar.» */
export function loSuyoDice(lista) {
  const { mios = 0, meFaltan = 0, porHacer = 0 } = lista || {};
  if (!mios) return "";
  const tenes = `Tenés ${mios} ${mios === 1 ? "punto" : "puntos"} a tu cargo`;
  if (porHacer) return `${tenes}: ${porHacer} por arreglar.`;
  if (meFaltan) return `${tenes}: ya ${mios === 1 ? "lo marcaste" : "los marcaste"}, falta el visto bueno.`;
  return `${tenes}: ${mios === 1 ? "ya está cerrado" : "ya están cerrados"}.`;
}

/** En qué quedó un punto suyo, en una línea. Qué le falta (`queLeFalta`) y por qué se canceló (`motivo`) los manda el servidor. */
export function enQueQuedo(punto) {
  if (!punto?.mio) return "";
  const estado = punto.estadoDelPunto;
  if (estado === "cancelada") return `Cancelada: no se hace.${punto.motivo ? ` Motivo: ${punto.motivo}` : ""}`;
  if (estado === "cerrada") return "Cerrada: ya tiene el visto bueno.";
  if (estado === "terminada") {
    const cuando = punto.resueltaEl ? ` el ${diaCorto(diaDeUnMomento(punto.resueltaEl))}` : "";
    // El «todavía no» del cliente va en su propio renglón, con lo que escribió: acá se dice solo lo que falta además.
    const falta = punto.cliente && punto.cliente.conforme === false
      ? (punto.estado === "verificada" ? "" : "Falta también el visto bueno del equipo")
      : punto.queLeFalta;
    return `Terminada${cuando}${punto.resueltaPor ? ` por ${punto.resueltaPor}` : ""}.${falta ? ` ${falta}.` : ""}`;
  }
  return "";
}

/** Lo que se le dice cuando el equipo le devolvió un punto: cuándo y, si lo escribieron, por qué. */
export function devueltoDice(devuelto) {
  if (!devuelto) return "";
  const dia = diaCorto(diaDeUnMomento(devuelto.el));
  const motivo = String(devuelto.motivo || "").trim();
  return `El equipo lo revisó${dia ? ` el ${dia}` : ""} y no quedó bien${motivo ? `: «${motivo}»` : "."}`;
}

/** Qué le falta para poder marcarlo, dicho al tocar «Ya lo arreglé» sin la foto. Si se lo devolvieron y ya había subido una, hace falta otra. */
export const faltaLaFotoDice = punto => (punto?.devuelto && punto.despues?.length
  ? "Subí una foto nueva de cómo quedó: la anterior ya la vio el equipo."
  : "Subí primero la foto de cómo quedó: con la foto, el equipo le da el visto bueno.");
