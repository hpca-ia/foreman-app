// LAS PÁGINAS DE UN DOCUMENTO DEL PUNCH LIST, COMO IMÁGENES.
//
// Sirve para dos cosas: mandarle a NOVA cada página con su número —así dice de
// cuál salió cada observación, y un PDF pesado igual entra, porque viaja de a
// pocas páginas— y abrir la página de donde salió un punto.
//
// Un PDF se dibuja con el lector que FOREMAN ya usa (lib/hojasDePdf.js). Una
// foto es un documento de una sola página.
import { cargarLector, escalaPara } from "../../../lib/hojasDePdf";
import { comprimirImagen } from "../../../lib/imagenes";
import { esFoto, ANCHO_DE_LECTURA } from "./reglasDeDocumentos.js";

const comoTexto = blob => new Promise((listo, fallo) => {
  const lector = new FileReader();
  lector.onload = () => listo(String(lector.result || ""));
  lector.onerror = () => fallo(lector.error || new Error("No se pudo leer el archivo."));
  lector.readAsDataURL(blob);
});

/** De «data:image/jpeg;base64,AAAA» saca el tipo y los datos, que es lo que se le manda a NOVA. */
export function partesDe(src) {
  const m = /^data:([^;,]+);base64,(.*)$/s.exec(String(src || ""));
  return m ? { tipo: m[1], datos: m[2] } : { tipo: "image/jpeg", datos: "" };
}

/**
 * Abre un documento para dibujar sus páginas.
 *
 * @param fuente  el archivo recién elegido (File) o la dirección firmada del que está guardado
 * @param nombre  su nombre: por ahí se sabe si es una foto
 * @returns { paginas, esImagen, pagina(n, ancho) → Promise<{ src, ancho, alto }>, cerrar() } o { error }
 */
export async function abrirDocumento(fuente, nombre = "") {
  if (!fuente) return { error: "No se pudo abrir el documento." };
  const deArchivo = typeof fuente !== "string";
  if (esFoto({ name: nombre || fuente?.name, type: deArchivo ? fuente.type : "" })) {
    let src = null;
    return {
      paginas: 1, esImagen: true,
      async pagina() {
        if (src) return { src };
        let blob = fuente;
        if (!deArchivo) {
          const r = await fetch(fuente);
          if (!r.ok) throw new Error("No se pudo bajar la foto.");
          const bajado = await r.blob();
          blob = new File([bajado], nombre || "foto.jpg", { type: bajado.type || "image/jpeg" });
        }
        // Una foto de celular pesa 4 a 8 MB: se achica antes de mandarla, como las facturas.
        src = await comoTexto(await comprimirImagen(blob));
        return { src };
      },
      cerrar() { src = null; },
    };
  }
  let doc;
  try {
    const pdfjs = await cargarLector();
    doc = await pdfjs.getDocument(deArchivo ? { data: new Uint8Array(await fuente.arrayBuffer()) } : { url: fuente }).promise;
  } catch {
    return { error: "No se pudo abrir ese PDF. Si tiene clave, guardalo sin clave y subilo de nuevo." };
  }
  return {
    paginas: doc.numPages, esImagen: false,
    async pagina(n, ancho = ANCHO_DE_LECTURA) {
      const hoja = await doc.getPage(Math.max(1, Math.min(doc.numPages, Number(n) || 1)));
      const suya = hoja.getViewport({ scale: 1 });
      // Una hoja apaisada —una tabla de Excel— se dibuja más ancha: con el mismo ancho que una parada, la letra quedaría más chica.
      const vista = hoja.getViewport({ scale: escalaPara(suya.width, suya.width > suya.height ? Math.round(ancho * 1.2) : ancho) });
      const lienzo = document.createElement("canvas");
      lienzo.width = Math.ceil(vista.width); lienzo.height = Math.ceil(vista.height);
      const ctx = lienzo.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, lienzo.width, lienzo.height);
      await hoja.render({ canvasContext: ctx, viewport: vista }).promise;
      const src = lienzo.toDataURL("image/jpeg", 0.82);
      const medida = { ancho: lienzo.width, alto: lienzo.height };
      // En un iPad, los lienzos grandes vivos se comen la memoria: se suelta enseguida.
      lienzo.width = 0; lienzo.height = 0;
      return { src, ...medida };
    },
    cerrar() { try { doc.destroy(); } catch { /* ya estaba cerrado */ } },
  };
}
