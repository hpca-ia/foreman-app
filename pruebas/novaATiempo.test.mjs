// La lectura larga se corta a tiempo y no pierde lo leído (api/_novaATiempo.js).
//
// Hernán, 9/12/2026, desde el iPad: «Subir cotización» con una cotización
// larga contestó «No se pudo hablar con NOVA: Load failed».
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pedirATiempo, leerElChorro, CORTE_MS } from "../api/_novaATiempo.js";
import { pedirLectura, leerEnPartes, conElPapelGuardado } from "../src/modules/presupuestos/leerCotizacionEntera.js";

const enc = new TextEncoder();
const evento = o => `event: ${o.type}\ndata: ${JSON.stringify(o)}\n\n`;
const dormir = ms => new Promise(r => setTimeout(r, ms));

/**
 * Un chorro de Anthropic de mentira: manda `eventos` de a uno, con `cadaMs`
 * entre uno y otro, y se corta como el de verdad cuando se aborta.
 */
function chorroDe(eventos, senal, { cadaMs = 0, trozo = 0 } = {}) {
  const texto = eventos.join("");
  const partes = trozo ? texto.match(new RegExp(`[\\s\\S]{1,${trozo}}`, "g")) : eventos;
  let i = 0, cerrado = false;
  return new ReadableStream({
    start(c) {
      senal?.addEventListener("abort", () => { if (!cerrado) { cerrado = true; c.error(new DOMException("cortado", "AbortError")); } });
    },
    async pull(c) {
      if (cadaMs && i) await dormir(cadaMs);
      if (cerrado) return;
      if (i >= partes.length) { cerrado = true; c.close(); return; }
      c.enqueue(enc.encode(partes[i++]));
    },
  });
}

const inicio = (model = "m") => evento({ type: "message_start", message: { id: "msg_1", model, usage: { input_tokens: 10 } } });
const delta = text => evento({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text } });
const fin = (stop = "end_turn") => evento({ type: "message_delta", delta: { stop_reason: stop }, usage: { output_tokens: 5 } }) + evento({ type: "message_stop" });

test("una respuesta que llega entera vuelve como siempre", async () => {
  const eventos = [inicio("claude-opus-5-5"), evento({ type: "ping" }),
    evento({ type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: "pienso" } }),
    delta('{"rubros":'), delta('[1,2]}'), fin()];
  // Partido en pedazos de 7 letras: los renglones llegan cortados.
  const r = await leerElChorro(chorroDe(eventos, null, { trozo: 7 }), null);
  assert.equal(r.estado, 200);
  assert.deepEqual(r.cuerpo.content, [{ type: "text", text: '{"rubros":[1,2]}' }]);
  assert.equal(r.cuerpo.stop_reason, "end_turn");
  assert.equal(r.cuerpo.model, "claude-opus-5-5");
  assert.equal("cortadoPorTiempo" in r.cuerpo, false);
});

test("si se acaba el tiempo, vuelve lo escrito hasta ahí, como una respuesta cortada", async () => {
  const eventos = [inicio(), ...Array.from({ length: 50 }, (_, i) => delta(`[${i}]`)), fin()];
  const pedidos = [];
  const llamar = async (url, opts) => {
    pedidos.push({ url, cuerpo: JSON.parse(opts.body) });
    return { ok: true, status: 200, body: chorroDe(eventos, opts.signal, { cadaMs: 5 }) };
  };
  const r = await pedirATiempo({ headers: {}, cuerpo: { model: "m", max_tokens: 8000, messages: [] }, hasta: Date.now() + 60, llamar });
  assert.equal(pedidos[0].url, "https://api.anthropic.com/v1/messages");
  assert.equal(pedidos[0].cuerpo.stream, true);
  assert.equal(r.estado, 200);
  assert.equal(r.cuerpo.stop_reason, "max_tokens");
  assert.equal(r.cuerpo.cortadoPorTiempo, true);
  const escrito = r.cuerpo.content[0].text;
  assert.ok(escrito.length > 0 && escrito.length < 50 * 3, `tiene que haber llegado una parte: ${escrito.length}`);
  assert.ok(escrito.startsWith("[0]"), "lo escrito empieza por el principio");
});

test("si no alcanzó a escribir nada, es un corte por tiempo y se dice así", async () => {
  // Contesta tarde, después del corte.
  const tarde = async (url, opts) => { await dormir(80); if (opts.signal.aborted) throw new DOMException("cortado", "AbortError"); return { ok: true, body: chorroDe([], null) }; };
  const a = await pedirATiempo({ headers: {}, cuerpo: {}, hasta: Date.now() + 20, llamar: tarde });
  assert.equal(a.estado, 504);
  assert.equal(a.cuerpo.porTiempo, true);
  // Empezó pero solo pensó.
  const piensa = async (url, opts) => ({ ok: true, status: 200, body: chorroDe([inicio(), ...Array(30).fill(evento({ type: "ping" }))], opts.signal, { cadaMs: 5 }) });
  const b = await pedirATiempo({ headers: {}, cuerpo: {}, hasta: Date.now() + 40, llamar: piensa });
  assert.equal(b.estado, 504);
  // La pantalla lo toma como un corte del servidor.
  assert.deepEqual(await pedirLectura({}, async () => ({ res: { status: b.estado, ok: false }, data: b.cuerpo })), { porTiempo: true });
});

