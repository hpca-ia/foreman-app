// CUÁNTO MIDE UN TEXTO EN LA PANTALLA, en unidades de la capa del dibujo.
//
// El cuadro de texto se parte en renglones según lo que mide cada palabra con
// la letra de la app. Se mide con un lienzo que no se muestra; donde no hay
// (las pruebas), se calcula a ojo (marcas.js → medirAOjo). El PDF mide con la
// misma letra: los renglones caen igual en la pantalla y en el papel.
//
// Se mide con el tamaño con que se escribe (marcas.js → LETRAS). La letra de la
// app no crece pareja: el mismo texto, con la letra a la mitad, mide más de la
// mitad. Medirlo con la mediana y multiplicar dejaba lo escrito fuera del cuadro.
import { LETRA_DEL_CUADRO, medirAOjo } from "./marcas.js";

export const LETRA_DE_LA_APP = "system-ui, -apple-system, 'Segoe UI', sans-serif";
/** La letra del cuadro de texto, como la pide un lienzo: de ese tamaño, en unidades de la capa. */
export const fuenteDelCuadro = (tamano = LETRA_DEL_CUADRO) => `600 ${tamano}px ${LETRA_DE_LA_APP}`;
/** La mediana, la de siempre. */
export const FUENTE_DEL_CUADRO = fuenteDelCuadro();

let pincel;
function elPincel() {
  if (pincel !== undefined) return pincel;
  pincel = null;
  try {
    const c = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null;
    if (c && typeof c.measureText === "function") { c.font = FUENTE_DEL_CUADRO; pincel = c; }
  } catch { /* sin lienzo: se mide a ojo */ }
  return pincel;
}
let puesta = FUENTE_DEL_CUADRO;

/**
 * El ancho de un texto con la letra del cuadro, en unidades de la capa.
 * @param tamano  el tamaño de la letra con que se escribe, en unidades de la capa
 */
export function medirEnPantalla(texto, tamano = LETRA_DEL_CUADRO) {
  const c = elPincel();
  if (!c) return medirAOjo(texto, tamano);
  const fuente = fuenteDelCuadro(tamano);
  if (fuente !== puesta) { c.font = fuente; puesta = fuente; }
  const ancho = c.measureText(String(texto ?? "")).width;
  return Number.isFinite(ancho) ? ancho : medirAOjo(texto, tamano);
}
