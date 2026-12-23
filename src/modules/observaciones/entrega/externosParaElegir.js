// LOS EXTERNOS PARA ELEGIR en «¿Quién lo arregla?»: reglas, sin pantalla ni base.
//
// Hernán, 23/12/2026: «Cuando se incluyan proveedores externos se vayan
// grabando y estén en un dropdown.»
//
// Hasta ese día el Externo de un punto se escribía a mano cada vez, y lo
// escrito no quedaba en ningún lado para la próxima. Ahora se elige de una
// lista, y lo que se escribe nuevo queda guardado.
//
// QUÉ SE OFRECE, Y EN QUÉ ORDEN:
//  1. DE ESTE PROYECTO: los que ya están escritos en algún punto del proyecto
//     —primero el que más puntos tiene— y sus Externos con enlace (Documentos →
//     Externos). Son pocos y son los que se repiten: van arriba, sin escribir.
//  2. PROVEEDORES: la lista de proveedores de FOREMAN, la misma de Caja chica y
//     de las órdenes de compra, por orden alfabético.
//
// DÓNDE QUEDA GUARDADO LO NUEVO: en esa misma lista de proveedores
// (datosDeExternos.js). No hay otra lista aparte: un proveedor es uno solo en
// todo FOREMAN, y así el que se escribe en un proyecto está para elegir en los
// demás. Va solo lo que se escribe nuevo: elegir uno de la lista no agrega
// nada, y una búsqueda a medias tampoco (loQueQueda).
//
// EN EL PUNTO SE GUARDA EL NOMBRE, como siempre (`responsable_externo`). Un
// punto es de un Externo con enlace cuando dice su nombre o el de su empresa
// (responsablesDeEntrega.js → nombraA): por eso, al elegir a uno con enlace se
// escribe su nombre tal como está en su enlace.
import { nombreLlano } from "./responsablesDeEntrega.js";

const prolijo = t => String(t || "").replace(/\s+/g, " ").trim();

/** Con menos letras que estas, lo escrito no se guarda en la lista: todavía no es un nombre. */
export const LETRAS_PARA_GUARDARLO = 3;

/**
 * La lista para elegir, ya en orden y sin repetidos. Dos nombres son el mismo
 * sin mirar tildes, mayúsculas, espacios ni signos.
 *
 * @param escritos     lo escrito en los puntos del proyecto, uno por punto: ["Gasfitero López", "gasfitero lopez", …]
 * @param accesos      los Externos del proyecto: [{ nombre, empresa, cortado_at }]. El desactivado no se ofrece.
 * @param proveedores  los de FOREMAN: [{ nombre }]
 * @returns [{ nombre, de: "proyecto" | "proveedor", veces, conEnlace, empresa }]
 */
export function opcionesDeExterno({ escritos = [], accesos = [], proveedores = [] } = {}) {
  const delProyecto = new Map();
  for (const t of Array.isArray(escritos) ? escritos : []) {
    const nombre = prolijo(t), clave = nombreLlano(nombre);
    if (clave.length < 2) continue;
    const ya = delProyecto.get(clave);
    if (ya) ya.veces += 1;
    else delProyecto.set(clave, { nombre, de: "proyecto", veces: 1, conEnlace: false, empresa: "" });
  }
  for (const a of Array.isArray(accesos) ? accesos : []) {
    if (!a || a.cortado_at) continue;
    const nombre = prolijo(a.nombre), clave = nombreLlano(nombre);
    if (clave.length < 2) continue;
    const ya = delProyecto.get(clave);
    // Se muestra como está en su enlace: es el nombre que hace que el punto sea suyo.
    if (ya) Object.assign(ya, { nombre, conEnlace: true, empresa: prolijo(a.empresa) });
    else delProyecto.set(clave, { nombre, de: "proyecto", veces: 0, conEnlace: true, empresa: prolijo(a.empresa) });
  }
  const primero = [...delProyecto.values()]
    .sort((a, b) => b.veces - a.veces || Number(b.conEnlace) - Number(a.conEnlace) || a.nombre.localeCompare(b.nombre, "es"));

  const vistos = new Set(delProyecto.keys());
  const despues = [];
  for (const p of Array.isArray(proveedores) ? proveedores : []) {
    const nombre = prolijo(p?.nombre), clave = nombreLlano(nombre);
    if (clave.length < 2 || vistos.has(clave)) continue;
    vistos.add(clave);
    despues.push({ nombre, de: "proveedor", veces: 0, conEnlace: false, empresa: "" });
  }
  despues.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  return [...primero, ...despues];
}

