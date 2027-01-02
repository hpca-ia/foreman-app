// LA ACEPTACIÓN DEL CLIENTE, GUARDADA CON LA ORDEN DE CAMBIO (migración 249).
//
// Hernán, 02/01/2027: «Una vez aprobada la cotización simple, se puede en la
// orden adjuntar la aceptación formal por correo o cualquier medio… como anexo».
//
// Cuando el cliente firma por su enlace, la firma queda sola. Pero muchas veces
// dice que sí por fuera: contesta un correo, manda un WhatsApp, firma el papel.
// Eso se anotaba con un nombre («ya la aprobaron por fuera») y el papel quedaba
// en el teléfono de alguien. Acá se guarda con la orden.
//
// Es de la oficina: no va en el PDF de la orden ni se le manda a nadie. Se
// puede adjuntar en cualquier momento, también con la orden ya aprobada, que es
// justo cuando hace falta. Cualquier archivo sirve: el correo guardado, una
// captura, el papel escaneado.

// Acá están las reglas, sin red, para probarlas solas. Lo que lee y escribe
// está en aceptacionDeLaOrdenEnLaBase.js.

export const SIN_249 = "Falta correr la migración 249 en Supabase para guardar la aceptación del cliente.";

/** Hasta cuánto pesa. */
export const TOPE_DE_LA_ACEPTACION = 20 * 1024 * 1024;
const enMegas = bytes => `${((Number(bytes) || 0) / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;

/** Por qué ese archivo no se puede guardar. "" si se puede. Sin red, para probarla sola. */
export function porQueNoSeGuarda(archivo) {
  if (!archivo) return "No llegó ningún archivo.";
  const nombre = String(archivo.name || "").trim() || "Ese archivo";
  if (!(Number(archivo.size) > 0)) return `«${nombre}» está vacío.`;
  if (Number(archivo.size) > TOPE_DE_LA_ACEPTACION) return `«${nombre}» pesa ${enMegas(archivo.size)}: el tope es ${enMegas(TOPE_DE_LA_ACEPTACION)}.`;
  return "";
}

/** Dónde se guarda: en la carpeta de la orden, aparte de sus soportes gráficos. */
export function rutaDeLaAceptacion(orden, archivo, ahora = Date.now()) {
  const limpio = String(archivo?.name || "aceptacion").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.\-]/g, "_").slice(-60);
  return `orden-${Number(orden.id)}/aceptacion/${ahora}-${limpio}`;
}

/** ¿Se puede ver en pantalla como imagen? Por el nombre con que se guardó. */
export const esImagen = a => /\.(jpe?g|png|webp|gif)$/i.test(String(a?.nombre || a?.storage_path || ""));
