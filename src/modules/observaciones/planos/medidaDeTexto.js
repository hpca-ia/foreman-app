// CUÁNTO MIDE UN TEXTO EN LA PANTALLA, en unidades de la capa del dibujo.
//
// El cuadro de texto se parte en renglones según lo que mide cada palabra con
// la letra de la app. Se mide con un lienzo que no se muestra; donde no hay
// (las pruebas), se calcula a ojo (marcas.js → medirAOjo). El PDF mide con la
// misma letra: los renglones caen igual en la pantalla y en el papel.
import { LETRA_DEL_CUADRO, medirAOjo } from "./marcas.js";

export const LETRA_DE_LA_APP = "system-ui, -apple-system, 'Segoe UI', sans-serif";
/** La letra del cuadro de texto, como la pide un lienzo. */
export const FUENTE_DEL_CUADRO = `600 ${LETRA_DEL_CUADRO}px ${LETRA_DE_LA_APP}`;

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

/** El ancho de un texto con la letra del cuadro, en unidades de la capa. */
export function medirEnPantalla(texto) {
  const c = elPincel();
  if (!c) return medirAOjo(texto);
  const ancho = c.measureText(String(texto ?? "")).width;
  return Number.isFinite(ancho) ? ancho : medirAOjo(texto);
}
