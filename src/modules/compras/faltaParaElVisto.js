// ¿LE FALTA ALGO A LA ORDEN PARA PEDIR EL VISTO?
//
// Hernán, 17/12/2026: «Subo la factura. Ni la lee ni llena el valor. Envío a
// aprobar y sale sin monto y sin información». NOVA no había leído el papel y
// la orden salió igual: quien la tenía que aprobar recibió un papel sin
// proveedor y sin monto, y lo único que podía hacer era devolverla.
//
// Ahora, si la orden tiene cotización o factura subida y le falta el monto o el
// proveedor, no se manda: se dice qué falta y dónde se escribe. Una orden sin
// ningún papel sigue saliendo como antes —se puede pedir el visto de algo que
// todavía no se cotizó—, y el monto estimado escrito a mano cuenta como monto.

const tiene = v => String(v ?? "").trim() !== "";

/**
 * @param papeles        los adjuntos de la orden (se miran las cotizaciones y facturas, tipo «cotizacion»)
 * @param montoEstimado  lo escrito en «Cuánto se estima»
 * @returns "" si se puede mandar, o la frase que dice qué falta
 */
export function faltaParaElVisto(papeles = [], montoEstimado = null) {
  const deCompra = (papeles || []).filter(a => a?.tipo === "cotizacion");
  if (!deCompra.length) return "";
  const conMonto = deCompra.some(a => Number(a.monto) > 0) || Number(montoEstimado) > 0;
  const conProveedor = deCompra.some(a => tiene(a.proveedor));
  const falta = [!conMonto && "el monto", !conProveedor && "el proveedor"].filter(Boolean);
  if (!falta.length) return "";
  const dePapel = deCompra.length > 1 ? "de los papeles"
    : deCompra[0].es_factura ? "de la factura" : "de la cotización";
  const verbo = falta.length > 1 ? "Faltan" : "Falta";
  const pronombre = falta.length > 1 ? "los" : "lo";
  return `${verbo} ${falta.join(" y ")} ${dePapel}. Escribi${pronombre} en su fila, `
    + `o tocá «Leer de nuevo» para que NOVA ${pronombre} lea, y volvé a mandarla.`;
}
