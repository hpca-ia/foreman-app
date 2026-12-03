// El visto de una compra desde el correo, de punta a punta: se corre el
// servidor de verdad (api/portal.js) contra una base de mentira.
//
// Lo que pasaba (revisión del módulo, 3/12/2026): el visto se daba en FOREMAN
// y la llave del correo seguía viva. Tocar «Apruebo» o «Devolver» en ese
// correo días después volvía a mover un pedido ya comprado. Todos los datos
// son inventados.
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.SUPABASE_SECRET_KEY = "sb_secret_de_prueba";
delete process.env.RESEND_API_KEY;
const { default: portal } = await import("../api/portal.js");

const LLAVE = "v1St0DeCompraDePrueba0123456789ab";
const TAREA = { id: 70, title: "Aprobar compra N° 60: Trabajos de prueba", assignee_id: 1, compra_id: 60, orden_cambio_id: null,
  es_aprobacion: true, aprobacion_estado: "pendiente", aprobacion_token: LLAVE, aprob_ok_para: 3, aprob_no_para: 7, status: "en-progreso" };
const COMPRA = { id: 60, lead_id: 15, descripcion: "Trabajos de prueba", estado: "pendiente_aprobacion", tarea_id: 70, solicitante_id: 7,
  solicitante_nombre: "Residente de prueba", monto: null, monto_estimado: 500, proforma_id: null, urgente: false, necesita_para: null };

let escritos;
function base({ compra = {}, tarea = {} } = {}) {
  const tablas = {
    tasks: [{ ...TAREA, ...tarea }],
    compras_solicitudes: [{ ...COMPRA, ...compra }],
    usuarios: [{ id: 1, nombre: "Director de prueba", rol: "owner", email: "director@pruebas.invalid", activo: true },
      { id: 3, nombre: "Compras de prueba", rol: "assistant", email: "compras@pruebas.invalid", activo: true }],
    leads: [{ id: 15, nombre: "Obra de prueba" }],
    compras_adjuntos: [{ id: 500, solicitud_id: 60, nombre: "cotizacion.pdf", tipo: "cotizacion", storage_path: "compra-60/1.pdf", proveedor: "Proveedor de prueba", monto: 1200 }],
    compras_historial: [], compras_items: [],
  };
  escritos = [];
  const contesta = (status, cuerpo) => ({ ok: status < 400, status, json: async () => cuerpo, text: async () => JSON.stringify(cuerpo) });
  globalThis.fetch = async (url, op = {}) => {
    const u = new URL(url);
    if (u.pathname.startsWith("/storage/")) return contesta(200, []);
    const tabla = u.pathname.replace("/rest/v1/", "");
    const metodo = op.method || "GET";
    if (metodo !== "GET") {
      const cuerpo = op.body ? JSON.parse(op.body) : null;
      escritos.push({ metodo, tabla, cuerpo });
      return contesta(metodo === "POST" ? 201 : 200, metodo === "POST" && tabla === "tasks" ? [{ id: 900, ...cuerpo }] : []);
    }
    const columnas = (u.searchParams.get("select") || "*").split(",");
    let filas = tablas[tabla] || [];
    for (const [k, v] of u.searchParams) {
      const igual = v.match(/^eq\.(.*)$/);
      if (igual && !["select", "order", "limit"].includes(k)) filas = filas.filter(f => String(f[k]) === igual[1]);
    }
    return contesta(200, filas.map(f => (columnas.includes("*") ? f : Object.fromEntries(columnas.map(c => [c, f[c]])))));
  };
}
async function llamar(pedido) {
  const res = { status(c) { this.codigo = c; return this; }, json(d) { this.cuerpo = d; return this; }, setHeader() {} };
  const callado = console.error; console.error = () => {};
  try { await portal({ headers: {}, query: {}, body: {}, ...pedido }, res); } finally { console.error = callado; }
  return res;
}
const ver = () => llamar({ method: "GET", query: { aprobar: "1", t: LLAVE } });
const decidir = (aprueba, nota = null) => llamar({ method: "POST", body: { aprobar: 1, token: LLAVE, aprueba, nota } });

test("lo de siempre: el pedido espera este visto, se aprueba desde el correo y pasa a compras", async () => {
  base();
  const antes = await ver();
  assert.equal(antes.codigo, 200);
  assert.equal(antes.cuerpo.vigente, true);
  // La página recibe cuánto dice la cotización: es lo que va en el botón.
  assert.deepEqual(antes.cuerpo.adjuntos.map(a => [a.tipo, a.monto]), [["cotizacion", 1200]]);
  const r = await decidir(true);
  assert.deepEqual(r.cuerpo, { ok: true, estado: "aprobada" });
  const pedido = escritos.find(e => e.tabla === "compras_solicitudes");
  assert.equal(pedido.cuerpo.estado, "aprobada");
  assert.equal(pedido.cuerpo.tarea_id, 900);
  assert.equal(escritos.filter(e => e.metodo === "POST" && e.tabla === "tasks").length, 1);
});

test("LO QUE FALLABA: el visto se dio en FOREMAN y la compra ya se hizo; el correo viejo no la vuelve a mover", async () => {
  // La tarea del correo quedó cerrada por la app, pero su marca de aprobación sigue «pendiente».
  base({ compra: { estado: "comprada", tarea_id: 95, factura_id: 400 }, tarea: { status: "listo" } });
  const pagina = await ver();
  assert.equal(pagina.cuerpo.vigente, false);
  const r = await decidir(true);
  assert.deepEqual(r.cuerpo, { ok: true, ya: "en_foreman", estado: "comprada" });
  assert.deepEqual(escritos, [], "no se escribe nada: ni la tarea, ni el pedido, ni el historial");
  // Tampoco «Devolver».
  const d = await decidir(false, "Falta la medida");
  assert.deepEqual(d.cuerpo, { ok: true, ya: "en_foreman", estado: "comprada" });
  assert.deepEqual(escritos, []);
});

test("el correo de una vuelta anterior tampoco: el pedido espera el visto, pero con otra tarea", async () => {
  base({ compra: { estado: "pendiente_aprobacion", tarea_id: 88 }, tarea: { status: "listo" } });
  assert.equal((await ver()).cuerpo.vigente, false);
  const r = await decidir(true);
  assert.deepEqual(r.cuerpo, { ok: true, ya: "en_foreman", estado: "pendiente_aprobacion" });
  assert.deepEqual(escritos, []);
});

test("devolver sin decir qué falta sigue sin poderse, y lo ya decidido desde el correo se contesta igual que antes", async () => {
  base();
  assert.equal((await decidir(false)).codigo, 400);
  base({ tarea: { aprobacion_estado: "aprobada", status: "listo" }, compra: { estado: "aprobada", tarea_id: 900 } });
  const r = await decidir(true);
  assert.deepEqual(r.cuerpo, { ok: true, ya: "aprobada" });
  assert.deepEqual(escritos, []);
});
