// Acceso a Supabase desde el servidor (Vercel). Los archivos de /api que
// empiezan con "_" no son rutas: esto solo lo usan las otras funciones.
//
// La llave secreta vive en las variables de entorno de Vercel, nunca en la app
// ni en el repositorio: con ella se salta cualquier regla de la base.

import { mirarBase } from "./_errores.js";
import { PRODUCCION, baseDeVistaPrevia } from "./_ambiente.js";

// En una vista previa, la base sale de la rama: ADMIN y CDE tienen cada uno la
// suya (_ambiente.js). Si falta algo, se queda sin base.
const deVistaPrevia = process.env.VERCEL_ENV === "preview"
  ? baseDeVistaPrevia({
    rama: process.env.VERCEL_GIT_COMMIT_REF, url: process.env.SUPABASE_URL,
    llave: process.env.SUPABASE_SECRET_KEY, llaveCde: process.env.SUPABASE_SECRET_KEY_CDE,
  })
  : null;

// La de siempre; se puede apuntar a otra para probar sin tocar la de verdad.
export const SUPABASE_URL = deVistaPrevia ? deVistaPrevia.url : process.env.SUPABASE_URL || PRODUCCION;
/**
 * La llave secreta de ESA base. Nadie más la lee de las variables: con la
 * dirección de una base y la llave de otra, la llave terminaría en la base que
 * no es.
 */
export const llaveSecreta = () => (deVistaPrevia ? deVistaPrevia.llave : process.env.SUPABASE_SECRET_KEY || "");
const secreta = llaveSecreta;

export const configurado = () => !!secreta();

function cabeceras(extra = {}) {
  const k = secreta();
  // Las llaves nuevas (sb_secret_…) van solo como apikey; la service_role
  // vieja es un JWT y va también como Bearer.
  return { apikey: k, ...(k.startsWith("eyJ") ? { Authorization: `Bearer ${k}` } : {}), "Content-Type": "application/json", ...extra };
}

// Si la base responde con un error, en producción se avisa (_errores.js).
const pedir = async (url, op) => mirarBase(await fetch(url, { ...op, headers: cabeceras(op.headers) }), url, op.method);

export const rest = (ruta, op = {}) => pedir(`${SUPABASE_URL}/rest/v1/${ruta}`, op);
export const auth = (ruta, op = {}) => fetch(`${SUPABASE_URL}/auth/v1/${ruta}`, { ...op, headers: cabeceras(op.headers) });
/** El depósito de archivos, con la llave del servidor. */
export const deposito = (ruta, op = {}) => pedir(`${SUPABASE_URL}/storage/v1/${ruta}`, op);

/** El usuario de Supabase Auth dueño del token que manda la app, o null. */
export async function usuarioDeToken(req) {
  const token = String(req.headers?.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token || !configurado()) return null;
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: secreta(), Authorization: `Bearer ${token}` } });
  return r.ok ? r.json() : null;
}

/**
 * ¿La llamada viene de alguien que entró a FOREMAN? Mientras la llave no esté
 * configurada se deja pasar, para que la app no se caiga durante el cambio.
 */
export async function sesionValida(req) {
  if (!configurado()) return true;
  return !!(await usuarioDeToken(req));
}
