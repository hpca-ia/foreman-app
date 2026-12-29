// EDITAR UNA ORDEN YA APROBADA: la reabren el Director y el admin.
//
// Hernán, 25/12/2026: «En las órdenes de compra. Yo la aprobé pero quiero
// poder ingresar y volver a editarla, eso solo puedo hacer yo o admin. Editar
// valores o devolverla.» Y a las tres preguntas que siguieron:
//   · corregida, VUELVE A «POR APROBAR»: si la corrige él, la aprueba otra
//     vez; si la corrige el admin, espera su visto. Compras la recibe de nuevo
//     con lo nuevo;
//   · SOLO SIN PAGO: con plata afuera, lo que cambie va por «Otro anticipo» o
//     por el control de obra (su regla del 8/12);
//   · y al residente se le saca «Corregir la orden: vuelve a mí»: una orden
//     aprobada la reabren solo ellos dos.
//
// «Devolverla» ya existía para los dos —compras la devolvía con «Preguntar a
// quien pidió»—: ahora se llama «Devolver a quien la pidió».
//
// Quién es «admin» lo dice `esAdmin` (lib/roles.js): el Director y el rol que
// en pantalla se llama Admin. Acá llega ya resuelto, como `reabre`, para poder
// probar las reglas sin la base ni la pantalla
// (pruebas/editarOrdenAprobada.test.mjs).

/** Hasta el visto, la orden es de quien la pidió: la escribe, la corrige y la manda. */
export const ANTES_DEL_VISTO = ["borrador", "requiere_info", "pendiente_aprobacion"];

// Desde el 29/12/2026 también hay «Alcance»: sumarle plata a la orden pagada que todavía no tiene factura.
const LO_QUE_CAMBIE = "Lo que cambie va por «Otro anticipo», por un «Alcance» o por el control de obra.";

/** Lo que se anota en el historial al reabrirla, si no se escribió nada. */
export const NOTA_AL_REABRIR = "La abrió para editarla: vuelve a «Por aprobar».";
/** Y cuando el admin termina de corregirla y la manda al visto. */
export const NOTA_AL_MANDARLA = "La corrigió y la manda a aprobar.";

/**
 * Si quien mira escribe la orden como si fuera suya: lo que se pidió, el
 * papel, el anticipo.
 *
 * Quien la pidió, hasta el visto. Aprobada, ya no: si hay que corregirla, la
 * reabren el Director o el admin («Editar la orden»), y desde ahí la escriben
 * ellos hasta que se vuelve a aprobar.
 *
 * @param editando          la orden ya existe (si no, se está escribiendo)
 * @param esMia             la pidió esta persona
 * @param estado            el paso de la orden
 * @param reabre            el Director o el admin
 * @param abiertaParaEditar tocó «Editar la orden» en esta ventana
 */
export function laEscribeComoSuya({ editando = true, esMia = false, estado = "borrador", reabre = false, abiertaParaEditar = false } = {}) {
  if (!editando) return true;
  if (esMia && ANTES_DEL_VISTO.includes(estado)) return true;
  return !!reabre && !!abiertaParaEditar && estado === "pendiente_aprobacion";
}

/**
 * Lo que traba editar una orden aprobada: un pago, o un documento ya cargado
 * en el control. "" si no hay nada.
 */
export function trabaParaEditar(solicitud) {
  if (!solicitud) return "";
  if (solicitud.pagado_at || Number(solicitud.pagado_monto) > 0) return `Ya tiene un pago: no se puede editar. ${LO_QUE_CAMBIE}`;
  if (solicitud.factura_id) return `Ya tiene un documento en el control de obra: no se puede editar. ${LO_QUE_CAMBIE}`;
  return "";
}

/** «Editar la orden» en una aprobada: el Director o el admin, sin pago. */
export function puedeReabrirla({ solicitud, reabre = false } = {}) {
  return !!reabre && solicitud?.estado === "aprobada" && !trabaParaEditar(solicitud);
}

/**
 * Y si no se puede, por qué: se dice en vez de esconder el botón callado. Solo
 * a quien la podría reabrir, y solo mientras la orden está en camino.
 */
export function porQueNoSeEdita({ solicitud, reabre = false } = {}) {
  if (!reabre || !solicitud) return "";
  if (solicitud.estado === "aprobada") return trabaParaEditar(solicitud);
  if (solicitud.estado === "comprada") return `Ya está comprada: no se puede editar. ${LO_QUE_CAMBIE}`;
  return "";
}

/**
 * «Editar la orden» mientras espera el visto: no la mueve, solo abre lo que se
 * pidió para escribirlo. Así se sigue corrigiendo una que se reabrió y se
 * cerró a medias, o una que acaba de llegar.
 */
export function puedeAbrirlaParaEditar({ esMia = false, estado, reabre = false, abiertaParaEditar = false } = {}) {
  return !!reabre && !esMia && estado === "pendiente_aprobacion" && !abiertaParaEditar;
}
