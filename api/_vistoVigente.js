// LA LLAVE DEL CORREO VALE MIENTRAS EL PEDIDO SIGA ESPERANDO ESE VISTO.
//
// El correo que pide el visto trae dos botones y una llave. Si el visto se da
// desde FOREMAN, la llave quedaba viva: días después, abrir ese correo y tocar
// «Apruebo» o «Devolver» volvía a mover un pedido que ya estaba comprado —lo
// regresaba a «aprobada» o a «devuelta», le creaba otra tarea y dejaba
// huérfana la que tenía—. Lo mismo con el correo de una vuelta anterior: cada
// vez que el pedido se devuelve y se reenvía sale una llave nueva, y las
// viejas seguían sirviendo.
//
// La llave vale si el pedido está esperando el visto Y la tarea de ese visto
// es la de esta llave. Si no, no se toca nada y se dice.

/**
 * @param compra  { estado, tarea_id } el pedido como está hoy, o null si no hay pedido
 * @param tarea   { id } la tarea de aprobación que abre la llave
 */
export function vistoVigente(compra, tarea) {
  if (!compra) return true;
  if (compra.estado !== "pendiente_aprobacion") return false;
  return compra.tarea_id == null || Number(compra.tarea_id) === Number(tarea?.id);
}
