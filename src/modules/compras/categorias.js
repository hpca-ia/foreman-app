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
// Ahora cada pedido está en UNA de las cuatro primeras, y «Todas» es la suma:
//
//   Por aprobar · espera el visto
//   Devueltas   · volvió a quien la pidió
//   Anuladas
//   Aprobadas   · ya tiene el visto: esperando compra, comprada o recibida.
//                 La fila dice en cuál de las tres va.
//
// Lo único que queda fuera de las cuatro es el borrador —todavía no se pidió
// el visto—, que se ve en «Todas».

/** Los estados de un pedido que ya tiene el visto. */
export const YA_APROBADAS = ["aprobada", "comprada", "recibida"];

export const CATEGORIAS = [
  { id: "por_aprobar", label: "Por aprobar", filtra: s => s?.estado === "pendiente_aprobacion" },
  { id: "devueltas",   label: "Devueltas",   filtra: s => s?.estado === "requiere_info" },
  { id: "anuladas",    label: "Anuladas",    filtra: s => s?.estado === "anulada" },
  { id: "aprobadas",   label: "Aprobadas",   filtra: s => YA_APROBADAS.includes(s?.estado) },
  { id: "todas",       label: "Todas",       filtra: () => true },
];

/** Con la que se entra: lo que espera el visto. */
export const CATEGORIA_INICIAL = "por_aprobar";
