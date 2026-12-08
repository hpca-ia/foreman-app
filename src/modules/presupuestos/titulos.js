// LOS TÍTULOS GENERALES DEL PRESUPUESTO.
//
// Hernán, 7/12/2026: «el presupuesto tiene capítulos y unos títulos
// generales... "otros", "instalaciones hidrosanitarias", etc. Esos también se
// deben poder arreglar, esos serían los títulos que pueden variarse o crear
// más, de ahí nacen los capítulos y subcapítulos».
//
// Hasta ahora un título era solo el nombre de la hoja del Excel de donde vino
// el presupuesto: se podía mover entero y nada más. Acá están las cuentas para
// cambiarle el nombre, crear uno, agregarle capítulos, pasarle capítulos de
// otro y quitarlo.
//
// DÓNDE VIVE UN TÍTULO. No tiene tabla ni columna: es lo que va antes de
// " · " en el nombre de cada uno de sus capítulos («INSTALACIONES · AGUA
// FRÍA»). Por eso cambiarle el nombre a un título es cambiárselo a sus
// capítulos, y un título existe mientras tenga al menos uno. Los capítulos sin
// " · " no tienen título: se ven juntos bajo «Otros».
//
// Sin base de datos a propósito: entran nombres, sale un plan —qué capítulos
// cambian de nombre y en qué orden quedan todos— y lo aplica la pantalla.

import { SEPARADOR_BLOQUE, bloqueDe } from "./estructura.js";
import { juntarPorHoja } from "./moverEnGrupo.js";

const limpio = t => String(t ?? "").replace(/\s+/g, " ").trim();

/**
 * Un título, como se guarda: sin espacios de más y sin el separador adentro
 * (un « · » en medio partiría el título en dos al volver a leerlo).
 */
export const tituloLimpio = t => limpio(String(t ?? "").replace(/\s*·\s*/g, " - "));

/** El nombre del capítulo sin su título adelante. */
export function sinTitulo(nombre) {
  const t = String(nombre ?? "");
  return bloqueDe(t) ? t.slice(t.indexOf(SEPARADOR_BLOQUE) + SEPARADOR_BLOQUE.length).trim() : t.trim();
}

/** El nombre completo de un capítulo: su título adelante. `capitulo` va SIN título. */
export function nombreCompleto(titulo, capitulo) {
  const t = tituloLimpio(titulo), c = limpio(capitulo);
  return t ? `${t}${SEPARADOR_BLOQUE}${c}` : c;
}

/** El mismo capítulo bajo otro título ("" = sin título). */
export const conTitulo = (titulo, nombre) => nombreCompleto(titulo, sinTitulo(nombre));

/** Los títulos que hay, en el orden en que aparecen. "" es «sin título». */
export const titulosDe = nombres => [...new Set(nombres.map(bloqueDe))];

