import test from "node:test";
import assert from "node:assert/strict";
import {
  DIFERENCIAS, RESPALDO_DE_DIFERENCIAS, CONTRATO, PASOS_DE_DIFERENCIAS,
  pedirConRespaldo, pedidorDeDiferencias, porQueNoPudo, quienLeyo, nombreDelModelo,
} from "../src/lib/modelos.js";
import { filaDeModelos, esDelModelo, CONOCIDO } from "../api/_modelos.js";

// Hernán, 13/12/2026: «revisame bien el módulo de Diferencias… sobre todo que
// use Fable para su proceso». Fable entra con respaldo: si no puede, el pedido
// de siempre se repite con el modelo que leía hasta hoy, sin cambiarle nada.

const bien = (texto = "ok", mas = {}) => ({ res: { ok: true, status: 200 },
  data: { type: "message", content: [{ type: "text", text: texto }], stop_reason: "end_turn", ...mas } });
const mal = (status, data = null) => ({ res: { ok: false, status }, data });
const pedido = { max_tokens: 3000, system: "Sos NOVA.", messages: [{ role: "user", content: "leé esto" }] };

test("Diferencias pide con Fable y cae al modelo que leía hasta hoy", () => {
  assert.equal(DIFERENCIAS, "claude-fable-5-2");
  assert.equal(RESPALDO_DE_DIFERENCIAS, CONTRATO);
  assert.notEqual(DIFERENCIAS, RESPALDO_DE_DIFERENCIAS);
  // Cuánto piensa: nunca el default del modelo, que es más de lo que el
  // servidor espera. Y solo valores que la API acepta.
  for (const [paso, como] of Object.entries(PASOS_DE_DIFERENCIAS)) {
    assert.ok(["low", "medium"].includes(como.esfuerzo), `el paso ${paso} dice cuánto pensar`);
  }
});

test("a Fable el pedido va con lo suyo: cuánto pensar, su techo, por partes y con su respaldo", async () => {
  const mandados = [];
  const r = await pedirConRespaldo(pedido, {
    modelo: DIFERENCIAS, respaldo: CONTRATO, esfuerzo: "low", techo: 6000,
    llamar: async c => { mandados.push(c); return bien("renglones"); },
    deSiempre: async () => { throw new Error("no hacía falta el respaldo"); },
  });
  assert.equal(mandados.length, 1);
  const c = mandados[0];
  assert.equal(c.model, "claude-fable-5-2");
  assert.deepEqual(c.output_config, { effort: "low" });
  assert.equal(c.max_tokens, 6000, "lo que piensa cuenta adentro: el techo sube");
  assert.equal(c.porPartes, true, "el servidor entrega lo escrito antes de cortar");
  assert.equal(c.respaldo, CONTRATO, "la puerta sabe a quién caer si la cuenta rechaza el modelo");
  assert.equal(c.system, pedido.system);
  assert.deepEqual(c.messages, pedido.messages);
  // Nada de lo que Fable rechaza.
  for (const no of ["thinking", "temperature", "top_p", "top_k", "tool_choice"]) assert.equal(no in c, false, no);
  assert.equal(r.modelo, DIFERENCIAS);
  assert.equal(r.cayoAlRespaldo, false);
  assert.equal(r.porQueCayo, "");
});

test("el techo nunca baja del que ya pedía el pedido", async () => {
  let visto = null;
  await pedirConRespaldo({ ...pedido, max_tokens: 16000 }, { modelo: DIFERENCIAS, respaldo: CONTRATO, techo: 6000,
    llamar: async c => { visto = c; return bien(); }, deSiempre: async () => bien() });
  assert.equal(visto.max_tokens, 16000);
});

test("si Fable no puede, se repite el pedido de siempre, sin tocar, con el respaldo", async () => {
  for (const [falla, porQue] of [
    [mal(504, { type: "error", porTiempo: true }), "tiempo"],
    [mal(504, null), "tiempo"],
    [mal(429, { error: { type: "rate_limit_error" } }), "limite"],
    [mal(529, { error: { type: "overloaded_error" } }), "caida"],
    [bien("", { stop_reason: "refusal", content: [] }), "negativa"],
    // Pensó hasta quedarse sin lugar y no escribió nada: vacía no sirve.
    [bien("", { stop_reason: "max_tokens", content: [{ type: "thinking", thinking: "" }] }), "vacia"],
    [bien("   ", { stop_reason: "max_tokens" }), "vacia"],
  ]) {
    const deSiempre = [];
    const r = await pedirConRespaldo(pedido, {
      modelo: DIFERENCIAS, respaldo: CONTRATO, esfuerzo: "medium", techo: 8000,
      llamar: async () => falla,
      deSiempre: async c => { deSiempre.push(c); return { ...bien("leído por el de antes"), modelo: c.model }; },
    });
    assert.equal(deSiempre.length, 1, porQue);
    // Es el pedido de ayer: su modelo, su techo, y nada de lo de Fable.
    assert.deepEqual(deSiempre[0], { ...pedido, model: CONTRATO }, porQue);
    assert.equal(r.cayoAlRespaldo, true);
    assert.equal(r.porQueCayo, porQue);
    assert.equal(r.modelo, CONTRATO);
    assert.equal(r.data.content[0].text, "leído por el de antes");
  }
});

