// EN UNA VISTA PREVIA, O SOBRE LA BASE DE PRUEBAS, NO SALE NADA HACIA AFUERA.
//
// 30/11/2026. Las vistas previas de Vercel tenían la misma clave de correo que
// producción, y la base de pruebas es una copia de los datos reales: con los
// correos y los teléfonos de clientes, proveedores y residentes. Una prueba
// —aprobar una compra, pedir una aprobación al cliente— les escribía de verdad.
//
// En vez de confiar en que las variables de Vercel queden bien puestas, el
// servidor se fija dónde está: Vercel dice si es una vista previa
// (VERCEL_ENV), y la dirección de la base dice si es la de pruebas.

export const PRODUCCION = "https://qxoincfvscvbqvoxamdi.supabase.co";
// La base de pruebas, foreman-pruebas: una copia de los datos reales.
export const PRUEBAS = "kmjvowggbuvukzskyopz";

export const MOTIVO = "Es una vista previa o la base de pruebas: no se manda nada de verdad.";

/** ¿Hay que frenar todo lo que sale hacia afuera (correo, WhatsApp)? */
export function noSaleNada(env = process.env) {
  if (env.VERCEL_ENV === "preview") return true;
  return String(env.SUPABASE_URL || "").includes(PRUEBAS);
}
