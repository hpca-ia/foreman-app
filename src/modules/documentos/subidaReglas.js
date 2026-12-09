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
