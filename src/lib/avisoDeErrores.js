// CUANDO ALGO FALLA EN UNA PANTALLA, SALE UN AVISO.
//
// Hernán, 1/12/2026 (ver nucleoDeErrores.js, que dice qué sale y qué no). Avisa:
//   · un error que nadie atajó, o una parte que se rompió al dibujarse;
//   · la base que no deja leer o guardar, y un archivo que no se pudo subir;
//   · una función del servidor que se cortó antes de contestar.
// Los errores que el servidor sí contesta los avisa el servidor (api/_errores.js).
//
// Apagado, que es como está en pruebas y en las computadoras, no hace nada:
// ni escucha ni manda.

import { armarAviso, claveDe, codigoDe, crearCupo, cuadros, deError, destinoDe, esRuido, fallaDeLaBase, puedeAvisar, sobre } from "./nucleoDeErrores.js";

let estado = null;   // { destino, version, mandar, origen, puerta }
let pantalla = "";

// De qué enlace se abrió. Solo el nombre de la puerta: la llave no se lee.
const PUERTAS = { visto: "visto del acta", aprobar: "aprobar compra", odc: "orden de cambio", libro: "libro de obra", acta: "acta", cliente: "portal del cliente" };
export function puertaDe(busqueda) {
  const q = new URLSearchParams(busqueda || "");
  const k = Object.keys(PUERTAS).find(x => q.get(x));
  return k ? PUERTAS[k] : "FOREMAN";
}

/** Se llama una vez, antes de todo. Devuelve si quedó encendido. */
export function encenderAvisos({ dsn, entorno, pruebas, version = "", ventana = window }) {
  if (estado || !puedeAvisar({ dsn, entorno, pruebas })) return false;
  const original = ventana.fetch.bind(ventana);
  estado = {
    destino: destinoDe(dsn), version, mandar: original, cupo: crearCupo({ cada: 60 * 60 * 1000, tope: 10 }),
    origen: ventana.location.origin, puerta: puertaDe(ventana.location.search), navegador: ventana.navigator,
  };
  ventana.addEventListener("error", e => avisarError(e.error || { name: "Error", message: e.message }));
  ventana.addEventListener("unhandledrejection", e => avisarError(e.reason));
  ventana.fetch = async (input, init) => {
    const r = await original(input, init);
    mirarServidor(input, r);
    return r;
  };
  return true;
}

/** Solo para las pruebas automáticas. */
export function apagarAvisos() { estado = null; pantalla = ""; }

/** En qué módulo está la persona: «compras», «presupuestos»… */
export function anotarPantalla(vista) {
  pantalla = /^[A-Za-z]{2,30}$/.test(vista || "") ? vista : "";
}

function mandar(datos) {
  if (!estado || estado.navegador?.onLine === false) return;
  // Avisar no puede romper nada: si esto falla, FOREMAN sigue igual.
  try {
    const donde = [estado.puerta, estado.puerta === "FOREMAN" && pantalla].filter(Boolean).join(" · ");
    const aviso = armarAviso({ ...datos, donde, version: estado.version });
    if (!estado.cupo(claveDe(aviso))) return;
    estado.mandar(estado.destino, {
      method: "POST", body: sobre(aviso), keepalive: true,
      credentials: "omit", referrerPolicy: "no-referrer",
    }).catch(() => {});
  } catch { /* nada: es solo el aviso */ }
}

/** Un error que se lanzó. Lo usan los oyentes de arriba y SiSeRompe. */
export function avisarError(error) {
  if (!estado) return;
  const e = deError(error);
  if (esRuido(e)) return;
  // Una extensión del navegador también rompe cosas, pero no es FOREMAN.
  const lugares = cuadros(e.pila);
  if (lugares.length && !lugares.some(c => c.filename.startsWith(estado.origen))) return;
  mandar({ ...e, parte: "pantalla" });
}

/**
 * El pedido a la base, que además mira si respondió con un error. Lo usa
 * src/lib/supabase.js. La respuesta sigue su camino tal cual.
 */
export async function pedirALaBase(input, init) {
  const r = await fetch(input, init);
  if (estado && r.status >= 400) mirarBase(r.clone(), input, init).catch(() => {});
  return r;
}

async function mirarBase(r, input, init) {
  const cuerpo = await r.json().catch(() => null);
  const url = typeof input === "string" ? input : input?.url || String(input);
  const falla = fallaDeLaBase({ url, metodo: init?.method || input?.method || "GET", estado: r.status, codigo: codigoDe(cuerpo) });
  if (falla) mandar({ tipo: "Base", ...falla, parte: "base" });
}

// Cuando Vercel corta una función —se pasó de tiempo, o el archivo pesa
// demasiado— la función no llega a avisar. Vercel lo dice en la respuesta.
function mirarServidor(input, r) {
  if (!estado) return;
  try {
    const corte = r.headers?.get?.("x-vercel-error") || "";
    if (!/^[A-Z_]{3,60}$/.test(corte)) return;
    const u = new URL(typeof input === "string" ? input : input?.url || String(input), estado.origen);
    if (u.origin !== estado.origen || !/^\/api\/[a-z-]{2,30}$/.test(u.pathname)) return;
    // La revisión de los papeles junta lo que falla en su lista, sin correo.
    if (u.searchParams.get("aviso") === "no") return;
    const de = u.searchParams.get("de") || "";
    mandar({
      tipo: "Servidor", titulo: `El servidor no terminó ${u.pathname}${/^[a-z]{2,20}$/.test(de) ? ` (${de})` : ""}: ${corte}`,
      parte: "servidor cortado", datos: { estado: r.status, codigo: corte },
    });
  } catch { /* nada: es solo el aviso */ }
}
