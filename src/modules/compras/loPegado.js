// PEGAR UNA COTIZACIÓN: una captura de pantalla o un documento copiado.
//
// Hernán, 3/12/2026: «cuando se suba cotización en órdenes de compra, también
// que se pueda pegar un print screen o doc». La cotización muchas veces llega
// por WhatsApp o por correo: lo natural es recortarla y pegarla, no guardarla
// con un nombre que nadie va a encontrar para después buscarla en un diálogo
// de archivos.
//
// Acá están las reglas, sin pantalla: qué de lo pegado es un papel, cuándo un
// pegado es texto para un campo y no se toca, y qué nombre lleva una captura.

const EXTENSION = {
  "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif",
  "image/heic": "heic", "application/pdf": "pdf",
};

export const NADA_QUE_PEGAR = "No hay ninguna captura copiada. Copiá la captura y volvé a tocar «Pegar». Un documento (PDF, Word, Excel) se pega con Cmd+V o se sube con el botón de al lado.";
export const NO_SE_PUDO_LEER_LO_COPIADO = "No se pudo leer lo copiado. Tocá «Pegar» otra vez y aceptá el aviso del navegador, o subí el archivo con el botón de al lado.";

/**
 * El archivo que viene en un pegado (Cmd+V), o null si lo pegado no trae
 * ninguno. Sirve una captura y sirve un archivo copiado desde la carpeta.
 * Si hay varios, primero el PDF, después la imagen, después lo que haya.
 */
export function archivoDeLoPegado(portapapeles) {
  const items = [...(portapapeles?.items || [])].filter(i => i && i.kind === "file");
  const elegido = items.find(i => i.type === "application/pdf")
    || items.find(i => /^image\//.test(i.type || ""))
    || items[0];
  const archivo = elegido?.getAsFile?.() || null;
  return archivo || [...(portapapeles?.files || [])][0] || null;
}

/**
 * Pegar texto en un campo es pegar texto. Excel y Word copian a la vez el
 * texto y su dibujo: si eso cae en la descripción, es la descripción lo que
 * se quiso llenar, no subir una cotización.
 */
export function esTextoParaElCampo(portapapeles, destino) {
  if (!destino || !/^(INPUT|TEXTAREA)$/.test(String(destino.tagName || "").toUpperCase())) return false;
  return [...(portapapeles?.types || [])].includes("text/plain");
}

/**
 * Otra parte de la ventana ya tiene su lugar para pegar (los anexos): lo que
 * se pega ahí es de ahí, y no se sube además como cotización.
 */
export function esDeOtroLugarParaPegar(destino) {
  return !!destino && destino.isContentEditable === true;
}

/**
 * El nombre con el que se guarda lo pegado. Un archivo copiado conserva el
 * suyo. Una captura no tiene nombre —el navegador le pone «image.png» a
 * todas—, así que lleva la fecha y la hora: se distinguen entre sí y, si NOVA
 * no llega a leer el proveedor, la fila no dice «image».
 */
export function nombreDeLoPegado(archivo, ahora = new Date()) {
  const nombre = String(archivo?.name || "").trim();
  const sinNombre = !nombre || /^(image|imagen|pasted[ _-]?(graphic|image)?([ _-]?\d+)?)\.[a-z0-9]+$/i.test(nombre);
  if (!sinNombre) return nombre;
  const ext = EXTENSION[archivo?.type] || (nombre.match(/\.([a-z0-9]+)$/i)?.[1] || "png").toLowerCase();
  const dos = n => String(n).padStart(2, "0");
  return `captura-${ahora.getFullYear()}-${dos(ahora.getMonth() + 1)}-${dos(ahora.getDate())}-${dos(ahora.getHours())}h${dos(ahora.getMinutes())}.${ext}`;
}

/** Lo pegado, listo para subir: el mismo archivo, con un nombre que diga algo. */
export function conNombre(archivo, ahora = new Date()) {
  const nombre = nombreDeLoPegado(archivo, ahora);
  if (nombre === archivo.name) return archivo;
  return new File([archivo], nombre, { type: archivo.type || "application/octet-stream" });
}

/** De los tipos de un ítem del portapapeles, el que sirve como papel. */
export function tipoQueSirve(tipos) {
  const t = [...(tipos || [])];
  return t.find(x => x === "application/pdf") || t.find(x => /^image\//.test(x)) || null;
}

/**
 * EL BOTÓN «PEGAR». En el iPad y en el teléfono no hay Cmd+V: se le pide al
 * navegador lo copiado, y el navegador le pregunta a la persona si lo deja.
 * Por ese camino llegan capturas e imágenes; un archivo copiado no.
 *
 * @param portapapeles  navigator.clipboard (se pasa para poder probarlo)
 * @returns { archivo } o { error }
 */
export async function archivoDelPortapapeles(portapapeles, ahora = new Date()) {
  if (!portapapeles || typeof portapapeles.read !== "function") return { error: NO_SE_PUDO_LEER_LO_COPIADO };
  let items;
  try { items = await portapapeles.read(); } catch { return { error: NO_SE_PUDO_LEER_LO_COPIADO }; }
  for (const item of items || []) {
    const tipo = tipoQueSirve(item.types);
    if (!tipo) continue;
    let contenido;
    try { contenido = await item.getType(tipo); } catch { continue; }
    return { archivo: new File([contenido], nombreDeLoPegado({ name: "", type: tipo }, ahora), { type: tipo }) };
  }
  return { error: NADA_QUE_PEGAR };
}