// Dos títulos son el mismo aunque cambien las mayúsculas o las tildes: escribir
// «instalaciones» cuando ya existe «INSTALACIONES» no crea un título aparte.
const llave = t => tituloLimpio(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** El título como ya está escrito en el presupuesto, si existe; si no, el que se escribió, limpio. */
export const tituloQueYaEsta = (nombres, titulo, salvo = null) =>
  titulosDe(nombres).find(t => t && t !== salvo && llave(t) === llave(titulo)) ?? tituloLimpio(titulo);

const donde = nombre => (bloqueDe(nombre) ? `en «${bloqueDe(nombre)}»` : "sin título");
const yaHay = nombre => `Ya hay un capítulo «${sinTitulo(nombre)}» ${donde(nombre)}: cambiale el nombre a uno de los dos antes.`;

/**
 * CAMBIARLE EL NOMBRE A UN TÍTULO, ponérselo a los capítulos que no tienen, o
 * quitarlo (`nuevo` vacío): los capítulos quedan, sin título.
 *
 * `suyos` son los capítulos que el título tiene debajo. Si el nombre nuevo es
 * el de otro título que ya existe, pasan a ser de ese.
 *
 * @returns { renombres: [[viejo, nuevo]], orden: [todos, ya con su nombre nuevo] } o { error }
 */
export function cambiarTitulo(nombres, suyos, nuevo) {
  const es = new Set(suyos);
  // Si es el nombre de OTRO título, se usa como ese ya está escrito. El propio
  // sí se puede volver a escribir distinto: es la manera de corregirle una tilde.
  const titulo = tituloQueYaEsta(nombres, nuevo, bloqueDe(suyos[0] ?? ""));
  const renombres = nombres.filter(n => es.has(n)).map(n => [n, conTitulo(titulo, n)]).filter(([a, b]) => a !== b);
  if (!renombres.length) return { renombres: [], orden: [...nombres] };
  const mapa = new Map(renombres);
  const quedan = nombres.map(n => mapa.get(n) ?? n);
  const repetido = quedan.find((n, i) => quedan.indexOf(n) !== i);
  if (repetido) return { error: yaHay(repetido) };
  // Cada título con sus capítulos juntos, como los deja la pantalla al abrir.
  return { renombres, orden: juntarPorHoja(quedan) };
}

/**
 * UN CAPÍTULO NUEVO DENTRO DE UN TÍTULO. Entra después del último capítulo de
 * ese título (los que ya estaban no se mueven); si el título todavía no
 * existe, nace con este capítulo, al final del presupuesto.
 *
 * @param capitulo el nombre del capítulo, sin título
 * @returns { nuevo: nombre completo, orden } o { error }
 */
export function capituloNuevoEn(nombres, titulo, capitulo) {
  const c = limpio(capitulo), t = tituloQueYaEsta(nombres, titulo);
  if (!c) return { error: "Escribí el nombre del capítulo." };
  const nuevo = nombreCompleto(t, c);
  if (nombres.includes(nuevo)) return { error: `Ya hay un capítulo «${c}» ${t ? `en «${t}»` : "sin título"}.` };
  // El título se lee del nombre ya armado: si el capítulo trae un « · », manda eso.
  const suTitulo = bloqueDe(nuevo);
  let k = -1;
  nombres.forEach((n, i) => { if (bloqueDe(n) === suTitulo) k = i; });
  return { nuevo, orden: k < 0 ? [...nombres, nuevo] : [...nombres.slice(0, k + 1), nuevo, ...nombres.slice(k + 1)] };
}

/**
 * PASAR CAPÍTULOS A OTRO TÍTULO (o dejarlos sin título, con ""). Los marcados
 * cambian de título y entran, en su orden, después del último capítulo que ya
 * estaba en el de destino; si el título es nuevo, al final. Los que ya eran de
 * ese título no se mueven.
 *
 * @returns { renombres, orden } o { error }
 */
export function pasarATitulo(nombres, marcados, titulo) {
  const t = tituloQueYaEsta(nombres, titulo), es = new Set(marcados);
  const renombres = nombres.filter(n => es.has(n)).map(n => [n, conTitulo(t, n)]).filter(([a, b]) => a !== b);
  if (!renombres.length) return { renombres: [], orden: [...nombres] };
  const mapa = new Map(renombres);
  const llegan = renombres.map(([, b]) => b);
  const resto = nombres.filter(n => !mapa.has(n));
  const repetido = llegan.find((n, i) => resto.includes(n) || llegan.indexOf(n) !== i);
  if (repetido) return { error: yaHay(repetido) };
  let k = -1;
  resto.forEach((n, i) => { if (bloqueDe(n) === t) k = i; });
  const orden = k < 0 ? [...resto, ...llegan] : [...resto.slice(0, k + 1), ...llegan, ...resto.slice(k + 1)];
  return { renombres, orden: juntarPorHoja(orden) };
}

/**
 * CAMBIARLE EL NOMBRE A UN CAPÍTULO SIN SACARLO DE SU TÍTULO. En pantalla el
 * capítulo se ve sin el título adelante, así que lo que se escribe es solo su
 * nombre: el título se le vuelve a poner acá. Vacío o igual, no cambia nada.
 *
 * @param nuevo el nombre nuevo, sin título
 * @returns { renombres, orden } o { error }
 */
export function cambiarNombre(nombres, viejo, nuevo) {
  const c = limpio(nuevo);
  const completo = c ? nombreCompleto(bloqueDe(viejo), c) : viejo;
  if (completo === viejo) return { renombres: [], orden: [...nombres] };
  // Dos capítulos con el mismo nombre serían uno solo: los rubros se mezclan.
  if (nombres.includes(completo)) return { error: yaHay(completo) };
  return { renombres: [[viejo, completo]], orden: juntarPorHoja(nombres.map(n => (n === viejo ? completo : n))) };
}

/**
 * CÓMO QUEDA LA LISTA SI NO TODOS LOS CAMBIOS SE GUARDARON. Con todos, es el
 * orden del plan. Si alguno falló, cada capítulo queda con el nombre que de
 * verdad tiene en la base, y cada título junto: la pantalla nunca muestra un
 * nombre que no se guardó.
 *
 * @param hechos los [viejo, nuevo] del plan que sí se guardaron
 */
export function loQueQuedo(nombres, plan, hechos) {
  if (hechos.length === plan.renombres.length) return [...plan.orden];
  const mapa = new Map(hechos);
  return juntarPorHoja(nombres.map(n => mapa.get(n) ?? n));
}

/** El plan que deja todo como estaba antes de aplicar `plan`: para «Deshacer». */
export const planInverso = (nombres, plan) => ({ renombres: plan.renombres.map(([a, b]) => [b, a]), orden: [...nombres] });
