// CUANDO ALGO FALLA EN EL SERVIDOR, SALE UN AVISO.
//
// Hernán, 1/12/2026 (qué sale y qué no: _nucleoDeErrores.js). Cada función de
// /api va envuelta en conAviso: si se cae, o contesta con un error suyo (500 o
// más), avisa. También avisan el correo o el WhatsApp que no salió, NOVA si
// Anthropic responde mal, y la base.
//
// Los errores que son de quien pide —la sesión venció, falta un dato— no se
// avisan: contestan menos de 500.

import { noSaleNada } from "./_vistaPrevia.js";
import { armarAviso, claveDe, codigoDe, crearCupo, deError, destinoDe, fallaDeLaBase, puedeAvisar, sobre } from "./_nucleoDeErrores.js";

// Lo más que se espera a Sentry antes de contestar, y solo si hubo una falla.
const ESPERA = 1500;

const cupo = crearCupo({ cada: 10 * 60 * 1000, tope: 20 });
const pendientes = new Set();

/** La misma dirección que usa la pantalla; en Vercel está solo en Production. */
export function encendido(env = process.env) {
  return puedeAvisar({ dsn: env.REACT_APP_SENTRY_DSN, entorno: env.VERCEL_ENV, pruebas: noSaleNada(env) });
}

/** @param {{ error?: any, tipo?: string, titulo?: string, mensaje?: string, donde: string, datos?: object }} que */
export function avisarFalla({ error, donde, ...que }) {
  if (!encendido()) return;
  // Avisar no puede romper nada: si esto falla, la función sigue igual.
  try {
    const aviso = armarAviso({
      ...(error ? deError(error) : {}), ...que,
      parte: "servidor", donde, version: String(process.env.VERCEL_GIT_COMMIT_SHA || "").slice(0, 7),
    });
    if (!cupo(claveDe(aviso))) return;
    const envio = fetch(destinoDe(process.env.REACT_APP_SENTRY_DSN), {
      method: "POST", body: sobre(aviso),
      headers: { "Content-Type": "application/x-sentry-envelope" },
      signal: AbortSignal.timeout(ESPERA),
    }).catch(() => {}).finally(() => pendientes.delete(envio));
    pendientes.add(envio);
  } catch { /* nada: es solo el aviso */ }
}

// Vercel congela la función apenas contesta: el aviso tiene que salir antes.
async function esperarAvisos() {
  while (pendientes.size) await Promise.allSettled([...pendientes]);
}

/** Envuelve una función de /api. Apagado, es la función tal cual. */
export function conAviso(nombre, manejar) {
  return async function (req, res) {
    if (!encendido()) return manejar(req, res);
    // aviso.js y cron.js son varias en una: se dice cuál, si es un nombre simple.
    const cual = String(req.query?.de || req.query?.hace || "");
    const donde = `/api/${nombre}${/^[a-z]{2,20}$/.test(cual) ? ` (${cual})` : ""}`;
    const { json, end } = res;
    let mensaje = "", avisada = false;

    if (typeof json === "function") {
      res.json = function (cuerpo) {
        mensaje = typeof cuerpo?.error === "string" ? cuerpo.error : "";
        return json.call(this, cuerpo);
      };
    }
    res.end = function (...algo) {
      // `res.causa` es el error que la función atajó, con su línea.
      // `res.noAvisar`, lo que ya se avisó o no es de FOREMAN (el SRI caído).
      if (res.statusCode >= 500 && !avisada && !res.noAvisar) {
        avisada = true;
        avisarFalla(res.causa
          ? { error: res.causa, donde, datos: { estado: res.statusCode } }
          : { tipo: "Servidor", titulo: `${donde} respondió ${res.statusCode}`, mensaje, donde, datos: { estado: res.statusCode } });
      }
      if (!pendientes.size) return end.apply(this, algo);
      esperarAvisos().then(() => end.apply(this, algo));
      return this;
    };

    try {
      return await manejar(req, res);
    } catch (error) {
      if (!avisada) avisarFalla({ error, donde });
      avisada = true;
      await esperarAvisos();
      throw error;   // que Vercel la siga tratando como antes
    }
  };
}

/** Mira lo que respondió la base; lo usa _supabase.js. No toca la respuesta. */
export async function mirarBase(r, url, metodo) {
  if (!(r?.status >= 400) || !encendido()) return r;
  const codigo = codigoDe(await r.clone().json().catch(() => null));
  const falla = fallaDeLaBase({ url, metodo, estado: r.status, codigo });
  if (falla) avisarFalla({ tipo: "Base", ...falla, donde: "base" });
  return r;
}