/**
 * Lo que se ofrece para lo que se está escribiendo. Sin nada escrito, todo. Si
 * no, los que tienen todas las palabras escritas, en cualquier orden y sin
 * mirar tildes ni mayúsculas —«ruiz carp» encuentra «Carpintería Ruiz»—, en el
 * nombre o en la empresa. Los del proyecto siguen arriba; adentro de cada
 * grupo, primero el que empieza así.
 */
export function queOfrecer(opciones = [], texto = "", tope = 80) {
  const lista = Array.isArray(opciones) ? opciones : [];
  const palabras = prolijo(texto).split(" ").map(nombreLlano).filter(Boolean);
  if (!palabras.length) return lista.slice(0, tope);
  const entero = palabras.join("");
  const con = [];
  for (const o of lista) {
    const nombre = nombreLlano(o.nombre), todo = nombre + nombreLlano(o.empresa);
    if (!palabras.every(p => todo.includes(p))) continue;
    con.push({ o, lugar: nombre.startsWith(entero) ? 0 : 1 });
  }
  const grupo = x => (x.o.de === "proyecto" ? 0 : 1);
  return con.sort((a, b) => grupo(a) - grupo(b) || a.lugar - b.lugar).map(x => x.o).slice(0, tope);
}

/** ¿Lo escrito ya es uno de la lista? Sin mirar tildes, mayúsculas, espacios ni signos. */
export function estaEnLaLista(texto, opciones = []) {
  const t = nombreLlano(texto);
  return !!t && (Array.isArray(opciones) ? opciones : []).some(o => nombreLlano(o.nombre) === t);
}

/**
 * ¿Lo escrito se guarda en la lista de proveedores? Cuando es un nombre —tres
 * letras o más— y todavía no figura en la lista de proveedores. Que no se
 * parezca a uno que ya está lo mira después lib/proveedores.js, al guardarlo.
 * @param proveedores  los de FOREMAN: [{ nombre }]
 */
export function seGuardaEnLaLista(texto, proveedores = []) {
  const t = nombreLlano(texto);
  if (t.length < LETRAS_PARA_GUARDARLO) return false;
  return !(Array.isArray(proveedores) ? proveedores : []).some(p => nombreLlano(p?.nombre) === t);
}

/**
 * Qué queda al irse del casillero con algo escrito y sin haber elegido de la lista.
 *
 *   · Nada escrito: no cambia nada. Abrir la lista para mirar no borra al que estaba.
 *   · Es uno de la lista: ese, escrito como está en la lista.
 *   · Si no: lo escrito, tal cual. Y va a la lista de proveedores solo si es un nombre —tres letras o más— que no
 *     encuentra a nadie. Lo que todavía encuentra nombres puede ser una búsqueda a medias —«vid»—, y eso no es un
 *     proveedor; para usarlo igual como nuevo está el renglón «Usar «…»».
 *
 * @returns null | { nombre, aLaLista }
 */
export function loQueQueda(texto, opciones = []) {
  const escrito = prolijo(texto), clave = nombreLlano(escrito);
  if (!clave) return null;
  const lista = Array.isArray(opciones) ? opciones : [];
  const igual = lista.find(o => nombreLlano(o.nombre) === clave);
  if (igual) return { nombre: igual.nombre, aLaLista: false };
  return { nombre: escrito, aLaLista: clave.length >= LETRAS_PARA_GUARDARLO && !queOfrecer(lista, escrito, 1).length };
}

/** El renglón chico que acompaña a cada uno en la lista: su empresa, si tiene enlace y en cuántos puntos está. */
export function detalleDe(opcion) {
  if (!opcion) return "";
  const veces = Number(opcion.veces) || 0;
  return [
    opcion.empresa || "",
    opcion.conEnlace ? "con enlace" : "",
    veces ? (veces === 1 ? "en 1 punto" : `en ${veces} puntos`) : "",
  ].filter(Boolean).join(" · ");
}
