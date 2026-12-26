import { LADOS } from "./fotosPegadas.js";

// EL PUNCH LIST, PARA EL CLIENTE: SU ENLACE Y SUS FOTOS.
//
// Hernán, 23/12/2026: «cmo comparto el link de punch list al cliente, para que
// vean los avances y fotos grandes.. ahora solo puedo cpmpratir el pdf».
//
// El cliente ya tenía su enlace —uno por proyecto, el de Observaciones → «Para
// aprobar»—, pero en la pantalla de «Punch list» no había cómo copiarlo, y a
// quien lo abría le aparecían las fotos de avance: su punch list estaba en otra
// pestaña. Y las fotos de cada punto eran miniaturas, las de antes y las de
// después juntas y sin decir cuál era cuál.
//
// Acá van las reglas, sin pantalla, para que las pruebas las lean de verdad:
//   · el enlace que se copia desde «Punch list» lleva una MARCA, y con esa
//     marca la página del cliente abre en su punch list. Es la misma llave de
//     siempre: el enlace sin marca sigue abriendo donde abría;
//   · las fotos de un punto van en sus dos mitades, «Cómo estaba» y «Cómo
//     quedó» —las mismas palabras de la ficha del equipo—, y se miran en grande
//     en ese orden.
//
// No guarda nada ni lee de la base.

/** La marca del enlace copiado desde «Punch list». */
export const VER_EL_PUNCH_LIST = "punchlist";

/**
 * El enlace del cliente. Sin `ver` es el de siempre, letra por letra; con `ver`
 * lleva además la marca de dónde abre. Sin llave no hay enlace.
 */
export function enlaceDelCliente(origen, llave, ver = "") {
  if (!llave) return "";
  return `${origen}/?cliente=${llave}${ver ? `&ver=${encodeURIComponent(ver)}` : ""}`;
}

/** ¿Se pidió abrir en el punch list? Lo dice lo que viene después del «?» en la dirección de la página. */
export function pideElPunchList(busqueda = "") {
  try {
    return new URLSearchParams(String(busqueda || "")).get("ver") === VER_EL_PUNCH_LIST;
  } catch {
    return false;
  }
}

/**
 * Las fotos de un punto en sus dos mitades, cada una con su nombre. Solo las
 * que se pueden mostrar: la que no trae enlace —se venció, no se pudo firmar—
 * no se dibuja. «Cómo quedó» son las de la solución; todas las demás, «Cómo
 * estaba».
 *
 * @returns [{ momento, dice, clase, fotos }], siempre las dos, en ese orden
 */
export function mitadesDelPunto(fotos = []) {
  const conEnlace = (fotos || []).filter(f => f && f.url);
  return LADOS.map(lado => ({
    ...lado,
    fotos: conEnlace.filter(f => (f.momento === "solucion") === (lado.momento === "solucion")),
  }));
}

/**
 * Las mismas fotos en una sola fila, para pasarlas en grande: primero cómo
 * estaba y después cómo quedó, cada una con su nombre arriba y, al lado, el
 * punto del que es.
 */
export function paraVerEnGrande(fotos = [], punto = "") {
  return mitadesDelPunto(fotos).flatMap(mitad => mitad.fotos.map(f => ({ id: f.id, url: f.url, titulo: mitad.dice, descripcion: punto || "" })));
}

/**
 * Lo que dice una mitad que no tiene fotos. En un punto que todavía no se
 * terminó, «Cómo quedó» dice que TODAVÍA no hay: es lo que falta, no un olvido.
 */
export function sinFotoDice(momento, estado) {
  return momento === "solucion" && ["abierta", "confirmar", "ejecutando"].includes(estado) ? "Todavía sin foto" : "Sin foto";
}
