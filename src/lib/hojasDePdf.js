// LAS HOJAS DE UN PDF, COMO IMÁGENES.
//
// Hernán, 28/11/2026, trabajando en el iPad: «para editar las TR debo poder ver
// la factura al momento de reasignar... no me deja en ningún lado». El papel
// estaba —27 de los 28 documentos sin asignar lo tienen— pero 21 son PDF, y en
// el iPad un PDF no se dibuja adentro de la página: el visor del navegador que
// lo muestra en una computadora ahí no existe. Quedaba un cuadro en blanco, o
// se abría afuera de FOREMAN y había que volver.
//
// Acá el PDF se lee y cada hoja se dibuja como una imagen, que se ve igual en
// cualquier aparato. El lector (pdf.js) pesa, así que se trae recién cuando
// hace falta mostrar un PDF.

let lector = null;

/** El lector de PDF, traído una sola vez. */
export async function cargarLector() {
  if (!lector) {
    lector = (async () => {
      const pdfjs = await import("pdfjs-dist/legacy/build/pdf");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.js", import.meta.url).toString();
      return pdfjs;
    })();
    lector.catch(() => { lector = null; });
  }
  return lector;
}

/** A qué ancho se dibuja: nítido para leer un precio, sin pasarse de memoria en un teléfono. */
export const ANCHO_DE_HOJA = 1400;
/** Una factura tiene una o dos hojas; un contrato escaneado, cien. Se dibujan las primeras. */
export const TOPE_DE_HOJAS = 12;

/** La escala para que una hoja de `anchoHoja` puntos salga de `ancho` píxeles, sin pasar de 3×. */
export function escalaPara(anchoHoja, ancho = ANCHO_DE_HOJA) {
  const a = Number(anchoHoja) || 0;
  if (!(a > 0)) return 1;
  return Math.max(0.5, Math.min(3, ancho / a));
}

/**
 * Dibuja las hojas de un PDF.
 *
 * @param url      la dirección del PDF (el enlace firmado del depósito)
 * @param onHoja   se llama con cada hoja lista: ({ numero, de, src, ancho, alto })
 * @param sigue    función que devuelve false si ya no hace falta seguir
 * @returns { hojas, total } — `total` puede ser mayor que las dibujadas
 */
export async function hojasDelPdf(url, { onHoja, sigue = () => true, ancho = ANCHO_DE_HOJA, tope = TOPE_DE_HOJAS } = {}) {
  const pdfjs = await cargarLector();
  const tarea = pdfjs.getDocument({ url });
  const doc = await tarea.promise;
  const hojas = [];
  try {
    for (let n = 1; n <= Math.min(doc.numPages, tope); n++) {
      if (!sigue()) break;
      const hoja = await doc.getPage(n);
      const vista = hoja.getViewport({ scale: escalaPara(hoja.getViewport({ scale: 1 }).width, ancho) });
      const lienzo = document.createElement("canvas");
      lienzo.width = Math.ceil(vista.width); lienzo.height = Math.ceil(vista.height);
      const ctx = lienzo.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, lienzo.width, lienzo.height);
      await hoja.render({ canvasContext: ctx, viewport: vista }).promise;
      const lista = { numero: n, de: doc.numPages, src: lienzo.toDataURL("image/jpeg", 0.88), ancho: lienzo.width, alto: lienzo.height };
      // El lienzo se suelta enseguida: en un iPad, doce lienzos grandes vivos
      // a la vez se quedan sin memoria.
      lienzo.width = 0; lienzo.height = 0;
      hojas.push(lista);
      onHoja?.(lista);
    }
  } finally {
    try { await doc.destroy(); } catch { /* ya estaba cerrado */ }
  }
  return { hojas, total: doc.numPages };
}
