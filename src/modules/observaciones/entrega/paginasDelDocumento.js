// LAS PÁGINAS DE UN DOCUMENTO DEL PUNCH LIST, COMO IMÁGENES.
//
// Sirve para dos cosas: mandarle a NOVA cada página con su número —así dice de
// cuál salió cada observación, y un PDF pesado igual entra, porque viaja de a
// pocas páginas— y abrir la página de donde salió un punto.
//
// Un PDF se dibuja con el lector que FOREMAN ya usa (lib/hojasDePdf.js). Una
// foto es un documento de una sola página.
//
// Y para una tercera: traer las FOTOS del documento a cada punto. El lector de
// PDF dice dónde está cada imagen de la página (`fotos`); la página se puede
// dibujar con cada una numerada, para que NOVA diga de qué observación es
// (`pagina(n, ancho, marcas)`), y cada foto se recorta sola (`recorte`).
import { cargarLector, escalaPara } from "../../../lib/hojasDePdf";
import { comprimirImagen } from "../../../lib/imagenes";
import { esFoto, ANCHO_DE_LECTURA } from "./reglasDeDocumentos.js";
import { cajasDeLasImagenes, fotosDeLaPagina, ANCHO_DEL_RECORTE } from "./reglasDeFotos.js";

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

const ROJO = "#e11d48";

/** Dibuja sobre la página el recuadro y el número de cada imagen: [{ numero, caja }], la caja en milésimas. */
function dibujarMarcas(ctx, anchoPx, altoPx, marcas = []) {
  const grosor = Math.max(3, Math.round(anchoPx / 320));
  const letra = Math.max(22, Math.round(anchoPx / 42));
  ctx.save();
  ctx.lineWidth = grosor; ctx.strokeStyle = ROJO; ctx.textBaseline = "middle"; ctx.textAlign = "center";
  ctx.font = `bold ${letra}px Arial, Helvetica, sans-serif`;
  for (const m of marcas) {
    const x = (m.caja[0] / 1000) * anchoPx, y = (m.caja[1] / 1000) * altoPx;
    const w = ((m.caja[2] - m.caja[0]) / 1000) * anchoPx, h = ((m.caja[3] - m.caja[1]) / 1000) * altoPx;
    ctx.strokeRect(x, y, w, h);
    // El número, en una pastilla adentro de la esquina: así no tapa el texto de al lado.
    const texto = String(m.numero);
    const pw = Math.max(letra * 1.5, ctx.measureText(texto).width + letra * 0.7), ph = letra * 1.35;
    ctx.fillStyle = ROJO; ctx.fillRect(x, y, pw, ph);
    ctx.fillStyle = "#fff"; ctx.fillText(texto, x + pw / 2, y + ph / 2 + 1);
  }
  ctx.restore();
}

const comoArchivo = (lienzo, calidad = 0.86) => new Promise((listo, fallo) => {
  lienzo.toBlob(b => (b ? listo(b) : fallo(new Error("No se pudo recortar la foto."))), "image/jpeg", calidad);
});

const comoImagen = src => new Promise((listo, fallo) => {
  const img = new Image();
  img.onload = () => listo(img);
  img.onerror = () => fallo(new Error("No se pudo abrir la foto."));
  img.src = src;
});

/**
 * Abre un documento para dibujar sus páginas.
 *
 * @param fuente  el archivo recién elegido (File) o la dirección firmada del que está guardado
 * @param nombre  su nombre: por ahí se sabe si es una foto
 * @returns { paginas, esImagen, cerrar(),
 *            pagina(n, ancho, marcas) → Promise<{ src, ancho, alto }>,
 *            fotos(n) → Promise<{ fotos: [caja], escaneo }>: dónde están las imágenes de esa página,
 *            recorte(n, caja) → Promise<Blob>: esa parte de la página, como foto }
 *          o { error }. Las cajas van en milésimas de la página.
 */
