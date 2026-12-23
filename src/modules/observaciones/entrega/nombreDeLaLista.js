// EL NOMBRE DE CADA PUNCH LIST, Y DUPLICAR UNO: las reglas (CDE, migración 525).
//
// Hernán, 22/12/2026: «Importante poder duplicar un punch list por si quieres
// proponer dos opciones de gestión... me explico?». Se le llevó dibujado con la
// copia como un borrador que solo veía el equipo, y eligió otra cosa (23/12):
// «ver el cliente las dos op».
//
// DUPLICAR deja DOS LISTAS DE VERDAD, iguales: las ven el equipo, el cliente y
// los Externos, y cada una se sigue completando por su lado. La que no se elige
// se borra con «Borrar la lista».
//
// Como las dos son «del 22 de diciembre», cada una lleva su NOMBRE: «Opción A»,
// «Opción B». Se guarda en la nota del recorrido (`obra_recorridas.nota`), que
// una lista de entrega nunca usó. Una lista sola no necesita nombre.
//
// No trae nada de otro archivo: lo usan la pantalla, el PDF, el enlace del
// cliente y las pruebas. Las mismas reglas de los nombres las vuelve a mirar la
// base al duplicar (`entrega_lista_duplicar`).

export const SIN_525 = "Falta la migración 525 del CDE en esta base.";
export const LARGO_DEL_NOMBRE = 40;

const ENTREGA = "entrega";
const limpio = t => String(t ?? "").replace(/\s+/g, " ").trim();
/** «Opción A» y «opción a» son el mismo nombre. */
export const mismoNombre = (a, b) => limpio(a).toLowerCase() === limpio(b).toLowerCase();

/** El nombre de un punch list. La nota de un recorrido interno o con el cliente es otra cosa: no es un nombre. */
export const nombreDeLaLista = recorrida => (recorrida?.tipo === ENTREGA ? limpio(recorrida.nota) : "");

/** «Lista del 22 dic · Opción A»: lo que ya se decía de la lista, con su nombre si tiene. */
export const conSuNombre = (dice, recorrida) => [dice, nombreDeLaLista(recorrida)].filter(Boolean).join(" · ");

/**
 * Las listas del mismo día que tienen nombre, en el orden de sus nombres:
 * «Opción A» antes que «Opción B», en la pantalla, en el enlace del cliente y en
 * el del Externo. Sin esto la copia, que es la más nueva, saldría primera. Lo
 * demás queda donde estaba: solo cambian de lugar entre ellas.
 * @param nombreDe  cómo se lee el nombre de cada una (el enlace del Externo lo trae ya leído)
 */
export function enOrdenDeNombre(listas = [], nombreDe = nombreDeLaLista) {
  const sale = [...(Array.isArray(listas) ? listas : [])];
  const porDia = new Map();
  sale.forEach((lista, lugar) => {
    const nombre = lista ? limpio(nombreDe(lista)) : "";
    if (!nombre) return;
    const dia = String(lista.fecha || "");
    if (!porDia.has(dia)) porDia.set(dia, []);
    porDia.get(dia).push({ lugar, lista, nombre });
  });
  for (const delDia of porDia.values()) {
    if (delDia.length < 2) continue;
    const lugares = delDia.map(x => x.lugar);
    [...delDia].sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { numeric: true, sensitivity: "base" }))
      .forEach((x, i) => { sale[lugares[i]] = x.lista; });
  }
  return sale;
}

/** Hay otra lista de entrega en ese proyecto: ahí un nombre ayuda a no confundirlas. */
export const hayOtraLista = (recorridas = [], recorrida = null) => (Array.isArray(recorridas) ? recorridas : [])
  .some(r => r && r.tipo === ENTREGA && r.id !== recorrida?.id);

/** Los nombres que ya tienen las OTRAS listas de entrega de ese proyecto. */
export const nombresDeLasOtras = (recorridas = [], recorrida = null) => (Array.isArray(recorridas) ? recorridas : [])
  .filter(r => r && r.tipo === ENTREGA && r.id !== recorrida?.id && (recorrida?.lead_id == null || r.lead_id == null || r.lead_id === recorrida.lead_id))
  .map(nombreDeLaLista).filter(Boolean);

const LETRAS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/**
 * Los dos nombres que se proponen al duplicar: la lista conserva el suyo —o
 * pasa a ser «Opción A»— y la copia toma la primera «Opción» libre.
 * @returns { nombre, copia }
 */
export function nombresParaDuplicar(recorrida, recorridas = []) {
  const tomados = nombresDeLasOtras(recorridas, recorrida);
  const libre = (...ademas) => {
    for (const letra of LETRAS) {
      const n = `Opción ${letra}`;
      if (![...tomados, ...ademas].some(t => mismoNombre(t, n))) return n;
    }
    return "";
  };
  const nombre = nombreDeLaLista(recorrida) || libre();
  return { nombre, copia: libre(nombre) };
}

const LARGO = `El nombre es demasiado largo (${LARGO_DEL_NOMBRE} letras como mucho).`;
const REPETIDO = "En este proyecto ya hay otra lista con ese nombre: poné uno distinto.";

/** Por qué un nombre no sirve para una lista, o nada. Vacío sirve: es sacarle el nombre. */
export function porQueNoEsNombre(nombre, lasOtras = []) {
  const n = limpio(nombre);
  if (n.length > LARGO_DEL_NOMBRE) return LARGO;
  if (n && lasOtras.some(t => mismoNombre(t, n))) return REPETIDO;
  return "";
}

/**
 * Por qué no se puede duplicar con esos dos nombres, o nada. Dice lo mismo que
 * la base: la pantalla lo avisa antes de pedirlo.
 * @param puntos    cuántos puntos tiene la lista (si se sabe)
 * @param lasOtras  los nombres de las otras listas del proyecto
 */
export function porQueNoSeDuplica({ nombre, copia, puntos = null } = {}, lasOtras = []) {
  const suyo = limpio(nombre), otra = limpio(copia);
  if (puntos === 0) return "La lista no tiene ningún punto: no hay qué duplicar.";
  if (!suyo) return "Poné cómo se llama esta lista, para no confundirla con su copia.";
  if (!otra) return "Poné cómo se llama la copia, para no confundirla con esta.";
  if (suyo.length > LARGO_DEL_NOMBRE || otra.length > LARGO_DEL_NOMBRE) return LARGO;
  if (mismoNombre(suyo, otra)) return "Las dos listas no se pueden llamar igual.";
  if (lasOtras.some(t => mismoNombre(t, suyo) || mismoNombre(t, otra))) return REPETIDO;
  return "";
}

/** Lo que se dice cuando ya se duplicó, arriba de la copia, que es la que queda a la vista. */
export function seDuplicoDice({ nombre = "", copia = "", puntos = 0, fotos = 0 } = {}) {
  const tiene = [puntos === 1 ? "el mismo punto" : `los mismos ${puntos} puntos`, fotos === 1 ? "con su foto" : fotos ? "con sus fotos" : ""].filter(Boolean).join(", ");
  return `Esta es la copia, «${copia}»: tiene ${tiene}. La original quedó como «${nombre}». Las dos las ven el equipo, el cliente y los Externos; la que no se elija se borra con «Borrar la lista».`;
}
