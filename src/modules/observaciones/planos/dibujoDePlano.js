// EL PLANO, DIBUJADO PARA MARCAR ENCIMA.
//
// Se dibuja una hoja por vez, más grande que en el resto de FOREMAN: un plano
// se mira con zoom, y lo que se busca es un eje o una cota. El lector de PDF es
// el mismo que dibuja las facturas en el iPad (lib/hojasDePdf.js).
//
// Se marca sobre lo que se puede ver: el PDF de la revisión, el PDF que
// acompaña a un CAD, o una imagen (un render, una foto). Un CAD solo no se
// puede dibujar.
//
// NÍTIDO CON ZOOM. La hoja entera se dibuja una vez, a 2.800 píxeles de ancho:
// alcanza para verla completa en cualquier pantalla. Con zoom, esa imagen se
// estira y se borronea; entonces se vuelve a dibujar SOLO EL PEDAZO QUE SE VE,
// a la resolución de la pantalla (`afinar`). Así no hace falta un lienzo
// gigante, que en un iPad no entra en memoria.
import { cargarLector, escalaPara } from "../../../lib/hojasDePdf";
import { enlaceArchivo } from "../../../lib/archivos";
import { claseDeArchivo } from "../../documentos/reglas";

/** A qué ancho se dibuja una hoja entera: nítida a lo ancho, sin pasarse de memoria en un iPad. */
export const ANCHO_DEL_PLANO = 2800;
/** El pedazo nítido no pasa de esto (16 millones de píxeles es el tope de un lienzo en Safari). */
const TOPE_DE_PIXELES = 12e6;

/** Qué archivo de la revisión se dibuja: su PDF al lado, o el archivo si es un PDF o una imagen. */
export function archivoParaDibujar(revision) {
  if (revision?.vista) return revision.vista;
  const a = revision?.archivo;
  return a && (["pdf", "imagen"].includes(a.tipo) || ["pdf", "imagen"].includes(claseDeArchivo(a.nombre))) ? a : null;
}

/** Abre una imagen ya firmada (una foto de la observación). */
export function abrirImagen(url) {
  if (!url) return { error: "No se pudo abrir la foto." };
  return { hojas: 1, esImagen: true, hoja: async () => ({ src: url }), afinar: async () => null, cancelar() {}, cerrar() {} };
}

/**
 * Abre el plano de una revisión.
 * @returns { hojas, hoja(n, ancho?) → Promise<{ src, ancho, alto, anchoPt, altoPt }>, medidas(n) → Promise<{ anchoPt, altoPt }> (solo un PDF), afinar(n, pedazo) → Promise<{ lienzo, x, y, w, h } | null>, cancelar(), cerrar() } o { error }
 */
export async function abrirPlano(revision) {
  const a = archivoParaDibujar(revision);
  if (!a) return { error: "Este documento no tiene un PDF ni una imagen para mostrar. Subí una revisión con su PDF al lado." };
  const url = await enlaceArchivo(a.storage_path, 3600);
  if (!url) return { error: "No se pudo abrir el archivo." };
  if (a.tipo === "imagen" || claseDeArchivo(a.nombre) === "imagen") return abrirImagen(url);
  let doc;
  try {
    const pdfjs = await cargarLector();
    doc = await pdfjs.getDocument({ url }).promise;
  } catch {
    return { error: "No se pudo leer el PDF." };
  }
  let tarea = null;
  const cancelar = () => { try { tarea?.cancel(); } catch { /* ya terminó */ } tarea = null; };
  return {
    hojas: doc.numPages,
    /** La hoja dibujada entera. `ancho`: a cuántos píxeles de ancho; menos, para verla chica (dos versiones lado a lado). */
    async hoja(n, ancho = ANCHO_DEL_PLANO) {
      const pagina = await doc.getPage(Math.max(1, Math.min(doc.numPages, n)));
      const papel = pagina.getViewport({ scale: 1 });
      const vista = pagina.getViewport({ scale: escalaPara(papel.width, Math.max(200, Math.min(ANCHO_DEL_PLANO, Number(ancho) || ANCHO_DEL_PLANO))) });
      const lienzo = document.createElement("canvas");
      lienzo.width = Math.ceil(vista.width); lienzo.height = Math.ceil(vista.height);
      const ctx = lienzo.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, lienzo.width, lienzo.height);
      await pagina.render({ canvasContext: ctx, viewport: vista }).promise;
      const src = lienzo.toDataURL("image/jpeg", 0.9);
      const medida = { ancho: lienzo.width, alto: lienzo.height };
      // En un iPad, los lienzos grandes vivos se comen la memoria: se suelta enseguida.
      lienzo.width = 0; lienzo.height = 0;
      // El tamaño del papel, en puntos de PDF (1/72 de pulgada): con él Materiales dice a qué escala quedó la hoja.
      return { src, ...medida, anchoPt: papel.width, altoPt: papel.height };
    },
    /** Cuánto mide el papel de una hoja, en puntos de PDF, sin dibujarla: para saber si la hoja de otra versión mide igual. */
    async medidas(n) {
      const pagina = await doc.getPage(Math.max(1, Math.min(doc.numPages, n)));
      const papel = pagina.getViewport({ scale: 1 });
      return { anchoPt: papel.width, altoPt: papel.height };
    },
    /**
     * Dibuja nítido solo el pedazo que se ve. Lo hace en un lienzo aparte y lo
     * entrega terminado: mientras tanto se sigue viendo la hoja entera.
     */
    async afinar(n, pedazo) {
      cancelar();
      if (!pedazo) return null;
      const pagina = await doc.getPage(Math.max(1, Math.min(doc.numPages, n)));
      const base = pagina.getViewport({ scale: 1 });
      const vista = pagina.getViewport({ scale: Math.min(pedazo.anchoDeseado / base.width, 40) });
      const px = Math.floor(pedazo.x * vista.width), py = Math.floor(pedazo.y * vista.height);
      const pw = Math.ceil(pedazo.w * vista.width), ph = Math.ceil(pedazo.h * vista.height);
      if (pw < 1 || ph < 1 || pw * ph > TOPE_DE_PIXELES) return null;
      const lienzo = document.createElement("canvas");
      lienzo.width = pw; lienzo.height = ph;
      const ctx = lienzo.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, pw, ph);
      const esta = pagina.render({ canvasContext: ctx, viewport: vista, transform: [1, 0, 0, 1, -px, -py] });
      tarea = esta;
      try {
        await esta.promise;
      } catch {
        lienzo.width = 0; lienzo.height = 0;
        return null;
      } finally {
        if (tarea === esta) tarea = null;
      }
      return { lienzo, x: px / vista.width, y: py / vista.height, w: pw / vista.width, h: ph / vista.height };
    },
    cancelar,
    cerrar() { cancelar(); try { doc.destroy(); } catch { /* ya estaba cerrado */ } },
  };
}
