// El aviso de errores (Hernán, 1/12/2026: «que me avise por correo cuando algo
// falle. Que en pruebas no reporte»). Lo que más importa acá es lo que NO sale:
// las llaves de los enlaces, correos, montos, teléfonos y lo que se escribió.
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { JSDOM } from "jsdom";
import { armarAviso, codigoDe, crearCupo, cuadros, destinoDe, esRuido, fallaDeLaBase, puedeAvisar, sinDatos, sobre } from "../src/lib/nucleoDeErrores.js";
import { anotarPantalla, apagarAvisos, avisarError, encenderAvisos, pedirALaBase, puertaDe } from "../src/lib/avisoDeErrores.js";
import { avisarFalla, conAviso, encendido, mirarBase } from "../api/_errores.js";

const codigo = r => readFileSync(new URL(r, import.meta.url), "utf8");
const DSN = "https://0123456789abcdef0123456789abcdef@o1.ingest.us.sentry.io/456";
const DESTINO = "https://o1.ingest.us.sentry.io/api/456/envelope/?sentry_version=7&sentry_key=0123456789abcdef0123456789abcdef&sentry_client=foreman%2F1";
const LLAVE = "Zk3vQ9-pLm2_xT7rYw8sBn4d";
const SUPA = "https://qxoincfvscvbqvoxamdi.supabase.co";
// Lo que salió, menos el número al azar y la hora, que pueden traer cualquier
// cifra: el 1/12/2026 la hora tuvo un «1234» adentro, como el PIN inventado.
const sinHora = t => t.replace(/"event_id":"[0-9a-f]{32}"|"timestamp":[\d.]+|"sent_at":"[^"]*"/g, "");

test("la pantalla y el servidor usan la misma lista de lo que puede salir", () => {
  assert.equal(codigo("../api/_nucleoDeErrores.js"), codigo("../src/lib/nucleoDeErrores.js"));
});

test("solo producción avisa: ni vista previa, ni base de pruebas, ni una computadora, ni sin dirección", () => {
  const si = { dsn: DSN, entorno: "production", pruebas: false };
  assert.equal(puedeAvisar(si), true);
  for (const no of [{ entorno: "preview" }, { entorno: "development" }, { entorno: "local" }, { entorno: undefined }, { pruebas: true }, { dsn: "" }, { dsn: undefined }]) {
    assert.equal(puedeAvisar({ ...si, ...no }), false, JSON.stringify(no));
  }
  const env = { REACT_APP_SENTRY_DSN: DSN, VERCEL_ENV: "production" };
  assert.equal(encendido(env), true);
  assert.equal(encendido({ ...env, VERCEL_ENV: "preview" }), false);
  assert.equal(encendido({ ...env, SUPABASE_URL: "https://kmjvowggbuvukzskyopz.supabase.co" }), false);
  assert.equal(encendido({ ...env, REACT_APP_SENTRY_DSN: "" }), false);
  assert.equal(encendido({ REACT_APP_SENTRY_DSN: DSN }), false);
});

test("los candados están puestos: el build dice el entorno, va primero, y mira la base", () => {
  assert.match(JSON.parse(codigo("../package.json")).scripts.build, /^REACT_APP_ENTORNO="\$\{VERCEL_ENV:-local\}" /);
  const e = codigo("../src/lib/encenderAvisoDeErrores.js");
  assert.match(e, /entorno: process\.env\.REACT_APP_ENTORNO/);
  assert.match(e, /pruebas: esBaseDePruebas/);
  assert.equal(codigo("../src/index.js").trimStart().split("\n")[0].startsWith("import './lib/encenderAvisoDeErrores'"), true);
});

test("solo se le manda a Sentry, y con su dirección bien escrita", () => {
  assert.equal(destinoDe(DSN), DESTINO);
  for (const malo of ["", "hola", "http://0123456789abcdef0123456789abcdef@o1.ingest.us.sentry.io/456", "https://0123456789abcdef0123456789abcdef@otro.com/456",
    "https://0123456789abcdef0123456789abcdef@sentry.io.otro.com/456", DSN + "/x"]) assert.equal(destinoDe(malo), null, malo);
});

