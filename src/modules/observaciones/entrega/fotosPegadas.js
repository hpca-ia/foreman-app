// PEGAR UNA CAPTURA Y ARRASTRAR FOTOS A UN PUNTO DEL PUNCH LIST: las reglas.
//
// Hernán, 23/12/2026: «en punch list aparte de subir o elegir fotos, poder
// hacer copy paste de una pantalla» y «o arrastrar fotos».
//
// Una foto llega a un punto de cuatro maneras: la cámara, la galería, PEGADA
// (una captura de pantalla copiada: ⌘V, Ctrl+V o el botón «Pegar») y ARRASTRADA
// desde otra ventana. Las cuatro suben igual (observaciones.js → subirFotoObs):
// acá solo se saca, de lo pegado o de lo soltado, qué es una imagen.
//
// No trae nada de otro archivo: lo usan la ficha y las pruebas.

/** ¿Es una imagen? Por su tipo y, si no lo dice (pasa al arrastrar desde algunas carpetas), por cómo termina su nombre. */
export const esImagen = a => /^image\//i.test(String(a?.type || ""))
  || (!String(a?.type || "") && /\.(jpe?g|png|webp|gif|heic|heif|bmp|tiff?)$/i.test(String(a?.name || "")));

/** ¿Lo que se está arrastrando son archivos? Un texto o un enlace arrastrado no es para acá. */
export const traeArchivos = traslado => [...(traslado?.types || [])].includes("Files");

/**
 * Lo que trae algo pegado o soltado (`clipboardData` o `dataTransfer`).
 * Primero sus archivos; si no los lista —algunos navegadores, al pegar, solo
 * dan los ítems—, los ítems que son archivos.
 * @returns { imagenes: File[], otros: cuántos archivos que no son imagen }
 */
export function imagenesDe(traslado) {
  let archivos = [...(traslado?.files || [])];
  if (!archivos.length) {
    archivos = [...(traslado?.items || [])].filter(i => i?.kind === "file").map(i => i.getAsFile?.()).filter(Boolean);
  }
  const imagenes = archivos.filter(esImagen);
  return { imagenes, otros: archivos.length - imagenes.length };
}

/** ¿Lo pegado trae texto? En un casillero de escribir, el texto gana: se pega como siempre y no sube nada. */
export const traeTexto = traslado => {
  try { return String(traslado?.getData?.("text/plain") || "").trim() !== ""; } catch { return false; }
};

const EXTENSIONES = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif", "image/heic": "heic", "image/heif": "heif", "image/tiff": "tiff", "image/bmp": "bmp" };
const dos = n => String(n).padStart(2, "0");

/** El nombre con el que sube una captura pegada con el botón: «captura-20261223-153012.png». */
export function nombreDeCaptura(tipo = "image/png", ahora = new Date(), orden = 0) {
  const sello = `${ahora.getFullYear()}${dos(ahora.getMonth() + 1)}${dos(ahora.getDate())}-${dos(ahora.getHours())}${dos(ahora.getMinutes())}${dos(ahora.getSeconds())}`;
  return `captura-${sello}${orden ? `-${orden + 1}` : ""}.${EXTENSIONES[String(tipo).toLowerCase()] || "png"}`;
}

/**
 * Las imágenes del portapapeles leído con el botón «Pegar»
 * (`navigator.clipboard.read()` → ClipboardItem[]), como archivos para subir.
 * De cada cosa copiada va una sola imagen: la PNG si está, que es como copia
 * una captura.
 */
export async function imagenesDelPortapapeles(items = [], ahora = new Date()) {
  const imagenes = [];
  for (const item of items || []) {
    const tipos = [...(item?.types || [])].filter(t => /^image\//i.test(t));
    const tipo = tipos.find(t => /png/i.test(t)) || tipos[0];
    if (!tipo) continue;
    const trozo = await item.getType(tipo);
    imagenes.push(new File([trozo], nombreDeCaptura(tipo, ahora, imagenes.length), { type: tipo }));
  }
  return imagenes;
}

/** Las dos mitades de «FOTOS»: el momento con que se guarda la foto, cómo se llama y la clase de su mitad en la ficha. */
export const LADOS = [
  { momento: "problema", dice: "Cómo estaba", clase: "como-estaba" },
  { momento: "solucion", dice: "Cómo quedó", clase: "como-quedo" },
];

/** «1 captura» / «3 fotos»: lo que llegó, para preguntar dónde va. */
export const cuantasDice = (n, pegadas = false) => (pegadas
  ? (n === 1 ? "1 captura" : `${n} capturas`)
  : (n === 1 ? "1 foto" : `${n} fotos`));

/** Lo que se dice cuando lo pegado o lo soltado no trae ninguna imagen. */
export function sinImagenDice({ otros = 0, pegado = false } = {}) {
  if (otros > 0) return otros === 1 ? "Eso no es una imagen: acá van fotos y capturas de pantalla." : "Eso no son imágenes: acá van fotos y capturas de pantalla.";
  return pegado
    ? "En el portapapeles no hay ninguna imagen. Copiá la captura de pantalla y pegala de nuevo."
    : "Acá se sueltan fotos: eso no trae ninguna imagen.";
}

/**
 * Lo que se dice cuando el botón «Pegar» no puede leer el portapapeles: el
 * navegador no sabe, o no lo dejaron. Safari, en la Mac y en el iPad, antes de
 * dejar leer muestra un cartelito «Pegar» que hay que tocar.
 */
export const PEGAR_A_MANO = "No se pudo leer el portapapeles. Si al tocar el botón aparece un cartelito que dice «Pegar», tocalo. O pegá con el teclado: ⌘V en la Mac, Ctrl+V en Windows.";