test("un error antes de empezar llega entero, con su estado", async () => {
  const llamar = async () => ({ ok: false, status: 400, json: async () => ({ type: "error", error: { type: "invalid_request_error", message: "model: not found" } }) });
  const r = await pedirATiempo({ headers: {}, cuerpo: {}, hasta: Date.now() + 1000, llamar });
  assert.equal(r.estado, 400);
  assert.equal(r.cuerpo.error.message, "model: not found");
});

test("si Anthropic se cae a mitad de camino, es un error y no un corte", async () => {
  const eventos = [inicio(), delta("[1]"), evento({ type: "error", error: { type: "overloaded_error", message: "Overloaded" } })];
  const r = await leerElChorro(chorroDe(eventos, null), null);
  assert.equal(r.estado, 529);
  assert.equal(r.cuerpo.error.message, "Overloaded");
});

test("de punta a punta: cortada cada vez por tiempo, la cotización se lee entera, en orden y sin repetir", async () => {
  const todos = Array.from({ length: 30 }, (_, i) => ({ descripcion: `Rubro inventado ${i + 1}`, unidad: "u", cantidad: i + 1, precio_unitario: 10 + i }));
  const pedidos = [];
  // Anthropic de mentira: escribe un rubro cada 4 milésimas, desde donde se le pide.
  const anthropic = async (url, opts) => {
    const cuerpo = JSON.parse(opts.body);
    pedidos.push(cuerpo);
    const texto = cuerpo.messages[0].content.map(b => b.text || "").join("\n");
    const ya = Number((texto.match(/Ya tengo los primeros (\d+) rubros/) || [])[1] || 0);
    const resto = todos.slice(ya);
    const piezas = ['{"proveedor":"Proveedor inventado","rubros":[',
      ...resto.map((r, i) => (i ? "," : "") + JSON.stringify(r)), '],"total":1150}'];
    return { ok: true, status: 200, body: chorroDe([inicio(), ...piezas.map(delta), fin()], opts.signal, { cadaMs: 4 }) };
  };
  // El servidor: corta a las 40 milésimas, y la pantalla lee lo que vuelve.
  const pedir = cuerpo => {
    assert.equal(cuerpo.porPartes, true);
    const { porPartes, ...body } = cuerpo;
    return pedirLectura(body, async b => {
      const { estado, cuerpo: data } = await pedirATiempo({ headers: {}, cuerpo: b, hasta: Date.now() + 40, llamar: anthropic });
      return { res: { status: estado, ok: estado < 400 }, data };
    });
  };
  const contenidoPara = sigue => [{ type: "text", text: "papel" }, { type: "text", text: "Extrae todos los rubros." + sigue }];
  const r = await leerEnPartes({ contenidoPara, modelo: "m", maxTokens: 8000, pedir, partes: 30 });
  assert.ok(r.partes > 1, "tuvo que seguir en otra parte");
  assert.equal(r.incompleta, false);
  assert.deepEqual(r.leido.rubros, todos);
  assert.equal(r.leido.proveedor, "Proveedor inventado");
  assert.equal(r.leido.total, 1150);
  // Ninguno llega a Anthropic con la marca del servidor.
  assert.ok(pedidos.every(p => !("porPartes" in p)));
});

test("el papel se marca para que Anthropic lo guarde entre las partes", () => {
  const papel = { type: "document", source: { type: "base64", media_type: "application/pdf", data: "x" } };
  const texto = { type: "text", text: "pedido" };
  assert.deepEqual(conElPapelGuardado([papel, texto]), [{ ...papel, cache_control: { type: "ephemeral" } }, texto]);
  assert.equal(papel.cache_control, undefined, "no cambia el original");
  assert.equal(conElPapelGuardado("solo texto"), "solo texto");
  assert.deepEqual(conElPapelGuardado([texto]), [texto]);
});

test("api/nova.js: solo la lectura por partes se corta a tiempo, y las marcas no llegan a Anthropic", () => {
  const n = readFileSync(new URL("../api/nova.js", import.meta.url), "utf8");
  assert.match(n, /const llego = Date\.now\(\);/);
  // `porPartes` y `respaldo` son para el servidor: se sacan del pedido antes de mandarlo.
  assert.match(n, /const \{ porPartes, respaldo, \.\.\.body \} = req\.body;/);
  assert.match(n, /await claude\(body, porPartes \? llego \+ CORTE_MS : null, respaldo\)/);
  // Cada modelo de la fila (pruebas/fableEnDiferencias.test.mjs) se pide con el mismo corte.
  assert.match(n, /if \(hasta\) return pedirATiempo\(\{ headers, cuerpo: pedido, hasta \}\);/);
  assert.match(n, /r = await llamar\(fila\[i\]\.cuerpo\);/);
  // El corte, antes del techo del servidor (60) y con margen.
  assert.match(n, /maxDuration: 60,/);
  assert.ok(CORTE_MS <= 50000 && CORTE_MS >= 30000);
});