test("el mensaje sale sin correos, direcciones, llaves, montos, teléfonos, cédulas ni lo que va entre comillas", () => {
  const casos = [
    ["No se pudo escribir a ana@acme.com.ec", "ana", "acme"],
    [`Falló https://foreman-app-ebon.vercel.app/?cliente=${LLAVE}`, LLAVE, "vercel", "cliente="],
    [`token ${LLAVE} inválido`, LLAVE],
    [`falló /portal?t=${LLAVE}`, LLAVE],
    ["la factura por $ 45,952.85 no cuadra", "45", "952", "85"],
    ["total 1.234.567,89 y 850", "234", "567", "850"],
    ["llamar al 099 123 4567 o al +593 99 123 4567", "123", "4567", "593"],
    ["cédula 0912345678, RUC 0912345678001", "0912345678", "001"],
    ['Unexpected token \'A\', "ACME S.A. debe" is not valid JSON', "ACME"],
    ["no existe «Casa Machala»", "Machala"],
    ['el proveedor "Juan" no está', "Juan"],
    ["data:image/png;base64,iVBORw0KGgoAAAANS", "iVBOR"],
  ];
  for (const [entra, ...prohibido] of casos) {
    const sale = sinDatos(entra, { tipo: "Error" });
    for (const p of prohibido) assert.ok(!sale.includes(p), `«${entra}» → «${sale}» (quedó ${p})`);
  }
});

test("y sigue diciendo qué se rompió", () => {
  assert.equal(sinDatos("Cannot read properties of undefined (reading 'monto')", { tipo: "TypeError" }), "Cannot read properties of undefined (reading 'monto')");
  assert.equal(sinDatos("undefined is not an object (evaluating 'a.b.c')", { tipo: "TypeError" }), "undefined is not an object (evaluating 'a.b.c')");
  assert.equal(sinDatos("Can't find variable: setNewP", { tipo: "ReferenceError" }), "Can't find variable: setNewP");
  assert.equal(sinDatos("Minified React error #310; visit https://react.dev/errors/310 for the full message"), "Minified React error #310");
});

test("la línea del código sale sin lo que va después del «?», en Chrome, en Safari y en el servidor", () => {
  const chrome = cuadros(`TypeError: x\n    at Bn (https://foreman.app/static/js/main.abc.js:2:345)\n    at https://foreman.app/?cliente=${LLAVE}:10:5\n    at async Promise.all (index 0)`);
  assert.deepEqual(chrome.map(c => [c.filename, c.function, c.lineno, c.colno]), [["https://foreman.app/", "?", 10, 5], ["https://foreman.app/static/js/main.abc.js", "Bn", 2, 345]]);
  const safari = cuadros(`Bn@https://foreman.app/static/js/main.abc.js:2:345\n@https://foreman.app/?acta=${LLAVE}#x:1:2\n[native code]`);
  assert.deepEqual(safari.map(c => c.filename), ["https://foreman.app/", "https://foreman.app/static/js/main.abc.js"]);
  const servidor = cuadros("Error: x\n    at armar (/var/task/api/portal.js:120:9)\n    at async file:///var/task/node_modules/a/b.js:1:2");
  assert.deepEqual(servidor.map(c => [c.filename, c.in_app]), [["file:///var/task/node_modules/a/b.js", false], ["/var/task/api/portal.js", true]]);
  assert.ok(!JSON.stringify([chrome, safari]).includes(LLAVE));
});

