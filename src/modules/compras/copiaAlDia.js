// LA VENTANA TRABAJA SOBRE UNA COPIA DEL PEDIDO.
//
// La copia es de cuando se abrió. Mientras tanto otra persona —o la misma,
// desde el correo o desde otro aparato— pudo aprobarlo, devolverlo, comprarlo
// o cargarle su factura. Y la misma ventana, si un paso de varios falla a
// medio camino, se queda con la copia de antes del paso que sí salió.
//
// Lo que pasaba con una copia vieja (revisión del módulo, 3/12/2026):
//
//   · el pedido se movía dos veces: dos tareas de «Comprar», o una aprobada
//     que volvía a «Devuelta» con la tarea de comprar todavía abierta;
//   · «Pagar y cargar al control» apretado de nuevo después de un error
//     cargaba la factura por segunda vez.
//
// Antes de mover un pedido o de cargarle un documento se mira cómo está HOY
// en la base. Si ya no está como la copia cree, no se hace nada y se dice.
// Si no se pudo mirar, se sigue como siempre: una lectura que falla no puede
// frenar una compra.

/**
 * @param copia     el pedido como lo tiene la ventana
 * @param ahora     { estado, tarea_id, factura_id } leído recién de la base, o null si no se pudo
 * @param etiquetas { estado: { label } } para decirlo con el nombre que se ve en pantalla
 * @returns el aviso, o "" si la copia sigue al día
 */
export function avisoDeCopiaVieja(copia, ahora, etiquetas = {}) {
  if (!ahora || !copia?.estado || !ahora.estado || ahora.estado === copia.estado) return "";
  const hoy = etiquetas[ahora.estado]?.label || ahora.estado;
  return `Este pedido cambió mientras lo tenías abierto: ahora está en «${hoy}». Cerrá esta ventana y volvé a abrirlo.`;
}

/** ¿El pedido ya tiene en el control un documento que esta copia no conoce? */
export function yaTieneOtroDocumento(copia, ahora) {
  if (!ahora || ahora.factura_id == null) return false;
  return copia?.factura_id == null || Number(copia.factura_id) !== Number(ahora.factura_id);
}

export const AVISO_YA_TIENE_DOCUMENTO =
  "Este pedido ya tiene su documento en el control de obra: se cargó hace un momento o desde otra pantalla. Cerrá esta ventana y volvé a abrirlo; no se cargó de nuevo.";

/** El proyecto de la tarea del pedido: un número o nada. «oficina» —el valor del selector— no es un proyecto. */
export function leadDeLaTarea(leadId) {
  if (leadId == null || leadId === "") return null;
  const n = Number(leadId);
  return Number.isFinite(n) && n > 0 ? n : null;
}