test("si se corta la conexión con Fable, también se prueba con el de siempre", async () => {
  const r = await pedirConRespaldo(pedido, { modelo: DIFERENCIAS, respaldo: CONTRATO,
    llamar: async () => { throw new Error("Load failed"); },
    deSiempre: async c => ({ ...bien(), modelo: c.model }) });
  assert.equal(r.porQueCayo, "conexion");
  assert.equal(r.res.ok, true);
});

test("media respuesta sirve para transcribir y no para emparejar", async () => {
  const cortada = bien("1:41\n2:", { stop_reason: "max_tokens", cortadoPorTiempo: true });
  let alRespaldo = 0;
  const con = entera => pedirConRespaldo(pedido, { modelo: DIFERENCIAS, respaldo: CONTRATO, entera,
    llamar: async () => cortada, deSiempre: async c => { alRespaldo++; return { ...bien("1:41\n2:42"), modelo: c.model }; } });
  // Transcribiendo, lo escrito hasta el corte vale: se sigue desde ahí.
  const leyendo = await con(false);
  assert.equal(alRespaldo, 0);
  assert.equal(leyendo.cayoAlRespaldo, false);
  assert.equal(leyendo.data.cortadoPorTiempo, true);
  // Emparejando, medio emparejamiento deja renglones sin rubro sin avisar: va al respaldo.
  const emparejando = await con(true);
  assert.equal(alRespaldo, 1);
  assert.equal(emparejando.porQueCayo, "tiempo");
  assert.equal(porQueNoPudo(cortada, false), "");
  assert.equal(porQueNoPudo(cortada, true), "tiempo");
});

test("un error que el otro modelo no arregla se devuelve tal cual, sin gastar otro pedido", async () => {
  for (const falla of [mal(401, { error: "Tu sesión venció." }), mal(413, null), mal(400, { error: { type: "invalid_request_error", message: "el PDF no se pudo leer" } })]) {
    let alRespaldo = 0;
    const r = await pedirConRespaldo(pedido, { modelo: DIFERENCIAS, respaldo: CONTRATO,
      llamar: async () => falla, deSiempre: async () => { alRespaldo++; return bien(); } });
    assert.equal(alRespaldo, 0);
    assert.equal(r.res.status, falla.res.status);
    assert.equal(r.cayoAlRespaldo, false);
  }
});

test("si la puerta ya cayó al respaldo porque la cuenta no tiene Fable, se dice", async () => {
  const r = await pedirConRespaldo(pedido, { modelo: DIFERENCIAS, respaldo: CONTRATO,
    llamar: async () => bien("leído", { model: "claude-opus-5-5", cayoAlRespaldo: true }),
    deSiempre: async () => { throw new Error("la puerta ya lo resolvió"); } });
  assert.equal(r.cayoAlRespaldo, true);
  assert.equal(r.porQueCayo, "modelo");
  assert.equal(r.modelo, "claude-opus-5-5");
});

test("con el mismo modelo de los dos lados se pide como siempre", async () => {
  let visto = null;
  await pedirConRespaldo(pedido, { modelo: CONTRATO, respaldo: CONTRATO, esfuerzo: "low", techo: 6000,
    llamar: async () => { throw new Error("no"); }, deSiempre: async c => { visto = c; return bien(); } });
  assert.deepEqual(visto, { ...pedido, model: CONTRATO });
});

test("en una lectura, después de que Fable no pudo, lo que sigue va derecho al respaldo", async () => {
  const pedidos = [];
  const pedir = async (cuerpo, como) => {
    pedidos.push(como);
    if (como.modelo === DIFERENCIAS) return { ...bien(), modelo: CONTRATO, cayoAlRespaldo: true, porQueCayo: "tiempo" };
    return { ...bien(), modelo: como.modelo };
  };
  const pedirPaso = pedidorDeDiferencias({ pedir });
  await pedirPaso(pedido, "leer");
  await pedirPaso(pedido, "pie");
  await pedirPaso(pedido, "emparejar");
  assert.deepEqual(pedidos.map(p => p.modelo), [DIFERENCIAS, CONTRATO, CONTRATO], "no espera a Fable tres veces");
  assert.equal(pedidos[0].esfuerzo, PASOS_DE_DIFERENCIAS.leer.esfuerzo);
  assert.equal(pedidos[2].entera, true);
  assert.equal(pedirPaso.estado.cayo, "tiempo");
  assert.deepEqual(pedirPaso.estado.modelos, [CONTRATO]);
});

