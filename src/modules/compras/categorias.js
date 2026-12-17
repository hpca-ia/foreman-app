// LAS CATEGORÍAS DE LA LISTA DE ÓRDENES DE COMPRA.
//
// Hernán, 3/12/2026: «esta categorización… está confuso o algo anda mal en
// cómo está distribuido. 1. Por aprobar o pendientes de aprobación.
// 2. Devueltas. 3. Anuladas. 4. Aprobadas. 5. Todas. No creo que deba haber
// más categorización».
//
// Antes eran siete fichas que se pisaban —«Me toca a mí», «Abiertas»,
// «Aprobadas», «Devueltas», «Pagadas», «Con pendientes», «Todas»— y debajo
// otra fila con los estados: el mismo pedido salía contado en tres lados y los
// números no sumaban nada.
//
// Ahora cada pedido está en UNA de las primeras, y «Todas» es la suma:
//
//   Por aprobar · espera el visto
//   Devueltas   · volvió a quien la pidió
//   Anuladas
//   Aprobadas   · ya tiene el visto: esperando compra, comprada o recibida.
//                 La fila dice en cuál de las tres va.
//
//   Borradores  · todavía no se pidió el visto: la orden se está armando
//                 (Hernán, 16/12/2026: «¿dónde están las órdenes que están en
//                 construcción y aún no hay visto?»; antes solo en «Todas»).

/** Los estados de un pedido que ya tiene el visto. */
export const YA_APROBADAS = ["aprobada", "comprada", "recibida"];

// UNA APROBADA CON UN ANTICIPO NUEVO VUELVE A «POR APROBAR» (Hernán,
// 8/12/2026: «debe volver a aprobación… si no, la info subida queda rezagada
// en aprobados»). La orden no cambia de estado —sigue comprada, y el control
// la sigue contando—: lo que espera el visto es ese pago. La lista le pone a
// cada orden `espera_visto` con lo que espera (anticipos.js), y mientras lo
// tenga está acá y no en «Aprobadas»: cada pedido sigue en una sola ficha.
const esperaOtroVisto = s => YA_APROBADAS.includes(s?.estado) && !!s?.espera_visto;

export const CATEGORIAS = [
  { id: "por_aprobar", label: "Por aprobar", filtra: s => s?.estado === "pendiente_aprobacion" || esperaOtroVisto(s) },
  { id: "borradores",  label: "Borradores",  filtra: s => s?.estado === "borrador" },
  { id: "devueltas",   label: "Devueltas",   filtra: s => s?.estado === "requiere_info" },
  { id: "anuladas",    label: "Anuladas",    filtra: s => s?.estado === "anulada" },
  { id: "aprobadas",   label: "Aprobadas",   filtra: s => YA_APROBADAS.includes(s?.estado) && !esperaOtroVisto(s) },
  { id: "todas",       label: "Todas",       filtra: () => true },
];

/** Con la que se entra: lo que espera el visto. */
export const CATEGORIA_INICIAL = "por_aprobar";
