// LA MINIATURA DE UNA REVISIÓN: la primera hoja del PDF, como imagen liviana.
//
// Para reconocer un plano en la lista sin abrirlo, y sin bajar el archivo
// entero por la red de la obra. Se saca en el navegador al subir, con el mismo
// lector que ya dibuja las facturas en el iPad (lib/hojasDePdf.js).
//
// De un CAD o de un modelo no se puede sacar: por eso esos se suben con su PDF
// al lado, y la miniatura sale de ese PDF.
import { hojasDelPdf } from "../../lib/hojasDePdf";
import { enlaceArchivo } from "../../lib/archivos";
import { claseDeArchivo } from "./reglas";
import { seLeeEntero } from "./subidaReglas";

const ANCHO = 900;

/**
 * @param archivo  el File elegido (un PDF), o uno traído de la nube
 * @returns un Blob JPEG con la primera hoja, o null si no es un PDF o no se pudo leer
 */
export async function miniaturaDe(archivo) {
  if (!archivo || claseDeArchivo(archivo.name) !== "pdf") return null;
  // Lo muy pesado no se lee entero en el navegador: sube sin miniatura.
  if (!seLeeEntero(archivo)) return null;
  // Lo traído de la nube no está en la computadora: se lee del depósito.
  const url = archivo.traido ? await enlaceArchivo(archivo.traido.ruta, 600) : URL.createObjectURL(archivo);
  if (!url) return null;
  try {
    const { hojas } = await hojasDelPdf(url, { ancho: ANCHO, tope: 1 });
    if (!hojas[0]?.src) return null;
    return await (await fetch(hojas[0].src)).blob();
  } catch {
    // Un PDF que no se deja leer se sube igual: solo queda sin miniatura.
    return null;
  } finally {
    if (!archivo.traido) URL.revokeObjectURL(url);
  }
}
