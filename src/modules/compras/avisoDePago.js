// CUÁNTO SE PAGA AHORA, EN PLATA Y EN PORCENTAJE, Y A QUIÉN SE LE AVISA.
//
// Hernán, 14/12/2026: «se perdió el % de pago o anticipo», y sobre el correo
// «Tarea: Recibir N° 84», que le llegó a él al cargar al control una orden
// todavía sin pagar: «no es una tarea, esto debe ser un aviso a Johanna de
// pago».
//
// Cargar el documento al control cerraba la tarea de compras («Comprar») como
// cumplida, y lo siguiente era «Recibir» para quien pidió. Con el pago sin
// hacer, no le quedaba pendiente a nadie. Ahora lo que sigue es «Pagar», a
// quien paga, y se cierra cuando esa plata sale.
//
// Sin base ni pantalla (pruebas/avisoDePago.test.mjs).

import { plata } from "./anticipo.js";

const n = v => Number(v) || 0;
const c2 = v => Math.round(n(v) * 100) / 100;
const limpio = v => String(v ?? "").replace(/\s+/g, " ").trim();

/** Qué porcentaje del total es ese pago, con hasta dos decimales. null si no hay sobre qué. */
export const porcentajeDelPago = (monto, total) => (n(total) > 0 && n(monto) > 0 ? c2(n(monto) / n(total) * 100) : null);
/** Cuánta plata es ese porcentaje del total. null si no hay sobre qué. */
export const montoDelPorcentajeDelPago = (pct, total) => (n(total) > 0 && n(pct) > 0 ? c2(n(total) * n(pct) / 100) : null);
export const enPorciento = p => `${n(p).toLocaleString("es-EC", { maximumFractionDigits: 2 })} %`;

/**
 * Lo que hay que pagar AHORA: el anticipo aprobado, si hay uno, o el documento
 * entero; menos lo que ya salió. El saldo de un anticipo no es de ahora.
 */
export function faltaPagarAhora({ total, pagado = 0, anticipo = null }) {
  const toca = n(anticipo) > 0 ? Math.min(n(anticipo), n(total) || n(anticipo)) : n(total);
  return Math.max(0, c2(toca - n(pagado)));
}

/** «Pagar N° 8 · TR12: $700,00 a PROVEEDOR · anticipo del 70 % de $1.000,00» */
export function tituloDelAvisoDePago(orden, { monto, total = null, anticipo = null } = {}) {
  const cual = `Pagar N° ${orden?.id}${n(orden?.tr) > 0 ? ` · TR${n(orden.tr)}` : ""}`;
  const aQuien = limpio(orden?.proveedor);
  const p = n(anticipo) > 0 && n(total) > 0 && n(anticipo) < n(total) ? porcentajeDelPago(anticipo, total) : null;
  // Si una parte del anticipo ya salió, lo que falta no es «el 70 %».
  const que = p == null ? "" : Math.abs(n(monto) - n(anticipo)) <= 0.005
    ? ` · anticipo del ${enPorciento(p)} de ${plata(total)}` : " · lo que falta del anticipo";
  return `${cual}: ${plata(monto)}${aQuien ? ` a ${aQuien}` : ""}${que}`;
}

/** ¿Esa tarea es el aviso de pago de esa orden? «Pagar N° 8» no es el de la 84, ni «Pagar anticipo N° 2» es este. */
export const esElAvisoDePago = (tarea, ordenId) => new RegExp(`^Pagar N° ${Number(ordenId)}(?!\\d)`).test(limpio(tarea?.title));

/**
 * ¿A quién se le encarga decir que llegó? A quien la pidió, si está en la obra.
 * Al Director y a compras no: no reciben el material, y les llegaba como una
 * tarea. Ni a quien está haciendo el paso.
 */
export function quienRecibe(solicitante, quien) {
  if (!solicitante?.id || solicitante.activo === false) return null;
  if (["owner", "assistant"].includes(solicitante.rol ?? solicitante.role)) return null;
  return String(solicitante.id) === String(quien?.id) ? null : solicitante.id;
}

/**
 * Si el documento del proveedor lleva el comprobante, dicho antes de abrirlo
 * (Hernán, 14/12/2026: «en el PDF que se envía al proveedor no está el
 * comprobante de pago»: estaba elegido y sin guardar, y nada lo decía).
 *
 * @param guardados  cuántos comprobantes ya están en la orden
 * @param elegido    hay uno elegido en el formulario que todavía no se guardó
 * @returns { tono: "bien" | "ojo" | "nada", texto }
 */
export function loQueLlevaDePago({ guardados = 0, elegido = false, pagada = false } = {}) {
  const esperando = "El comprobante que elegiste entra recién al tocar «Pagar y cargar al control».";
  if (guardados > 0) return { tono: "bien", texto: `Lleva ${guardados === 1 ? "el comprobante de pago" : `los ${guardados} comprobantes de pago`}.${elegido ? ` ${esperando}` : ""}` };
  if (elegido) return { tono: "ojo", texto: `Todavía sale sin comprobante. ${esperando}` };
  return pagada ? { tono: "ojo", texto: "Sale sin comprobante: el pago está registrado, falta subir el papel." }
    : { tono: "nada", texto: "Sale sin comprobante: todavía no hay ningún pago registrado." };
}
