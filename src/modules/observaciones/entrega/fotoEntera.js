// LAS FOTOS SE VEN ENTERAS (CDE).
//
// Hernán, 25/12/2026: «Las fotos que se ven en lo que se carga no se ven bien,
// por el tamaño se cortan, seria ideal que se vean competas, no tiene que ser
// grandes».
//
// Hasta ese día cada foto LLENABA su cuadro y lo que sobraba se recortaba: de
// una foto parada, sacada con el teléfono, en la ficha se veía una franja del
// medio, y en la matriz un cuadradito del centro. Ahora la foto ENTRA ENTERA en
// su cuadro, más chica si hace falta, y lo que queda libre —a los costados, o
// arriba y abajo— va en gris. El cuadro no cambia de tamaño: nada se corre de
// lugar. Para verla grande se la toca, como siempre.
//
// Vale para toda foto de una observación o de un punto del punch list, y para
// las de avance, en las pantallas del equipo; para la página del Externo y para
// el punch list que ve el cliente. El PDF ya las ponía enteras.
//
// No trae nada de otro archivo: lo cargan de entrada la pantalla de
// Observaciones y el enlace del cliente.

/** Cómo entra una foto en su cuadro: entera, sin recortar, centrada sobre gris. Va en el `style` de la <img>, después de su tamaño. */
export const FOTO_ENTERA = { objectFit: "contain", background: "var(--neutral-soft, #F1F1EE)" };