test("el aviso es una lista fija: lo que no está en la lista no sale", () => {
  const a = armarAviso({
    tipo: "Base", titulo: "La base no pudo guardar en tasks: falta una columna", mensaje: "de ana@acme.com", pila: "", parte: "base", donde: "FOREMAN · compras", version: "5910d2c", ahora: 1e12,
    datos: { metodo: "POST", estado: 400, codigo: "42703", tabla: "tasks", monto: 45952.85, cliente: "ACME", cuerpo: { pin: "1234" } },
    usuario: "Ana", url: `https://x/?t=${LLAVE}`, cuerpo: "PIN 1234", request: { cookies: "x" },
  });
  assert.deepEqual(Object.keys(a).sort(), ["environment", "event_id", "exception", "fingerprint", "level", "platform", "release", "sdk", "tags", "timestamp"]);
  assert.deepEqual(a.tags, { parte: "base", donde: "FOREMAN · compras", metodo: "POST", estado: "400", codigo: "42703", tabla: "tasks" });
  assert.equal(a.exception.values[0].value, "La base no pudo guardar en tasks: falta una columna: de [correo]");
  const todo = sinHora(JSON.stringify(a));
  for (const p of [LLAVE, "ana@", "ACME", "45952", "1234", "cookies", "Ana"]) assert.ok(!todo.includes(p), p);
  // Que Sentry no anote la IP.
  assert.deepEqual(a.sdk.settings, { infer_ip: "never" });
});

test("el sobre tiene la forma que manda el programa oficial de Sentry", () => {
  const a = armarAviso({ tipo: "TypeError", mensaje: "x", pila: "TypeError: x\n    at f (https://a.b/c.js:1:2)", parte: "pantalla", donde: "FOREMAN", version: "abc1234" });
  const lineas = sobre(a).split("\n");
  assert.equal(lineas.length, 4);
  assert.equal(lineas[3], "");
  const [cabecera, item, evento] = lineas.slice(0, 3).map(l => JSON.parse(l));
  assert.match(cabecera.event_id, /^[0-9a-f]{32}$/);
  assert.equal(cabecera.event_id, evento.event_id);
  assert.ok(!Number.isNaN(Date.parse(cabecera.sent_at)));
  assert.deepEqual(item, { type: "event" });
  assert.equal(evento.level, "error");   // es lo que Sentry toma como prioridad alta, y manda el correo
  assert.equal(typeof evento.timestamp, "number");
  assert.deepEqual(evento.exception.values[0].stacktrace.frames, [{ filename: "https://a.b/c.js", function: "f", lineno: 1, colno: 2, in_app: true }]);
});

test("de la base se avisan las fallas, no lo normal", () => {
  const f = (ruta, estado, codigoError = "", metodo = "GET") => fallaDeLaBase({ url: SUPA + ruta, metodo, estado, codigo: codigoError })?.titulo || null;
  assert.equal(f(`/rest/v1/tasks?select=foo&token=eq.${LLAVE}`, 400, "42703"), "La base no pudo leer en tasks: falta una columna");
  assert.equal(f("/rest/v1/compras_solicitudes", 403, "42501", "PATCH"), "La base no pudo corregir en compras_solicitudes: no dio permiso");
  assert.equal(f("/rest/v1/rpc/usuario_foreman", 500, "", "POST"), "La base no pudo correr la función usuario_foreman: respondió 500");
  assert.equal(f("/storage/v1/object/task-files/obra/Casa%20Machala.pdf", 413, "", "POST"), "No se pudo subir un archivo: respondió 413");
  // Lo normal.
  assert.equal(f("/rest/v1/tasks", 200), null);
  assert.equal(f("/rest/v1/tasks", 401, "PGRST301"), null, "la sesión venció");
  assert.equal(f("/rest/v1/tasks", 406, "PGRST116"), null, "no hay filas");
  assert.equal(f("/rest/v1/libro_obra_entradas", 400, "P0001", "POST"), null, "una regla que frena a propósito");
  assert.equal(f("/rest/v1/tasks", 409, "23505", "POST"), null, "un repetido");
  assert.equal(f("/auth/v1/token?grant_type=refresh_token", 400, "", "POST"), null);
  assert.equal(f("/storage/v1/object/task-files/x.pdf", 400, "Duplicate", "POST"), null, "el archivo ya estaba");
  assert.equal(f("/storage/v1/object/sign/task-files/x.pdf", 404, "", "POST"), null);
  assert.equal(codigoDe({ code: "42703", message: "ana@acme.com", details: "Failing row contains (ACME)" }), "42703");
  assert.equal(codigoDe({ code: "ana@acme.com" }), "");
  assert.equal(codigoDe({ statusCode: "409", error: "Duplicate" }), "Duplicate");
});

