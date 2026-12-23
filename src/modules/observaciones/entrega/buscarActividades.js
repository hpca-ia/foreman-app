// EL BUSCADOR DE ACTIVIDADES DEL PUNCH LIST: las reglas (CDE).
//
// Hernán, 23/12/2026: «ponme un buscador de las actividades del punch list...
// por nombre».
//
// Se escribe una parte del nombre —lo solicitado— y la lista queda con las
// actividades que lo tienen. No hace falta escribirlo igual: no se miran las
// mayúsculas ni las tildes, y con varias palabras tienen que estar todas, en
// cualquier orden.
//
// SE BUSCA EN LA LISTA ENTERA. La lista abre mirando «Lo que falta», y lo que
// se busca puede estar cerrado o cancelado: al empezar a escribir se pasa a
// «Todos», y al borrar lo escrito vuelve lo que se estaba mirando.
//
// No trae nada de otro archivo: lo usan la pantalla y las pruebas.

const llano = t => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Las palabras que se escribieron, como se comparan: sin mayúsculas ni tildes. */
export const palabrasBuscadas = texto => llano(texto).split(" ").filter(Boolean);

/** Se está buscando algo: hay al menos una letra escrita. */
export const seBusca = texto => palabrasBuscadas(texto).length > 0;

/** El nombre de la actividad tiene todo lo que se escribió. Sin nada escrito, todas lo tienen. */
export function tieneEseNombre(actividad, texto) {
  const nombre = llano(actividad?.titulo);
  return palabrasBuscadas(texto).every(palabra => nombre.includes(palabra));
}

/**
 * Qué se mira al cambiar lo que se busca. Al empezar a escribir, «Todos», y se
 * recuerda lo que se miraba; al borrar, eso vuelve, salvo que mientras tanto se
 * haya elegido otro estado.
 * @param busca   lo de antes: { texto, antes }
 * @param estado  el estado que se está mirando ahora («faltan», «todos», «abierta»…)
 * @returns { texto, antes, estado }  `estado` es el que hay que mirar desde ahora
 */
export function alBuscar(busca, texto, estado) {
  const buscaba = seBusca(busca?.texto), ahora = seBusca(texto);
  if (ahora && !buscaba) return { texto, antes: estado !== "todos" ? estado : null, estado: "todos" };
  if (!ahora && buscaba) return { texto, antes: null, estado: busca.antes && estado === "todos" ? busca.antes : estado };
  return { texto, antes: busca?.antes ?? null, estado };
}

/**
 * Lo que se dice debajo del buscador.
 * @param aLaVista     cuántas se ven ahora, con el nombre buscado y lo demás que se esté mirando
 * @param conEseNombre cuántas de la lista tienen ese nombre, se vean o no
 */
export function encontradasDice({ texto = "", aLaVista = 0, conEseNombre = 0 } = {}) {
  const buscado = String(texto ?? "").replace(/\s+/g, " ").trim();
  if (!conEseNombre) return `Ninguna actividad de esta lista tiene «${buscado}» en el nombre.`;
  const todas = conEseNombre === 1 ? `1 actividad con «${buscado}» en el nombre` : `${conEseNombre} actividades con «${buscado}» en el nombre`;
  if (aLaVista >= conEseNombre) return `${todas}.`;
  const seVen = aLaVista === 0 ? "No se ve ninguna" : aLaVista === 1 ? "Se ve 1" : `Se ven ${aLaVista}`;
  return `${todas}. ${seVen}: ${conEseNombre - aLaVista === 1 ? "la otra está" : "las demás están"} en otro estado, o ${conEseNombre - aLaVista === 1 ? "es" : "son"} de otro responsable o de otra categoría.`;
}
