// A QUIÉN SE LE COMPRA, PARA EL LISTADO.
//
// Hernán, 14/12/2026: «en el listado de las órdenes agregá una columna del
// proveedor y luego el concepto; ahora aparece el concepto y es difícil
// buscar». La orden guarda su proveedor recién cuando se elige una cotización
// o se carga la factura. Antes de eso el nombre está solo en la cotización que
// se subió, y la orden no aparecía ni buscándola por él.

const limpio = v => String(v ?? "").replace(/\s+/g, " ").trim();
const clave = v => limpio(v).toUpperCase();

/**
 * @param orden    la de la lista: { id, proveedor, proforma_id }
 * @param papeles  los adjuntos de las órdenes: { id, solicitud_id, tipo, proveedor }
 * @returns { nombre, cotizan }
 *   nombre   a quién se le compra: el de la orden, el de la cotización elegida,
 *            o el único que cotizó. "" si todavía no se sabe.
 *   cotizan  si cotizaron varios y no se eligió ninguno, sus nombres
 */
export function proveedorDeLaOrden(orden, papeles = []) {
  if (limpio(orden?.proveedor)) return { nombre: limpio(orden.proveedor), cotizan: [] };
  const cotizaciones = (papeles || []).filter(a => Number(a.solicitud_id) === Number(orden?.id)
    && (a.tipo || "cotizacion") === "cotizacion" && limpio(a.proveedor));
  const elegida = orden?.proforma_id != null ? cotizaciones.find(a => Number(a.id) === Number(orden.proforma_id)) : null;
  if (elegida) return { nombre: limpio(elegida.proveedor), cotizan: [] };
  const nombres = [...new Map(cotizaciones.map(a => [clave(a.proveedor), limpio(a.proveedor)])).values()];
  return nombres.length === 1 ? { nombre: nombres[0], cotizan: [] } : { nombre: "", cotizan: nombres };
}