export async function abrirDocumento(fuente, nombre = "") {
  if (!fuente) return { error: "No se pudo abrir el documento." };
  const deArchivo = typeof fuente !== "string";
  if (esFoto({ name: nombre || fuente?.name, type: deArchivo ? fuente.type : "" })) {
    let src = null;
    const laFoto = async () => {
      if (src) return src;
      let blob = fuente;
      if (!deArchivo) {
        const r = await fetch(fuente);
        if (!r.ok) throw new Error("No se pudo bajar la foto.");
        const bajado = await r.blob();
        blob = new File([bajado], nombre || "foto.jpg", { type: bajado.type || "image/jpeg" });
      }
      // Una foto de celular pesa 4 a 8 MB: se achica antes de mandarla, como las facturas.
      src = await comoTexto(await comprimirImagen(blob));
      return src;
    };
    return {
      paginas: 1, esImagen: true,
      async pagina() { return { src: await laFoto() }; },
      // Una foto de una hoja es como una hoja escaneada: no tiene imágenes sueltas.
      async fotos() { return { fotos: [], escaneo: true }; },
      async recorte(_n, caja) {
        const img = await comoImagen(await laFoto());
        const x = (caja[0] / 1000) * img.naturalWidth, y = (caja[1] / 1000) * img.naturalHeight;
        const w = ((caja[2] - caja[0]) / 1000) * img.naturalWidth, h = ((caja[3] - caja[1]) / 1000) * img.naturalHeight;
        const escala = Math.min(1, ANCHO_DEL_RECORTE / Math.max(1, w));
        const lienzo = document.createElement("canvas");
        lienzo.width = Math.max(1, Math.round(w * escala)); lienzo.height = Math.max(1, Math.round(h * escala));
        lienzo.getContext("2d").drawImage(img, x, y, w, h, 0, 0, lienzo.width, lienzo.height);
        const archivo = await comoArchivo(lienzo);
        lienzo.width = 0; lienzo.height = 0;
        return archivo;
      },
      cerrar() { src = null; },
    };
  }
  let doc, pdfjs;
  try {
    pdfjs = await cargarLector();
    doc = await pdfjs.getDocument(deArchivo ? { data: new Uint8Array(await fuente.arrayBuffer()) } : { url: fuente }).promise;
  } catch {
    return { error: "No se pudo abrir ese PDF. Si tiene clave, guardalo sin clave y subilo de nuevo." };
  }
  const laHoja = n => doc.getPage(Math.max(1, Math.min(doc.numPages, Number(n) || 1)));
  return {
    paginas: doc.numPages, esImagen: false,
    async pagina(n, ancho = ANCHO_DE_LECTURA, marcas = null) {
      const hoja = await laHoja(n);
      const suya = hoja.getViewport({ scale: 1 });
      // Una hoja apaisada —una tabla de Excel— se dibuja más ancha: con el mismo ancho que una parada, la letra quedaría más chica.
      const vista = hoja.getViewport({ scale: escalaPara(suya.width, suya.width > suya.height ? Math.round(ancho * 1.2) : ancho) });
      const lienzo = document.createElement("canvas");
      lienzo.width = Math.ceil(vista.width); lienzo.height = Math.ceil(vista.height);
      const ctx = lienzo.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, lienzo.width, lienzo.height);
      await hoja.render({ canvasContext: ctx, viewport: vista }).promise;
      if (marcas?.length) dibujarMarcas(ctx, lienzo.width, lienzo.height, marcas);
      const src = lienzo.toDataURL("image/jpeg", 0.82);
      const medida = { ancho: lienzo.width, alto: lienzo.height };
      // En un iPad, los lienzos grandes vivos se comen la memoria: se suelta enseguida.
      lienzo.width = 0; lienzo.height = 0;
      return { src, ...medida };
    },
    async fotos(n) {
      const hoja = await laHoja(n);
      return fotosDeLaPagina(cajasDeLasImagenes(await hoja.getOperatorList(), pdfjs.OPS, hoja.getViewport({ scale: 1 })));
    },
    // Se dibuja SOLO esa parte de la página, y más grande: la foto sale con todo el detalle que tenga en el PDF.
    async recorte(n, caja) {
      const hoja = await laHoja(n);
      const suya = hoja.getViewport({ scale: 1 });
      const w = ((caja[2] - caja[0]) / 1000) * suya.width, h = ((caja[3] - caja[1]) / 1000) * suya.height;
      const escala = Math.max(0.5, Math.min(4, ANCHO_DEL_RECORTE / Math.max(1, w), (ANCHO_DEL_RECORTE * 1.4) / Math.max(1, h)));
      const vista = hoja.getViewport({ scale: escala, offsetX: -(caja[0] / 1000) * suya.width * escala, offsetY: -(caja[1] / 1000) * suya.height * escala });
      const lienzo = document.createElement("canvas");
      lienzo.width = Math.max(1, Math.round(w * escala)); lienzo.height = Math.max(1, Math.round(h * escala));
      const ctx = lienzo.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, lienzo.width, lienzo.height);
      await hoja.render({ canvasContext: ctx, viewport: vista }).promise;
      const archivo = await comoArchivo(lienzo);
      lienzo.width = 0; lienzo.height = 0;
      return archivo;
    },
    cerrar() { try { doc.destroy(); } catch { /* ya estaba cerrado */ } },
  };
}