test("la falta de señal en la obra no avisa", () => {
  for (const mensaje of ["Failed to fetch", "Load failed", "The network connection was lost.", "The Internet connection appears to be offline.", "NetworkError when attempting to fetch resource.", "ResizeObserver loop completed with undelivered notifications."]) {
    assert.equal(esRuido({ tipo: "TypeError", mensaje }), true, mensaje);
  }
  assert.equal(esRuido({ tipo: "AbortError", mensaje: "" }), true);
  assert.equal(esRuido({ tipo: "TypeError", mensaje: "x is not a function" }), false);
});

test("el mismo aviso no se repite, y hay un tope", () => {
  const cupo = crearCupo({ cada: 1000, tope: 2 });
  assert.equal(cupo("a", 0), true);
  assert.equal(cupo("a", 500), false);
  assert.equal(cupo("b", 500), true);
  assert.equal(cupo("c", 600), false, "tope");
  assert.equal(cupo("a", 1000), true, "pasó el tiempo");
});

// ── La pantalla ───────────────────────────────────────────────────────────

const pantallaFalsa = ({ direccion = "https://foreman.app/", respuesta = () => new Response("{}") } = {}) => {
  const { window } = new JSDOM("<!doctype html><body></body>", { url: direccion });
  const salio = [], pedidos = [];
  window.fetch = async (u, op) => {
    if (String(u).includes("sentry.io")) { salio.push({ u: String(u), op, aviso: JSON.parse(op.body.split("\n")[2]) }); return new Response("{}"); }
    pedidos.push(String(u));
    return respuesta(u, op);
  };
  return { window, salio, pedidos };
};
const PROD = { dsn: DSN, entorno: "production", pruebas: false, version: "5910d2c" };
const errorEn = (mensaje, archivo = "https://foreman.app/static/js/main.js") => Object.assign(new TypeError(mensaje), { stack: `TypeError: ${mensaje}\n    at f (${archivo}:1:2)` });

const fetchDeNode = globalThis.fetch;
beforeEach(() => apagarAvisos());
afterEach(() => { apagarAvisos(); globalThis.fetch = fetchDeNode; });

test("apagada, la pantalla no escucha, no toca el fetch y no manda nada", () => {
  for (const no of [{ entorno: "preview" }, { pruebas: true }, { dsn: "" }]) {
    const { window, salio } = pantallaFalsa();
    const antes = window.fetch;
    assert.equal(encenderAvisos({ ...PROD, ...no, ventana: window }), false);
    assert.equal(window.fetch, antes);
    avisarError(errorEn("x"));
    window.dispatchEvent(new window.ErrorEvent("error", { error: errorEn("x") }));
    assert.equal(salio.length, 0);
  }
});

test("encendida, avisa una vez, dice el módulo y la versión, y la llave del enlace no sale", () => {
  const { window, salio } = pantallaFalsa({ direccion: `https://foreman.app/?cliente=${LLAVE}` });
  assert.equal(encenderAvisos({ ...PROD, ventana: window }), true);
  const e = errorEn(`falló https://foreman.app/?cliente=${LLAVE}`, `https://foreman.app/?cliente=${LLAVE}`);
  window.dispatchEvent(new window.ErrorEvent("error", { error: e }));
  window.dispatchEvent(new window.ErrorEvent("error", { error: e }));
  assert.equal(salio.length, 1);
  assert.equal(salio[0].u, DESTINO);
  assert.equal(salio[0].aviso.tags.donde, "portal del cliente");
  assert.equal(salio[0].aviso.release, "5910d2c");
  assert.equal(salio[0].op.credentials, "omit");
  assert.equal(salio[0].op.referrerPolicy, "no-referrer");
  assert.ok(!salio[0].op.body.includes(LLAVE));

  apagarAvisos();
  const otra = pantallaFalsa();
  encenderAvisos({ ...PROD, ventana: otra.window });
  anotarPantalla("compras");
  avisarError(errorEn("x is not a function"));
  anotarPantalla("obra de ACME");
  avisarError(errorEn("y is not a function"));
  assert.deepEqual(otra.salio.map(s => s.aviso.tags.donde), ["FOREMAN · compras", "FOREMAN"]);
});

