// ANULAR UNA ORDEN DE COMPRA, Y VOLVER A PONERLA A ESPERAR EL VISTO.
//
// Hernán, 3/12/2026: «¿Quién tiene potestad de anular una ODC… quien la crea?
// ¿o admin? Quien crea la ODC debe poder reactivar la ODC en caso de que deba
// Admin volver a revisar para aprobación». Y a la pregunta de qué reactiva
// quien la creó —una anulada, una ya aprobada que cambió, o las dos—: «las dos».
//
// Hasta acá «Anulada» era una ficha de la lista sin nada adentro: no había
// cómo anular. Lo único que existía era «Borrar el pedido», que se lleva las
// cotizaciones y el historial y no se deshace.
//
// ANULAR no borra nada. La orden queda en «Anuladas» con sus papeles y su
// historial, dice quién la anuló, cuándo y por qué, y deja de contar: ninguna
// suma —el círculo del menú, lo comprometido del control, lo por pagar— toma
// una anulada, porque todas piden los estados que sí cuentan por su nombre.
//
// REACTIVAR una anulada la devuelve a «Por aprobar»: siempre pasa de nuevo por
// el visto, la reactive quien la reactive.
//
// Y una APROBADA QUE CAMBIÓ —otra cantidad, otro proveedor, otro precio— la
// puede mandar de nuevo al visto quien la pidió, mientras no se haya comprado.
// Compras ya podía («Cambió el precio: nuevo visto»); quien la pidió, no.
//
// Las reglas, sin base ni pantalla, para poder probarlas
// (pruebas/anularOrden.test.mjs).

const texto = v => String(v ?? "").trim();

/**
 * Los estados desde los que una orden se anula. Un borrador no: todavía no se
 * le pidió el visto a nadie, y eso se borra.
 */
export const SE_PUEDEN_ANULAR = ["pendiente_aprobacion", "requiere_info", "aprobada", "comprada", "recibida"];
const YA_COMPRADAS = ["comprada", "recibida"];

/**
 * QUIÉN ANULA. Quien la pidió, mientras no se haya comprado —después hay un
 * proveedor y plata de por medio—; compras y gerencia, siempre.
 *
 * @param esMia     la pidió esta persona
 * @param gestiona  tiene el permiso de gestionar compras
 * @param aprueba   tiene el permiso de dar el visto
 */
export function puedeAnular({ solicitud, esMia = false, gestiona = false, aprueba = false } = {}) {
  const estado = solicitud?.estado;
  if (!SE_PUEDEN_ANULAR.includes(estado)) return false;
  if (gestiona || aprueba) return true;
  return !!esMia && !YA_COMPRADAS.includes(estado);
}

/**
 * LO QUE NO DEJA ANULAR: un documento vivo en el control de obra. Ese
 * documento está sumando como gasto de la obra; con la orden anulada quedaría
 * un gasto sin su orden. Primero se anula el documento allá —eso suelta la
 * orden— y después la orden.
 *
 * @returns el aviso, o "" si se puede
 */
export function trabaParaAnular(solicitud) {
  return solicitud?.factura_id != null
    ? "Esta orden tiene su documento en el control de obra. Anulá primero ese documento allá: la orden queda suelta y después se puede anular acá."
    : "";
}

/**
 * LO QUE SE AVISA ANTES DE ANULAR, sin frenar: un pago anotado en la orden.
 * Anular no lo borra —queda escrito, con su fecha—; si esa plata salió de
 * verdad, alguien tiene que recuperarla.
 *
 * @returns el aviso, o ""
 */
export function avisoAlAnular(solicitud) {
  return solicitud?.pagado_at
    ? "Esta orden tiene un pago anotado. Anularla no lo borra: queda escrito en la orden. Si esa plata ya salió, hay que recuperarla del proveedor."
    : "";
}

/** QUIÉN REACTIVA UNA ANULADA: quien la pidió, compras y gerencia. Vuelve a esperar el visto. */
export function puedeReactivarAnulada({ solicitud, esMia = false, gestiona = false, aprueba = false } = {}) {
  return solicitud?.estado === "anulada" && (!!esMia || !!gestiona || !!aprueba);
}

/**
 * QUIEN LA PIDIÓ MANDA DE NUEVO AL VISTO UNA APROBADA QUE CAMBIÓ. Solo
 * mientras no se haya comprado: después lo que cambia ya no es un pedido, es
 * una compra hecha, y eso lo corrigen compras y gerencia.
 */
export function puedePedirElVistoDeNuevo({ solicitud, esMia = false } = {}) {
  return !!esMia && solicitud?.estado === "aprobada";
}

/**
 * La última vez que se anuló, leída del historial.
 *
 * @param historial  las filas de `compras_historial` de la orden
 * @returns { cuando, quien, comentario } o null
 */
export function ultimaAnulacion(historial = []) {
  const pasos = (Array.isArray(historial) ? historial : [])
    .filter(h => h && h.estado_nuevo === "anulada" && h.estado_anterior !== "anulada")
    .sort((a, b) => String(a.created_at || "").localeCompare(String(b.created_at || "")));
  const h = pasos[pasos.length - 1];
  return h ? { cuando: h.created_at || null, quien: texto(h.usuario_nombre), comentario: texto(h.comentario) } : null;
}

/**
 * Lo que se limpia al reactivar una anulada. Vuelve a esperar el visto: si
 * estaba comprada o recibida, esas marcas ya no son ciertas —hay que comprarla
 * de nuevo— y la ventana las mostraría como pasos cumplidos. Quién la compró y
 * cuándo no se pierde: está en el historial.
 */
export const AL_REACTIVAR_UNA_ANULADA = {
  comprado_por: null, comprado_nombre: null, comprado_at: null,
  recibido_por: null, recibido_nombre: null, recibido_at: null,
};

export const FALTA_EL_MOTIVO = "Para anularla hay que decir por qué: es lo que va a leer quien la encuentre después.";
export const FALTA_QUE_CAMBIO = "Escribí en el comentario qué cambió: es lo que va a leer quien da el visto.";
/** Lo que queda escrito al reactivar una anulada. */
export const NOTA_AL_REACTIVAR_ANULADA = "Se reactivó la orden anulada: vuelve a esperar el visto.";
