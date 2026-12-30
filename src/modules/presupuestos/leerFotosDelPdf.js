// LEER LAS FOTOS Y EL TEXTO DE UN PDF, HOJA POR HOJA.
//
// Es lo único de «las fotos de la cotización» que toca al lector de PDF. Lo que
// se hace con lo leído —qué es una foto, de qué rubro es— está en
// fotosDeLaCotizacion.js, que no sabe de PDF.
//
// El lector se recibe por parámetro: en la app es el de siempre
// (hojasDePdf.js), que se trae recién cuando hace falta; en las pruebas, el
// mismo paquete pedido desde node.

import { cajasDeLaPagina, puedeSerFoto, aRGBA } from "./fotosDeLaCotizacion.js";

/** Una cotización tiene pocas hojas; un catálogo, cien. Se leen las primeras. */
export const TOPE_DE_HOJAS = 30;

/** La imagen guardada en la hoja, esperando a que el lector termine de abrirla. */
function imagenDe(hoja, id) {
  if (typeof id !== "string") return Promise.resolve(id || null);
  const donde = id.startsWith("g_") ? hoja.commonObjs : hoja.objs;
  return new Promise(resolve => {
    let listo = false, reloj = null;
    const fin = v => { if (!listo) { listo = true; clearTimeout(reloj); resolve(v || null); } };
    // Una imagen rota no avisa nunca: no se la espera para siempre.
    reloj = setTimeout(() => fin(null), 4000);
    try { donde.get(id, fin); } catch { fin(null); }
  });
}

/** Los píxeles de una imagen que el lector entregó ya dibujada (pasa en algunos navegadores). */
function pixelesDelDibujo(img) {
  if (!img?.bitmap || typeof document === "undefined") return null;
  try {
    const lienzo = document.createElement("canvas");
    lienzo.width = img.width; lienzo.height = img.height;
    const ctx = lienzo.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    ctx.drawImage(img.bitmap, 0, 0);
    const d = ctx.getImageData(0, 0, lienzo.width, lienzo.height);
    lienzo.width = 0; lienzo.height = 0;
    return { data: d.data, width: d.width, height: d.height };
  } catch { return null; }
}

/**
 * @param pdfjs   el lector
 * @param fuente  { url } o { data: Uint8Array }
 * @returns { paginas: [{ numero, ancho, alto, cajas: [{ x, y, w, h, pw, ph, imagen }], textos: [{ s, x, y }] }], total }
 *   `imagen`: { data, width, height } en RGBA, solo en las que pueden ser una foto
 */
export async function leerFotosDelPdf(pdfjs, fuente, { tope = TOPE_DE_HOJAS } = {}) {
  // Sin OffscreenCanvas el lector entrega los píxeles de cada imagen, que es lo que se necesita.
  const doc = await pdfjs.getDocument({ ...fuente, isOffscreenCanvasSupported: false, isEvalSupported: false, verbosity: 0 }).promise;
  const paginas = [];
  try {
    for (let numero = 1; numero <= Math.min(doc.numPages, tope); numero++) {
      const hoja = await doc.getPage(numero);
      const vista = hoja.getViewport({ scale: 1 });
      const pagina = { numero, ancho: vista.width, alto: vista.height, cajas: [], textos: [] };
      const contenido = await hoja.getTextContent();
      pagina.textos = (contenido.items || []).filter(t => String(t.str || "").trim()).map(t => ({ s: t.str, x: t.transform[4], y: t.transform[5] }));
      const cajas = cajasDeLaPagina(pdfjs.OPS, await hoja.getOperatorList());
      for (const c of cajas) {
        if (!puedeSerFoto(c, pagina)) continue;
        const cruda = await imagenDe(hoja, c.id);
        const imagen = aRGBA(cruda) || pixelesDelDibujo(cruda);
        if (imagen) pagina.cajas.push({ ...c, imagen });
      }
      paginas.push(pagina);
    }
    return { paginas, total: doc.numPages };
  } finally {
    try { await doc.destroy(); } catch { /* ya estaba cerrado */ }
  }
}