test("cada paso le dice a Fable cuánto pensar", async () => {
  const pedidos = [];
  const pedirPaso = pedidorDeDiferencias({ pedir: async (c, como) => { pedidos.push(como); return { ...bien(), modelo: como.modelo }; } });
  for (const paso of ["leer", "pie", "emparejar", "ubicar", "redactar"]) await pedirPaso(pedido, paso);
  assert.deepEqual(pedidos.map(p => p.esfuerzo), ["low", "low", "medium", "medium", "medium"]);
  assert.ok(pedidos.every(p => p.modelo === DIFERENCIAS && p.respaldo === RESPALDO_DE_DIFERENCIAS));
  assert.deepEqual(pedirPaso.estado, { modelos: [DIFERENCIAS], cayo: "" });
});

test("quién leyó, dicho en la pantalla", () => {
  assert.equal(quienLeyo({ modelos: [], cayo: "" }), "", "una planilla que se leyó sola: no leyó ningún modelo");
  assert.equal(quienLeyo({ modelos: [DIFERENCIAS], cayo: "" }), "Leído con Fable 5.2.");
  assert.equal(quienLeyo({ modelos: [CONTRATO], cayo: "modelo" }),
    "Fable 5.2 no pudo esta vez (la cuenta de NOVA no aceptó el pedido con ese modelo): se leyó con Opus 5.5, como hasta ahora.");
  assert.equal(quienLeyo({ modelos: [DIFERENCIAS, CONTRATO], cayo: "tiempo" }),
    "Fable 5.2 no pudo esta vez (tardó más de lo que el servidor espera): una parte se leyó con Opus 5.5.");
  assert.equal(quienLeyo({ modelos: [DIFERENCIAS], cayo: "" }, { hecho: "Redactada", seHizo: "se redactó" }), "Redactada con Fable 5.2.");
  assert.equal(nombreDelModelo("un-modelo-que-no-conozco"), "un-modelo-que-no-conozco");
});

// ── LA PUERTA (api/nova.js) ────────────────────────────────────────────────

test("la puerta prueba el modelo pedido, después su respaldo y al final el de siempre", () => {
  const body = { model: "claude-fable-5-2", max_tokens: 6000, output_config: { effort: "low" }, messages: [] };
  const fila = filaDeModelos(body, "claude-opus-5-5");
  assert.deepEqual(fila.map(f => f.model), ["claude-fable-5-2", "claude-opus-5-5", CONOCIDO]);
  assert.deepEqual(fila[0].cuerpo, body, "al primero, el pedido tal cual");
  // A los demás, sin «cuánto pensar»: se eligió para Fable, y el último no lo entiende.
  assert.equal("output_config" in fila[1].cuerpo, false);
  assert.equal("output_config" in fila[2].cuerpo, false);
  assert.equal(fila[2].cuerpo.model, CONOCIDO);
  assert.equal(fila[2].cuerpo.max_tokens, 6000);
});

test("la puerta, sin respaldo en el pedido, hace lo mismo que antes", () => {
  const opus = filaDeModelos({ model: "claude-opus-5-5", max_tokens: 100, messages: [] });
  assert.deepEqual(opus.map(f => f.model), ["claude-opus-5-5", CONOCIDO]);
  assert.deepEqual(opus[0].cuerpo, { model: "claude-opus-5-5", max_tokens: 100, messages: [] });
  // El conocido no tiene a dónde caer; y sin modelo, es el conocido.
  assert.deepEqual(filaDeModelos({ model: CONOCIDO, messages: [] }).map(f => f.model), [CONOCIDO]);
  assert.deepEqual(filaDeModelos({ messages: [] }).map(f => f.model), [CONOCIDO]);
  // Un respaldo igual al pedido, vacío o que no es texto no agrega nada.
  assert.deepEqual(filaDeModelos({ model: "claude-opus-5-5" }, "claude-opus-5-5").map(f => f.model), ["claude-opus-5-5", CONOCIDO]);
  assert.deepEqual(filaDeModelos({ model: "claude-opus-5-5" }, "  ").map(f => f.model), ["claude-opus-5-5", CONOCIDO]);
  assert.deepEqual(filaDeModelos({ model: "claude-opus-5-5" }, { $ne: 1 }).map(f => f.model), ["claude-opus-5-5", CONOCIDO]);
});

test("del pedido solo se saca «cuánto pensar»: lo demás de output_config sigue", () => {
  const fila = filaDeModelos({ model: "claude-fable-5-2", output_config: { effort: "low", format: { type: "json_schema" } } }, "claude-opus-5-5");
  assert.deepEqual(fila[1].cuerpo.output_config, { format: { type: "json_schema" } });
});

test("solo se cae al siguiente cuando el error habla del modelo", () => {
  assert.equal(esDelModelo(404, { type: "error", error: { type: "not_found_error", message: "model: claude-fable-5-2" } }), true);
  assert.equal(esDelModelo(400, { type: "error", error: { type: "invalid_request_error", message: "data retention" } }), true);
  assert.equal(esDelModelo(403, { error: { type: "permission_error" } }), true);
  assert.equal(esDelModelo(529, { error: { type: "overloaded_error", message: "Overloaded" } }), false);
  assert.equal(esDelModelo(401, { error: { type: "authentication_error", message: "invalid x-api-key" } }), false);
  assert.equal(esDelModelo(200, { type: "message", model: "claude-fable-5-2", content: [] }), false, "una respuesta buena nunca");
});