test("cada puerta por su nombre, sin leer la llave", () => {
  assert.equal(puertaDe(""), "FOREMAN");
  assert.equal(puertaDe(`?acta=${LLAVE}`), "acta");
  assert.equal(puertaDe(`?aprobar=${LLAVE}&d=1`), "aprobar compra");
});

test("no avisa una extensión del navegador ni la falta de señal", () => {
  const { window, salio } = pantallaFalsa();
  encenderAvisos({ ...PROD, ventana: window });
  avisarError(errorEn("x", "chrome-extension://abc/x.js"));
  avisarError(errorEn("x", "https://otro.com/x.js"));
  avisarError(new TypeError("Load failed"));
  assert.equal(salio.length, 0);
});

test("la base que no guarda avisa sin datos, y la respuesta llega igual a la pantalla", async () => {
  const { window, salio } = pantallaFalsa();
  encenderAvisos({ ...PROD, ventana: window });
  const cuerpo = { code: "42703", message: 'column "x" of ana@acme.com', details: "Failing row contains (ACME, 45952.85)" };
  globalThis.fetch = async () => new Response(JSON.stringify(cuerpo), { status: 400 });
  const r = await pedirALaBase(`${SUPA}/rest/v1/tasks?cliente=eq.ACME`, { method: "POST", body: '{"pin":"1234"}' });
  assert.deepEqual(await r.json(), cuerpo);
  await new Promise(x => setTimeout(x, 20));
  assert.equal(salio.length, 1);
  assert.equal(salio[0].aviso.exception.values[0].value, "La base no pudo guardar en tasks: falta una columna");
  for (const p of ["ACME", "45952", "1234", "ana@"]) assert.ok(!sinHora(salio[0].op.body).includes(p), p);
});

test("una función que Vercel cortó avisa desde la pantalla; un error que el servidor contestó, no", async () => {
  const { window, salio } = pantallaFalsa({
    respuesta: u => String(u).includes("aviso") ? new Response("", { status: 504, headers: { "x-vercel-error": "FUNCTION_INVOCATION_TIMEOUT" } }) : new Response("{}", { status: 500 }),
  });
  encenderAvisos({ ...PROD, ventana: window });
  assert.equal((await window.fetch("/api/aviso?de=acta&t=" + LLAVE)).status, 504);
  assert.equal((await window.fetch("/api/nova")).status, 500);
  assert.equal(salio.length, 1);
  assert.equal(salio[0].aviso.exception.values[0].value, "El servidor no terminó /api/aviso (acta): FUNCTION_INVOCATION_TIMEOUT");
  assert.ok(!salio[0].op.body.includes(LLAVE));
});

// ── El servidor ───────────────────────────────────────────────────────────

