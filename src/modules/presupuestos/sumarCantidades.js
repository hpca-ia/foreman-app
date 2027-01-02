// SUMAR LAS CANTIDADES DE UNOS RUBROS A OTRO RUBRO.
//
// Hernán, 02/01/2027: «En presupuestos quiero sumar cantidades de rubros para
// sumarlas a otro rubro». Se marcan los rubros, se elige «Sumar cantidades» en
// la barra de abajo y se toca «sumar acá» en el rubro que las recibe.
//
// Los marcados no cambian: solo se lee su cantidad. El que las recibe tampoco
// queda atado a ellos: es una cuenta que se hace una vez, y si después cambia
// una cantidad de los marcados, la de él no se mueve sola.
//
// Sin red y sin pantalla, para probarla sola.

const n = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
/** Hasta cuatro decimales: 0,1 + 0,2 tiene que dar 0,3 y no 0,30000000000000004. */
const redondo = v => Math.round(n(v) * 10000) / 10000;
const unidadDe = r => String(r?.unidad || "").trim().toLowerCase();

/**
 * La cuenta, antes de hacerla.
 *
 * @param marcados  los rubros de los que se toma la cantidad
 * @param destino   el rubro que las recibe (null mientras no se eligió)
 * @returns {
 *   cuantos,    cuántos rubros se suman (el de destino no se suma a sí mismo)
 *   suma,       lo que suman sus cantidades
 *   tiene,      lo que ya tiene el de destino
 *   queda,      tiene + suma
 *   unidades,   las unidades distintas de los marcados, como están escritas
 *   distintas,  hay más de una unidad en juego, contando la del destino: se avisa, no se frena
 * }
 */
export function cuentaDeLaSuma(marcados = [], destino = null) {
  const suyos = marcados.filter(m => !destino || m.id !== destino.id);
  const suma = redondo(suyos.reduce((s, m) => s + n(m.cantidad), 0));
  const tiene = redondo(destino?.cantidad);
  const vistas = new Map();
  for (const m of suyos) if (unidadDe(m) && !vistas.has(unidadDe(m))) vistas.set(unidadDe(m), String(m.unidad).trim());
  const enJuego = new Set(vistas.keys());
  if (destino && unidadDe(destino)) enJuego.add(unidadDe(destino));
  return { cuantos: suyos.length, suma, tiene, queda: redondo(tiene + suma), unidades: [...vistas.values()], distintas: enJuego.size > 1 };
}

/** Una cantidad como se lee: sin ceros de más, con coma. 35 → «35», 12.5 → «12,5». */
export const cantidadLeida = v => redondo(v).toLocaleString("es-EC", { minimumFractionDigits: 0, maximumFractionDigits: 4 });

/** Lo que dice el aviso de abajo cuando ya se hizo. */
export function avisoDeLaSuma({ cuantos, antes, ahora, numero = "" }) {
  const cual = numero ? `El rubro ${numero}` : "El rubro";
  return `${cual} pasó de ${cantidadLeida(antes)} a ${cantidadLeida(ahora)}, con las cantidades de ${cuantos === 1 ? "1 rubro" : `${cuantos} rubros`}.`;
}
