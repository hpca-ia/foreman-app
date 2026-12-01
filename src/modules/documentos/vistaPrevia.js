// LA MINIATURA DE UNA REVISIÓN: la primera hoja del PDF, como imagen liviana.
//
// Para reconocer un plano en la lista sin abrirlo, y sin bajar el archivo
// entero por la red de la obra. Se saca en el navegador al subir, con el mismo
// lector que ya dibuja las facturas en el iPad (lib/hojasDePdf.js).
//
// De un CAD o de un modelo no se puede sacar: por eso esos se suben con su PDF
// al lado, y la miniatura sale de ese PDF.
import { hojasDelPdf } from "../../lib/hojasDePdf";
import { claseDeArchivo } from "./reglas";

const ANCHO = 900;

/**
 * @param archivo  el File elegido (un PDF)
 * @returns un Blob JPEG con la primera hoja, o null si no es un PDF o no se pudo leer
 */
export async function miniaturaDe(archivo) {
  if (!archivo || claseDeArchivo(archivo.name) !== "pdf") return null;
  const url = URL.createObjectURL(archivo);
  try {
    const { hojas } = await hojasDelPdf(url, { ancho: ANCHO, tope: 1 });
    if (!hojas[0]?.src) return null;
    return await (await fetch(hojas[0].src)).blob();
  } catch {
    // Un PDF que no se deja leer se sube igual: solo queda sin miniatura.
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