/** Una respuesta como la de Vercel: json y send terminan en end. */
const respuestaFalsa = orden => ({
  statusCode: 200, cuerpo: undefined, termino: false,
  status(n) { this.statusCode = n; return this; },
  json(c) { this.cuerpo = c; this.end(); return this; },
  send(c) { this.cuerpo = c; this.end(); return this; },
  end() { orden.push("contestó"); this.termino = true; return this; },
});
const conEntorno = async (env, hacer) => {
  const antes = {};
  for (const k of ["REACT_APP_SENTRY_DSN", "VERCEL_ENV", "SUPABASE_URL"]) antes[k] = process.env[k];
  for (const k of Object.keys(antes)) { if (env[k] === undefined) delete process.env[k]; else process.env[k] = env[k]; }
  try { return await hacer(); } finally {
    for (const k of Object.keys(antes)) { if (antes[k] === undefined) delete process.env[k]; else process.env[k] = antes[k]; }
  }
};
const EN_PROD = { REACT_APP_SENTRY_DSN: DSN, VERCEL_ENV: "production" };
const sentryFalso = (orden, demora = 5) => {
  const salio = [];
  globalThis.fetch = async (u, op) => {
    assert.equal(String(u), DESTINO);
    await new Promise(x => setTimeout(x, demora));
    orden.push("avisó"); salio.push(op.body);
    return new Response("{}");
  };
  return salio;
};
const hasta = async (res, ms = 4000) => { const t = Date.now(); while (!res.termino && Date.now() - t < ms) await new Promise(x => setTimeout(x, 5)); };

test("un 500 avisa ANTES de contestar, con la línea, y sin lo que traía el pedido", async () => {
  await conEntorno(EN_PROD, async () => {
    const orden = [], salio = sentryFalso(orden), res = respuestaFalsa(orden);
    await conAviso("aviso", async (req, r) => {
      const e = new TypeError("no anda para ana@acme.com");
      r.causa = e;
      return r.status(500).json({ error: e.message });
    })({ query: { de: "acta", t: LLAVE }, body: { pin: "1234", cliente: "ACME" }, headers: { authorization: "Bearer " + LLAVE } }, res);
    await hasta(res);
    assert.deepEqual(orden, ["avisó", "contestó"]);
    assert.equal(res.statusCode, 500);
    assert.deepEqual(res.cuerpo, { error: "no anda para ana@acme.com" }, "a la persona le llega lo mismo que antes");
    const a = JSON.parse(salio[0].split("\n")[2]);
    assert.equal(a.tags.donde, "/api/aviso (acta)");
    assert.equal(a.platform, "node");
    assert.ok(a.exception.values[0].stacktrace.frames.length > 0);
    for (const p of [LLAVE, "1234", "ACME", "ana@", "Bearer"]) assert.ok(!sinHora(salio[0]).includes(p), p);
  });
});

test("sin error atajado, avisa con lo que contestó; y lo normal no avisa ni demora", async () => {
  await conEntorno(EN_PROD, async () => {
    const orden = [], salio = sentryFalso(orden);
    let res = respuestaFalsa(orden);
    await conAviso("portal", (req, r) => r.status(500).json({ error: "No se pudo guardar." }))({ query: { t: LLAVE } }, res);
    await hasta(res);
    assert.equal(JSON.parse(salio[0].split("\n")[2]).exception.values[0].value, "/api/portal respondió 500: No se pudo guardar.");
    for (const estado of [200, 400, 401, 404]) {
      res = respuestaFalsa(orden);
      conAviso("portal", (req, r) => r.status(estado).json({ error: "x" }))({ query: {} }, res);
      assert.equal(res.termino, true, "contesta en el momento");
    }
    res = respuestaFalsa(orden);
    conAviso("nova", (req, r) => { r.noAvisar = true; return r.status(502).json({ error: "El SRI no contesta" }); })({ query: {} }, res);
    assert.equal(res.termino, true);
    assert.equal(salio.length, 1);
  });
});

test("si la función se cae, avisa y la deja caer como antes", async () => {
  await conEntorno(EN_PROD, async () => {
    const orden = [], salio = sentryFalso(orden);
    await assert.rejects(conAviso("email", async () => { throw new RangeError("se cayó"); })({ query: {} }, respuestaFalsa(orden)), /se cayó/);
    assert.equal(salio.length, 1);
    assert.equal(JSON.parse(salio[0].split("\n")[2]).exception.values[0].type, "RangeError");
  });
});

