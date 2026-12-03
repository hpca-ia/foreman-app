// LAS ÓRDENES DE COMPRA, POR PROYECTO.
//
// Hernán, 3/12/2026: «cambio de proyecto y no salen del proyecto, me salen
// de [otra obra]… [la que elegí] no sale nada y sigue saliendo [la otra].
// Debería poder ver por proyecto y una opción de ver todas también».
//
// La lista no tenía cómo elegir proyecto: el único selector de la pantalla era
// el del panel de Proformas, y cambiarlo no movía la lista de abajo. Ahora hay
// uno solo, arriba, que manda sobre las dos cosas: la lista y las proformas.
//
// Acá va lo que no depende de la pantalla, para poder probarlo.

/** Todos los proyectos: sin filtro. */
export const TODOS = "";
/** Los pedidos sin proyecto: gastos de oficina. */
export const OFICINA = "oficina";

const porNombre = (a, b) => String(a.nombre || "").localeCompare(String(b.nombre || ""), "es", { sensitivity: "base" });

/** ¿Este pedido es del proyecto elegido? */
export function delProyecto(pedido, elegido = TODOS) {
  if (elegido === TODOS || elegido == null) return true;
  if (elegido === OFICINA) return pedido?.lead_id == null;
  return pedido?.lead_id != null && Number(pedido.lead_id) === Number(elegido);
}

/**
 * Las opciones del selector, cada una con cuántos pedidos tiene.
 *
 * Sale todo proyecto que la persona puede elegir, tenga pedidos o no: una obra
 * sin pedidos que no saliera parecería que falta; y al elegirla la lista dice
 * que no tiene pedidos, que es la respuesta. Sale también el proyecto que ya no
 * puede elegir pero del que ve algún pedido, para que ese pedido tenga dónde
 * verse.
 *
 * Van en dos grupos: primero las obras y lo que ya tiene pedidos, después los
 * proyectos que todavía no son obra —se eligen para mirar sus proformas—.
 *
 * @param pedidos      los que esta persona puede ver
 * @param proyectos    [{ id, nombre, obra_id }]
 * @param puedeElegir  proyecto → si esta persona lo tiene entre los suyos
 * @returns [{ valor, nombre, cuantos, grupo: "obras" | "otros" | "oficina" }]
 */
export function opcionesDeProyecto(pedidos = [], proyectos = [], puedeElegir = () => true) {
  const cuenta = new Map();
  let deOficina = 0;
  (pedidos || []).forEach(s => {
    if (s?.lead_id == null) { deOficina++; return; }
    cuenta.set(Number(s.lead_id), (cuenta.get(Number(s.lead_id)) || 0) + 1);
  });
  const vistos = new Set();
  const opciones = [];
  (proyectos || []).forEach(p => {
    const id = Number(p.id);
    const cuantos = cuenta.get(id) || 0;
    if (vistos.has(id) || (!cuantos && !puedeElegir(p))) return;
    vistos.add(id);
    opciones.push({ valor: String(id), nombre: p.nombre || `Proyecto ${id}`, cuantos,
      grupo: p.obra_id != null || cuantos ? "obras" : "otros" });
  });
  // Un pedido de un proyecto que ya no está en la lista —se dio por perdido—: sigue teniendo dónde verse.
  [...cuenta.keys()].filter(id => !vistos.has(id)).forEach(id => {
    opciones.push({ valor: String(id), nombre: `Proyecto ${id}`, cuantos: cuenta.get(id), grupo: "obras" });
  });
  opciones.sort((a, b) => (a.grupo === b.grupo ? porNombre(a, b) : a.grupo === "obras" ? -1 : 1));
  if (deOficina) opciones.push({ valor: OFICINA, nombre: "Oficina · sin obra", cuantos: deOficina, grupo: "oficina" });
  return opciones;
}

/** «3 pedidos», «1 pedido», «sin pedidos». */
export const cuantosPedidos = n => (n === 1 ? "1 pedido" : n ? `${n} pedidos` : "sin pedidos");

/** Lo que dice cada opción. El proyecto que todavía no es obra va solo con su nombre: ahí no se espera ningún pedido. */
export const etiquetaDeOpcion = o => (o.grupo === "otros" ? o.nombre : `${o.nombre} · ${cuantosPedidos(o.cuantos)}`);

/** Cómo se llama lo elegido, para decirlo en la lista vacía. */
export function nombreDeLoElegido(elegido, opciones = []) {
  if (elegido === TODOS || elegido == null) return "";
  if (elegido === OFICINA) return "la oficina";
  return opciones.find(o => o.valor === String(elegido))?.nombre || `el proyecto ${elegido}`;
}

/**
 * Qué decir cuando la lista quedó vacía.
 *
 * @param cuadro     { id, label } la ficha elegida («Me toca a mí», «Aprobadas»…)
 * @param nombre     el proyecto elegido, o "" si son todos
 * @param delProyectoHay  cuántos pedidos tiene ese proyecto en total
 * @param filtrando  si además hay algo escrito en el buscador o un estado elegido
 */
export function listaVacia({ cuadro, nombre = "", delProyectoHay = 0, filtrando = false }) {
  if (nombre && !delProyectoHay) return `No hay pedidos de ${nombre}.`;
  if (filtrando) return nombre ? `Ningún pedido de ${nombre} coincide con lo que buscás.` : "Ningún pedido coincide con lo que buscás.";
  if (cuadro?.id === "mias") return nombre ? `Nada de ${nombre} esperando por vos.` : "Nada esperando por vos.";
  if (nombre) return cuadro?.id === "todas" ? `No hay pedidos de ${nombre}.` : `Nada de ${nombre} en «${cuadro?.label || ""}».`;
  if (cuadro && cuadro.id !== "todas" && cuadro.id !== "abiertas") return `Nada en «${cuadro.label}».`;
  return "Todavía no hay solicitudes. Toca “Pedir algo”.";
}

/** El aviso de lo que queda fuera del filtro y es para esta persona: que elegir un proyecto no esconda lo que le toca. */
export function avisoDeOtros(n) {
  if (!n) return "";
  return n === 1 ? "Hay 1 pedido que te toca en otro proyecto." : `Hay ${n} pedidos que te tocan en otros proyectos.`;
}
