// QUÉ SALE DE FOREMAN CUANDO ALGO FALLA, Y QUÉ NO SALE NUNCA.
//
// Hernán, 1/12/2026: «monitoreo de errores en producción (por ejemplo, Sentry
// en su plan gratuito), que me avise por correo cuando algo falle. Que en
// pruebas no reporte».
//
// Sentry recibe el aviso y manda el correo, pero su programa NO se instala.
// Por defecto manda la IP, la dirección completa, lo que se escribe en la
// consola y, en el servidor, el pedido entero. Acá eso no puede pasar: los
// enlaces de los clientes llevan su LLAVE en la dirección (?cliente=, ?acta=,
// ?aprobar=…), y los pedidos llevan facturas, montos y PIN.
//
// Por eso el aviso se arma acá con una lista corta y fija: qué falló, en qué
// pantalla o función, en qué línea del código y en qué versión. Lo que no está
// en la lista no sale, aunque alguien lo agregue en otro lado.
//
// Este archivo está DOS VECES, igual: src/lib/nucleoDeErrores.js para la
// pantalla y api/_nucleoDeErrores.js para el servidor, porque lo que corre en
// Vercel no puede importar de src/. pruebas/avisoDeErrores.test.mjs compara
// los dos.

/** A dónde se manda, sacado de la dirección que da Sentry (el DSN), o null. */
export function destinoDe(dsn) {
  const m = /^https:\/\/([0-9a-f]{16,64})@((?:[a-z0-9-]+\.)+sentry\.io)\/(\d+)$/i.exec(String(dsn || "").trim());
  return m ? `https://${m[2]}/api/${m[3]}/envelope/?sentry_version=7&sentry_key=${m[1]}&sentry_client=foreman%2F1` : null;
}

/**
 * ¿Esta copia avisa? Solo producción, y solo con la dirección de Sentry
 * puesta. Una vista previa, la base de pruebas o una computadora, nunca:
 * alcanza con que uno de los tres diga que no.
 */
export function puedeAvisar({ dsn, entorno, pruebas }) {
  return entorno === "production" && !pruebas && !!destinoDe(dsn);
}

// ── Sin datos de nadie ────────────────────────────────────────────────────

/** En un error del propio navegador, lo que va entre comillas es código: 'monto'. */
const DEL_LENGUAJE = new Set(["TypeError", "ReferenceError", "RangeError"]);
const ES_CODIGO = /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*$/;

/**
 * El mensaje de un error sin correos, direcciones, llaves, montos, teléfonos
 * ni lo que vaya entre comillas. Puede quedar algún nombre suelto.
 */