test("si Sentry no contesta o falla, FOREMAN contesta igual", async () => {
  await conEntorno(EN_PROD, async () => {
    globalThis.fetch = (u, op) => new Promise((_, no) => op.signal.addEventListener("abort", () => no(op.signal.reason)));
    let res = respuestaFalsa([]);
    // AbortSignal.timeout no mantiene vivo el proceso de prueba: esto sí.
    const vivo = setInterval(() => {}, 50), t = Date.now();
    await conAviso("cron", (req, r) => r.status(500).json({ error: "colgado" }))({ query: { hace: "respaldo" } }, res);
    await hasta(res);
    clearInterval(vivo);
    assert.equal(res.termino, true);
    assert.ok(Date.now() - t < 2500, "espera poco más de un segundo y medio");
    globalThis.fetch = async () => { throw new Error("sin red"); };
    res = respuestaFalsa([]);
    await conAviso("login", (req, r) => r.status(500).json({ error: "otro" }))({ query: {} }, res);
    await hasta(res);
    assert.equal(res.termino, true);
  });
});

test("en una vista previa o sobre la base de pruebas, el servidor no manda nada", async () => {
  for (const env of [{ ...EN_PROD, VERCEL_ENV: "preview" }, { ...EN_PROD, SUPABASE_URL: "https://kmjvowggbuvukzskyopz.supabase.co" }, { VERCEL_ENV: "production" }]) {
    await conEntorno(env, async () => {
      globalThis.fetch = async () => assert.fail("salió algo");
      const res = respuestaFalsa([]), json = res.json, end = res.end;
      await conAviso("portal", (req, r) => r.status(500).json({ error: "x" }))({ query: {} }, res);
      assert.equal(res.json, json, "ni siquiera la envuelve");
      assert.equal(res.end, end);
      avisarFalla({ error: new Error("x"), donde: "x" });
      const r = new Response("{}", { status: 500 });
      assert.equal(await mirarBase(r, `${SUPA}/rest/v1/tasks`, "GET"), r);
    });
  }
});

test("la base que falla del lado del servidor avisa, y la respuesta se puede leer", async () => {
  await conEntorno(EN_PROD, async () => {
    const salio = sentryFalso([]);
    const r = await mirarBase(new Response('{"code":"42P01","message":"ana@acme.com"}', { status: 404 }), `${SUPA}/rest/v1/portal_x?token=eq.${LLAVE}`, "GET");
    assert.equal((await r.json()).code, "42P01");
    await new Promise(x => setTimeout(x, 30));
    assert.equal(JSON.parse(salio[0].split("\n")[2]).exception.values[0].value, "La base no pudo leer en portal_x: falta una tabla");
    assert.ok(!salio[0].includes(LLAVE) && !salio[0].includes("ana@"));
  });
});

test("todas las funciones de /api van envueltas, con su nombre", () => {
  const funciones = readdirSync(new URL("../api", import.meta.url)).filter(f => f.endsWith(".js") && !f.startsWith("_"));
  assert.ok(funciones.length >= 10 && funciones.length <= 12, "Vercel deja doce");
  for (const f of funciones) {
    const c = codigo(`../api/${f}`);
    assert.ok(c.includes(`export default conAviso("${f.replace(/\.js$/, "")}", handler);`), f);
    assert.equal((c.match(/export default/g) || []).length, 1, f);
  }
});

test("un error enorme no cuelga la pantalla", () => {
  const t = Date.now();
  for (const parte of [" ", "1", "1 ", "a-", "a@", "'a "]) {
    const largo = parte.repeat(1e5);
    sinDatos(largo);
    cuadros(`    at ${largo}\n${largo}@\n`.repeat(5));
    // Y justo debajo del largo que se mira.
    cuadros(`${parte.repeat(500).slice(0, 590)}\n`.repeat(60));
  }
  assert.ok(Date.now() - t < 2000, `tardó ${Date.now() - t} ms`);
});
