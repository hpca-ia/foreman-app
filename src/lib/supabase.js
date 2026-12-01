import { createClient } from "@supabase/supabase-js";
import { pedirALaBase } from "./avisoDeErrores.js";
import { PRODUCCION, baseDeVistaPrevia, cualBase } from "./ambiente.js";

export { PRODUCCION };

// DE QUÉ BASE LEE Y EN CUÁL ESCRIBE ESTA COPIA DE FOREMAN.
//
// Hasta el 30/11/2026 la dirección de producción estaba escrita acá y nada
// más: cualquier vista previa de Vercel, o FOREMAN abierto desde cualquier
// carpeta, trabajaba sobre los datos reales. Ese día una prueba en la vista
// previa metió 261 rubros de otro proyecto en RESIDENCIA BANDERAS GRANJA
// (migración 206). Ahora la dirección puede venir de afuera:
//
//   REACT_APP_SUPABASE_URL   la dirección del proyecto de Supabase
//   REACT_APP_SUPABASE_KEY   su clave pública (publishable)
//
// Sin variables es producción, como siempre: que falte una no puede dejar a
// FOREMAN sin base. LAS VISTAS PREVIAS SON LA EXCEPCIÓN (1/12/2026): elige
// ambiente.js según la rama, y si falta algo se quedan sin base.
const CLAVE_PRODUCCION = "sb_publishable_UXB8WueKrn1zBSXfsTqJ0w_C61L3b77";

const deAfuera = String(process.env.REACT_APP_SUPABASE_URL || "").trim().replace(/\/+$/, "");
const claveDeAfuera = String(process.env.REACT_APP_SUPABASE_KEY || "").trim();
// Las dos juntas o ninguna: la dirección de una base con la clave de otra no
// entra a ningún lado, y el error que da no dice por qué.
const usarDeAfuera = !!(deAfuera && claveDeAfuera);

const deVistaPrevia = process.env.REACT_APP_ENTORNO === "preview"
  ? baseDeVistaPrevia({
    rama: process.env.REACT_APP_RAMA, url: deAfuera, llave: claveDeAfuera,
    llaveCde: process.env.REACT_APP_SUPABASE_KEY_CDE,
  })
  : null;

export const SUPABASE_URL = deVistaPrevia ? deVistaPrevia.url : usarDeAfuera ? deAfuera : PRODUCCION;
// «sin-base» solo para que el programa arranque: a esa dirección no llega nada.
const SUPABASE_KEY = deVistaPrevia ? deVistaPrevia.llave || "sin-base" : usarDeAfuera ? claveDeAfuera : CLAVE_PRODUCCION;

/** ¿Esta copia de FOREMAN trabaja sobre otra base que la de producción? */
export const esBaseDePruebas = SUPABASE_URL !== PRODUCCION;
/** Cuál es: "produccion", "admin", "cde" u "otra". La franja lo dice. */
export const baseActual = cualBase(SUPABASE_URL);

// `pedirALaBase` es el fetch de siempre, y en producción avisa si la base falla.
export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, { global: { fetch: pedirALaBase } });
