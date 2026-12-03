// EL NÚMERO QUE SE APRUEBA.
//
// El botón del correo decía «Apruebo esta compra · $X» con el ESTIMADO de
// quien pidió, y el PDF adjunto lo repetía bajo «LO QUE SE APRUEBA». Pero lo
// que queda comprometido al aprobar es otra cosa: el monto acordado del
// pedido o, si no lo tiene, el de su cotización. Con un estimado de 500 y una
// cotización de 1.200, se tocaba «$500» y se aprobaban 1.200.
//
// La regla es la del control de obra (montoDeSolicitud), con una diferencia:
// con varias cotizaciones y ninguna elegida acá no se pone ningún número —no
// se sabe con cuál se compra—, y el estimado, cuando es lo único que hay, se
// dice como estimado.

const n = v => (v == null || v === "" || isNaN(Number(v)) ? 0 : Number(v));

/**
 * @param compra    el pedido
 * @param adjuntos  sus papeles: { id, tipo, monto }
 * @returns { monto, de: "acordado" | "cotizacion" | "estimado" } o null si no hay un número cierto
 */
export function montoDelVisto(compra, adjuntos = []) {
  if (!compra) return null;
  if (n(compra.monto) > 0) return { monto: n(compra.monto), de: "acordado" };
  const cotizaciones = (adjuntos || []).filter(a => (a.tipo || "cotizacion") === "cotizacion" && n(a.monto) > 0);
  const elegida = compra.proforma_id != null ? cotizaciones.find(a => Number(a.id) === Number(compra.proforma_id)) : null;
  if (elegida) return { monto: n(elegida.monto), de: "cotizacion" };
  if (cotizaciones.length === 1) return { monto: n(cotizaciones[0].monto), de: "cotizacion" };
  if (cotizaciones.length > 1) return null;
  if (n(compra.monto_estimado) > 0) return { monto: n(compra.monto_estimado), de: "estimado" };
  return null;
}