export function sinDatos(texto, { tipo = "" } = {}) {
  const t = String(texto ?? "").slice(0, 2000);
  // React en producción solo da un número, y ese número es todo el error.
  const deReact = /Minified React error #(\d+)/.exec(t);
  if (deReact) return `Minified React error #${deReact[1]}`;
  return t
    .replace(/\bdata:[^\s"')]+/gi, "[archivo]")
    .replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s"'<>)]+/gi, "[dirección]")
    .replace(/[^\s"'<>(),;:]+@[^\s"'<>(),;:]+/g, "[correo]")
    .replace(/(^|[\s(:=[,{])(?:"([^"\n]*)"|'([^'\n]*)'|`([^`\n]*)`|«([^»\n]*)»|“([^”\n]*)”)/g, (todo, antes, ...d) => {
      const dentro = d.slice(0, 5).find(x => x !== undefined) || "";
      return DEL_LENGUAJE.has(tipo) && dentro.length <= 60 && ES_CODIGO.test(dentro) ? todo : `${antes}«…»`;
    })
    .replace(/[?&][\w-]+=[^\s&]+/g, "")
    .replace(/(?=[\w-]*\d)[\w-]{16,}/g, "[llave]")
    .replace(/\+?\(?\d[\d.,\s()-]*\d{2,}|\d[\d.,-]*\d[\d.,-]*\d/g, "#")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}

/** Dónde se rompió: archivo, función y línea. El archivo, sin lo que va después del «?». */
export function cuadros(pila) {
  const r = [];
  for (const linea of String(pila || "").slice(0, 20000).split("\n").slice(0, 60)) {
    // Una línea larguísima no es un lugar del código, y buscar en ella cuelga la pantalla.
    if (linea.length > 600) continue;
    const m = /^\s*at (?:(?:async )?(.+?) \()?(?:async )?((?:[a-z][a-z0-9+.-]*:\/\/|\/)[^\s()]*?):(\d+):(\d+)\)?\s*$/.exec(linea)  // Chrome y el servidor
      || /^\s*(.*?)@([a-z][a-z0-9+.-]*:\/\/[^\s]*?):(\d+):(\d+)\s*$/.exec(linea);                                                // Safari y Firefox
    if (!m) continue;
    const archivo = m[2].replace(/[?#].*$/, "");
    r.push({
      filename: archivo,
      function: /^[\w$.<>[\] ]{1,80}$/.test(m[1] || "") ? m[1] : "?",
      lineno: Number(m[3]), colno: Number(m[4]),
      in_app: !archivo.includes("node_modules"),
    });
  }
  return r.slice(0, 30).reverse();   // Sentry lo quiere de afuera hacia adentro
}

/** Cualquier cosa que se haya lanzado, como { tipo, mensaje, pila }. */
export function deError(e) {
  if (e && typeof e === "object") {
    return { tipo: String(e.name || "Error"), mensaje: String(e.message || e.error_description || ""), pila: e.stack || "" };
  }
  return { tipo: "Error", mensaje: String(e ?? ""), pila: "" };
}

// Lo que pasa todo el tiempo y no es una falla de FOREMAN: la señal en la obra,
// cerrar la pantalla mientras carga, o un aviso inofensivo del navegador.
const RUIDO = /Failed to fetch|Load failed|NetworkError|network (?:error|connection)|Internet connection|offline|aborted|AbortError|ResizeObserver loop|^Script error\.?$/i;
export function esRuido({ tipo, mensaje } = {}) {
  return tipo === "AbortError" || RUIDO.test(String(mensaje || ""));
}

// ── La base ───────────────────────────────────────────────────────────────

const QUE_FUE = {
  42703: "falta una columna", PGRST204: "falta una columna",
  "42P01": "falta una tabla", PGRST205: "falta una tabla",
  42883: "falta una función", PGRST202: "falta una función",
  42501: "no dio permiso", 23502: "falta un dato obligatorio",
  23503: "apunta a algo que no existe", 23514: "no acepta ese valor",
  "22P02": "el dato tiene otra forma", 57014: "tardó demasiado",
};
// P0001: una regla de FOREMAN que frena a propósito («el libro está cerrado»).
// 23505: un repetido, que FOREMAN ya maneja. PGRST116: no hay nada que mostrar.
// PGRST30x: la sesión venció. Duplicate: el archivo ya estaba.
const ESPERADAS = new Set(["P0001", "23505", "PGRST116", "PGRST301", "PGRST302", "PGRST303", "Duplicate"]);
const VERBO = { GET: "leer", HEAD: "leer", POST: "guardar", PATCH: "corregir", PUT: "guardar", DELETE: "borrar" };

/** El código del error en la respuesta de la base. El mensaje no se usa: puede traer datos. */
export function codigoDe(cuerpo) {
  if (String(cuerpo?.statusCode || "") === "409" || cuerpo?.error === "Duplicate") return "Duplicate";
  const c = String(cuerpo?.code || "");
  return /^\w{3,30}$/.test(c) ? c : "";
}

/** Qué se avisa cuando la base responde con un error, o null si no es una falla. */
export function fallaDeLaBase({ url, metodo = "GET", estado, codigo = "" }) {
  if (!(estado >= 400) || [401, 406, 409, 416].includes(estado) || ESPERADAS.has(codigo)) return null;
  let ruta = "";
  try { ruta = new URL(String(url)).pathname; } catch { return null; }
  const m = String(metodo).toUpperCase();
  const motivo = QUE_FUE[codigo] || `respondió ${estado}`;
  const enTabla = /^\/rest\/v1\/(rpc\/)?([a-z][a-z0-9_]{0,60})$/.exec(ruta);
  if (enTabla) {
    const que = enTabla[1] ? `correr la función ${enTabla[2]}` : `${VERBO[m] || "usar"} en ${enTabla[2]}`;
    return { titulo: `La base no pudo ${que}: ${motivo}`, datos: { metodo: m, estado, codigo, tabla: enTabla[2] } };
  }
  if (ruta.startsWith("/storage/v1/object/")) {
    const sube = ["POST", "PUT"].includes(m) && !/^\/storage\/v1\/object\/(?:sign|list|copy|move|info|upload\/sign)\b/.test(ruta);
    if (sube) return { titulo: `No se pudo subir un archivo: respondió ${estado}`, datos: { metodo: m, estado, codigo } };
    if (estado >= 500) return { titulo: `Falló el depósito de archivos: respondió ${estado}`, datos: { metodo: m, estado, codigo } };
  }
  return null;
}

// ── El aviso ──────────────────────────────────────────────────────────────

/**
 * Cuántos avisos salen: el mismo, una vez cada `cada` milisegundos, y no más
 * de `tope` en ese tiempo. Un error que se repite mil veces no gasta el plan.
 */
export function crearCupo({ cada, tope }) {
  let mandados = new Map();
  return (clave, ahora = Date.now()) => {
    mandados = new Map([...mandados].filter(([, t]) => ahora - t < cada));
    if (mandados.has(clave) || mandados.size >= tope) return false;
    mandados.set(clave, ahora);
    return true;
  };
}

const id32 = () => (globalThis.crypto?.randomUUID?.().replace(/-/g, "")
  || Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join(""));
const corto = v => String(v ?? "").replace(/[^\wáéíóúñü./ ()·-]/gi, "").slice(0, 80);
const DATOS = ["metodo", "estado", "codigo", "tabla"];

/**
 * El aviso entero. `titulo` lo escribe FOREMAN con partes fijas; `mensaje`
 * viene de afuera y pasa por sinDatos. No hay dónde poner nada más.
 */
export function armarAviso({ tipo = "Falla", titulo = "", mensaje = "", pila = "", parte, donde, datos = {}, version, ahora = Date.now() }) {
  const tipoCorto = /^\w{1,60}$/.test(tipo) ? tipo : "Error";
  const valor = [titulo, sinDatos(mensaje, { tipo: tipoCorto })].filter(Boolean).join(": ") || "Sin mensaje";
  const frames = cuadros(pila);
  const tags = { parte: corto(parte), donde: corto(donde) };
  for (const k of DATOS) if (datos[k] !== undefined && datos[k] !== "") tags[k] = corto(datos[k]);
  return {
    event_id: id32(),
    timestamp: ahora / 1000,
    platform: parte === "servidor" ? "node" : "javascript",
    level: "error",
    environment: "production",
    ...(version ? { release: corto(version) } : {}),
    // Que Sentry no anote la IP de quien lo mandó.
    sdk: { name: "foreman", version: "1", settings: { infer_ip: "never" } },
    tags,
    // Sin líneas de código, se agrupa por lo que dice; con ellas, por dónde fue.
    ...(frames.length ? {} : { fingerprint: [tags.parte, tags.donde, tipoCorto, valor] }),
    exception: { values: [{
      type: tipoCorto, value: valor,
      mechanism: { type: "generic", handled: false },
      ...(frames.length ? { stacktrace: { frames } } : {}),
    }] },
  };
}

/** Lo que distingue un aviso de otro, para no mandar dos veces el mismo. */
export function claveDe(aviso) {
  const e = aviso.exception.values[0];
  const ultimo = e.stacktrace?.frames.at(-1);
  return [aviso.tags.parte, aviso.tags.donde, e.type, e.value, ultimo ? `${ultimo.filename}:${ultimo.lineno}:${ultimo.colno}` : ""].join("|");
}

/** El aviso como lo recibe Sentry: tres líneas. */
export function sobre(aviso) {
  return [
    JSON.stringify({ event_id: aviso.event_id, sent_at: new Date(aviso.timestamp * 1000).toISOString(), sdk: { name: "foreman", version: "1" } }),
    JSON.stringify({ type: "event" }),
    JSON.stringify(aviso),
  ].join("\n") + "\n";
}
