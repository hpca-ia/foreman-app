// LA COTIZACIÓN ENTRA CON SUS CAPÍTULOS Y SUBCAPÍTULOS.
//
// Hernán, 2/12/2026, con una cotización de dos hojas y cinco secciones en cada
// una: «no las leyó como subcapítulos… están en dos hojas y no las divide».
// Entraba toda junta en un solo capítulo. Ahora NOVA dice además de qué hoja y
// de qué sección es cada rubro; el panel muestra cómo viene dividida, y quien
// la sube elige a qué capítulo del presupuesto va cada hoja. Cada sección
// entra como subcapítulo.
//
// EL TERCER NIVEL NO ENTRA. Esa cotización trae tres niveles de títulos: la
// hoja, la sección (A, B, C…) y otro adentro (1, 2, 3…). FOREMAN tiene
// capítulo y subcapítulo, y Hernán eligió juntar: los rubros de «1» y «2»
// quedan juntos en su sección, en su orden, y ese título no se guarda.
//
// Sin base de datos: recibe lo leído y devuelve qué se escribe.

import { subcapitulosDe } from "./subcapitulos.js";
import { lugarDelRubroNuevo } from "./moverEnGrupo.js";

const limpio = t => String(t ?? "").replace(/\s+/g, " ").trim();

/** La hoja de un rubro leído, o "" si la cotización no trae hojas. */
export const hojaDe = r => limpio(r?.hoja);
/** La sección de un rubro leído, o "" si no está bajo ningún título. */
export const seccionDe = r => limpio(r?.seccion);

/** Lo que se le agrega al pedido de lectura para que NOVA diga de dónde sale cada rubro. */
export const PEDIDO_DE_TITULOS = ' ADEMAS, en cada rubro pon de donde sale, en dos campos: "hoja" y "seccion". "hoja" es el nombre de la hoja del Excel, o de la parte principal del documento, donde esta el rubro, tal como esta escrito; si el documento tiene una sola hoja o parte con rubros, va null. "seccion" es el TITULO del grupo que contiene al rubro dentro de su hoja, tal como esta escrito, con su letra o numero si lo tiene (por ejemplo "A RED DE BAJO VOLTAJE"). Si dentro de ese grupo hay titulos de mas niveles, NO los uses: "seccion" es siempre el titulo del PRIMER nivel dentro de la hoja. Si los rubros no vienen agrupados bajo titulos, va null. No inventes titulos, no los traduzcas y no los resumas.';

/**
 * Cómo viene dividida una cotización leída: sus hojas, en el orden en que
 * aparecen, y las secciones de cada una.
 *
 * `hay` dice si hay algo que dividir: dos hojas o más, o alguna sección. Una
 * cotización de una hoja sin títulos entra como siempre, a un capítulo.
 *
 * @returns { hay, hojas: [{ nombre, rubros, sueltos, secciones: [{ nombre, rubros }] }] }
 */
export function divisionDe(rubros = []) {
  const hojas = [];
  rubros.forEach(r => {
    const h = hojaDe(r), s = seccionDe(r);
    let hoja = hojas.find(x => x.nombre === h);
    if (!hoja) hojas.push(hoja = { nombre: h, rubros: 0, sueltos: 0, secciones: [] });
    hoja.rubros++;
    if (!s) { hoja.sueltos++; return; }
    let seccion = hoja.secciones.find(x => x.nombre === s);
    if (!seccion) hoja.secciones.push(seccion = { nombre: s, rubros: 0 });
    seccion.rubros++;
  });
  return { hay: hojas.length > 1 || hojas.some(h => h.secciones.length > 0), hojas };
}

/**
 * Qué se escribe al entrar dividida.
 *
 * Cada rubro va al capítulo de su hoja —uno que ya está, o uno nuevo, que
 * entra al final— y al subcapítulo de su sección. Un subcapítulo que el
 * capítulo ya tiene con ese nombre recibe los rubros; los nuevos entran al
 * final, en el orden en que aparecen en la cotización. Los rubros que ya
 * estaban no se mueven.
 *
 * @param rubros    los de la cotización, ya revisados, en su orden
 * @param destinos  { [hoja]: nombre del capítulo al que va }
 * @param capitulos los del presupuesto: [{ nombre, orden, subcapitulos? }]
 * @param items     los rubros que el presupuesto ya tiene
 * @returns { capitulos, nuevos: [nombres de los capítulos que se crean],
 *            filas: [{ rubro, capitulo, subcapitulo, orden }] }
 */
export function planDeEntrada({ rubros = [], destinos = {}, capitulos = [], items = [] }) {
  const caps = capitulos.map(c => ({ ...c }));
  const nuevos = [], siguiente = new Map(), subs = new Map();
  const filas = rubros.map(r => {
    const nombre = limpio(destinos[hojaDe(r)]) || "COTIZACIÓN PROVEEDOR";
    let cap = caps.find(c => c.nombre === nombre);
    if (!cap) {
      cap = { nombre, orden: Math.max(0, ...caps.map(c => Number(c.orden) || 0)) + 1 };
      caps.push(cap); nuevos.push(nombre);
    }
    const suyos = items.filter(i => i.capitulo === nombre);
    const sub = seccionDe(r);
    if (sub) {
      if (!subs.has(nombre)) subs.set(nombre, subcapitulosDe(cap, suyos));
      const lista = subs.get(nombre);
      if (!lista.includes(sub)) lista.push(sub);
      cap.subcapitulos = [...lista];
    }
    if (!siguiente.has(nombre)) siguiente.set(nombre, lugarDelRubroNuevo(suyos));
    const lugar = siguiente.get(nombre);
    siguiente.set(nombre, lugar + 1);
    return { rubro: r, capitulo: nombre, subcapitulo: sub, orden: cap.orden * 1000 + lugar };
  });
  return { capitulos: caps, nuevos, filas };
}
