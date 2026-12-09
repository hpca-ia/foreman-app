// LA SUBIDA QUE SE REANUDA: reglas, sin red.
//
// Hernán, 9/12/2026: si se corta el internet a mitad de un archivo pesado —en
// la obra pasa—, la subida sigue desde donde quedó en vez de empezar de cero.
// El depósito lo permite si el archivo se manda en pedazos (protocolo TUS).

const MB = 1024 * 1024;

// El depósito de Supabase exige pedazos de 6 MB exactos (el último, lo que quede).
export const PEDAZO = 6 * MB;

/**
 * ¿Este archivo se sube en pedazos? Lo liviano va de una, como siempre: para
 * un PDF de 2 MB armar una subida por partes es más lento que mandarlo.
 */
export const vaEnPedazos = archivo => Number(archivo?.size) > PEDAZO;

/** A dónde se mandan los pedazos, a partir de la dirección del proyecto. */
export function direccionDeSubida(supabaseUrl) {
  const base = String(supabaseUrl || "").replace(/\/+$/, "");
  // Supabase recomienda entrar directo a su depósito para los archivos pesados:
  // https://PROYECTO.supabase.co → https://PROYECTO.storage.supabase.co
  const directa = base.replace(/^https:\/\/([a-z0-9]+)\.supabase\.co$/, "https://$1.storage.supabase.co");
  return `${directa}/storage/v1/upload/resumable`;
}

/** Cuánto va, de 0 a 100, sin pasarse ni dar 100 antes de terminar. */
export function porcentaje(enviado, total) {
  if (!(total > 0)) return 0;
  return Math.max(0, Math.min(99, Math.floor((Number(enviado) / Number(total)) * 100)));
}

/** «Subiendo… 43 %», o «Subiendo…» si todavía no se sabe. */
export const avanceDice = (p, nombre = "") => `Subiendo${nombre ? ` ${nombre}` : ""}…${p > 0 ? ` ${p} %` : ""}`;

/**
 * Lo que contestó el depósito, en palabras. El caso que importa es el del
 * tope: el de FOREMAN se puede subir en Ajustes, pero el depósito tiene el
 * suyo, y si es más bajo el archivo rebota sin decir por qué.
 */
export function errorDeSubidaDice(error, archivo) {
  const t = String(error?.message || error || "");
  const estado = Number(error?.originalResponse?.getStatus?.() || error?.status || error?.statusCode || 0);
  const nombre = archivo?.name ? `«${archivo.name}»` : "El archivo";
  if (estado === 413 || /maximum size|too large|exceeded the maximum|Payload too large/i.test(t)) {
    return `${nombre} es más pesado de lo que acepta el depósito de archivos. Hay que subir ese límite en Supabase (Storage → Settings), además del de FOREMAN.`;
  }
  if (estado === 409 || /already exists|duplicate/i.test(t)) return `${nombre} ya se había subido. Volvé a intentar.`;
  if (estado === 401 || estado === 403 || /jwt|unauthorized|not authorized/i.test(t)) return "Tu sesión venció. Volvé a entrar a FOREMAN y subilo de nuevo.";
  return `${nombre} no terminó de subir. Revisá la conexión y tocá de nuevo: sigue desde donde quedó.`;
}

/**
 * Hasta cuánto se lee un archivo entero en el navegador, para su huella y su
 * miniatura. Leer 500 MB de una vez puede cerrar la página en un iPad; la
 * huella y la miniatura son una ayuda, así que lo más pesado sube sin ellas.
 */
export const TOPE_PARA_LEER = 100 * MB;
export const seLeeEntero = archivo => (Number(archivo?.size) || 0) <= TOPE_PARA_LEER;

/**
 * De las subidas que quedaron a medias en este navegador para este mismo
 * archivo —tus-js-client las reconoce por el nombre, el tamaño y la fecha del
 * archivo—, cuál se retoma: la más nueva que iba al mismo depósito y a la
 * carpeta de documentos del mismo proyecto. La de otro proyecto no: el archivo
 * terminaría guardado en la carpeta de otro.
 *
 * El archivo retomado termina donde iba esa subida, no donde iba el intento
 * nuevo (que lleva otra hora en el nombre): subida.js devuelve esa ruta.
 *
 * @returns la subida de antes, o null
 */
export function previaQueSirve(previas, ruta, deposito) {
  const carpeta = (String(ruta || "").match(/^proyecto-\d+\/documentos\//) || [])[0];
  if (!carpeta) return null;
  const cuando = p => new Date(p?.creationTime || 0).getTime() || 0;
  return (Array.isArray(previas) ? previas : [])
    .filter(p => {
      const destino = String(p?.metadata?.objectName || "");
      return p?.metadata?.bucketName === deposito && destino.startsWith(carpeta) && !destino.includes("..")
        && !/^proyecto-\d+\/documentos\/(recibidos|traidos)\//.test(destino);
    })
    .sort((a, b) => cuando(b) - cuando(a))[0] || null;
}
