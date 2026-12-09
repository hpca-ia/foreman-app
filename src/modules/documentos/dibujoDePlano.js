// EL PLANO, DIBUJADO PARA MARCAR ENCIMA.
//
// Se dibuja una hoja por vez, más grande que en el resto de FOREMAN: un plano
// se mira con zoom, y lo que se busca es un eje o una cota. El lector de PDF es
// el mismo que dibuja las facturas en el iPad (lib/hojasDePdf.js).
//
// Se marca sobre lo que se puede ver: el PDF de la revisión, el PDF que
// acompaña a un CAD, o una imagen (un render). Un CAD solo no se puede dibujar.
import { cargarLector, escalaPara } from "../../lib/hojasDePdf";
import { enlaceArchivo } from "../../lib/archivos";
import { claseDeArchivo } from "./reglas";

/** A qué ancho se dibuja una hoja: nítida con zoom, sin pasarse de memoria en un iPad. */
export const ANCHO_DEL_PLANO = 2800;

/** Qué archivo de la revisión se dibuja: su PDF al lado, o el archivo si es un PDF o una imagen. */
export function archivoParaDibujar(revision) {
  if (revision?.vista) return revision.vista;
  const a = revision?.archivo;
  return a && (["pdf", "imagen"].includes(a.tipo) || ["pdf", "imagen"].includes(claseDeArchivo(a.nombre))) ? a : null;
}

/**
 * Abre el plano de una revisión.
 * @returns { hojas, hoja(n) → Promise<{ src }>, cerrar() } o { error }
 */
export async function abrirPlano(revision) {
  const a = archivoParaDibujar(revision);
  if (!a) return { error: "Este documento no tiene un PDF ni una imagen para mostrar. Subí una revisión con su PDF al lado." };
  const url = await enlaceArchivo(a.storage_path, 3600);
  if (!url) return { error: "No se pudo abrir el archivo." };
  if (a.tipo === "imagen" || claseDeArchivo(a.nombre) === "imagen") return { hojas: 1, hoja: async () => ({ src: url }), cerrar: () => {} };
  let doc;
  try {
    const pdfjs = await cargarLector();
    doc = await pdfjs.getDocument({ url }).promise;
  } catch {
    return { error: "No se pudo leer el PDF." };
  }
  return {
    hojas: doc.numPages,
    async hoja(n) {
      const pagina = await doc.getPage(Math.max(1, Math.min(doc.numPages, n)));
      const vista = pagina.getViewport({ scale: escalaPara(pagina.getViewport({ scale: 1 }).width, ANCHO_DEL_PLANO) });
      const lienzo = document.createElement("canvas");
      lienzo.width = Math.ceil(vista.width); lienzo.height = Math.ceil(vista.height);
      const ctx = lienzo.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, lienzo.width, lienzo.height);
      await pagina.render({ canvasContext: ctx, viewport: vista }).promise;
      const src = lienzo.toDataURL("image/jpeg", 0.9);
      // En un iPad, los lienzos grandes vivos se comen la memoria: se suelta enseguida.
      lienzo.width = 0; lienzo.height = 0;
      return { src };
    },
    cerrar() { try { doc.destroy(); } catch { /* ya estaba cerrado */ } },
  };
}
