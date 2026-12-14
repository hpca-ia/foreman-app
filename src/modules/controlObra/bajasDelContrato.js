// LO QUE NO SE VA A INSTALAR, DICHO ANTES DE ARMAR LA ORDEN DE CAMBIO.
//
// Hernán, 14/12/2026: «cuando se arme es importante poder disminuir elementos
// del presupuesto que no se van a instalar; eso se hace ya internamente en la
// orden de cambio». Había que armarla, abrirla y cargar ahí las reducciones.
//
// Se elige el rubro en el presupuesto, al costado, y sale entero; si queda una
// parte, se escribe cuánto queda. Se guarda como un renglón más del análisis:
// «menos cantidad», con CERO en la cotización. Ese cero lo distingue de una
// lectura, y de las lecturas viejas que no guardaron lo que decía el papel (esas
// lo tienen vacío). No necesita ninguna columna nueva.
//
// Se descuenta al precio que firmó el cliente, y no lleva costo: es trabajo que
// no se hace. Por eso no entra en Beneficios.

import { loAprobado } from "./rubrosVigentes.js";

const n = v => Number(v) || 0;
const c2 = v => Math.round(n(v) * 100) / 100;
const c4 = v => Math.round(n(v) * 10000) / 10000;

/** ¿Este renglón lo eligió una persona en el presupuesto, y no lo trajo la cotización? */
export const esBaja = l => l?.hallazgo === "menos_cantidad" && l.cantidad_papel != null
  && Number(l.cantidad_papel) === 0 && !String(l.texto_papel || "").trim();

/**
 * Un rubro que se baja o se saca, como se guarda.
 *
 * @param rubro  con lo vigente (contratoVigente): sale de lo que queda hoy
 * @param queda  cuánto se instala igual; 0 = no se instala nada
 * @returns { campos } o { error }
 */
export function bajaDe(rubro, queda = 0) {
  const hoy = loAprobado(rubro);
  if (!hoy) return { error: "Ese rubro no tiene precio en el contrato: no se sabe cuánto se le descuenta al cliente." };
  if (!(hoy.cantidad > 0)) return { error: "De ese rubro ya no queda nada: lo sacó otra orden de cambio." };
  const deja = String(queda ?? "").trim() === "" ? NaN : Number(queda);
  if (!(deja >= 0) || deja >= hoy.cantidad) {
    return { error: `Tiene que quedar menos de lo que hay hoy en el contrato (${c2(hoy.cantidad)} ${hoy.unidad}`.trim() + ")." };
  }
  const cantidad = c4(hoy.cantidad - deja);
  return { campos: {
    descripcion: String(rubro.descripcion || "").trim().slice(0, 400), unidad: rubro.unidad || "u",
    cantidad, monto: c2(cantidad * hoy.unitario), obra_rubro_id: rubro.id, hallazgo: "menos_cantidad", decision: "cobrar",
    texto_papel: null, unidad_papel: null, cantidad_papel: 0, monto_papel: 0,
  } };
}

/**
 * Esa baja, como entra a la orden. Si otra orden movió el rubro mientras tanto,
 * no sale más de lo que queda.
 *
 * @returns null si ya no hay nada que sacar
 */
export function abrirBaja(l, rubros = []) {
  const rubro = (rubros || []).find(r => Number(r.id) === Number(l.obra_rubro_id));
  const hoy = loAprobado(rubro);
  if (!hoy || !(hoy.cantidad > 0)) return null;
  return { ...l, cantidad: Math.min(n(l.cantidad), hoy.cantidad), monto: null, delPresupuesto: true,
    quePaso: "está en el contrato y no se va a instalar: se descuenta al precio contratado" };
}
