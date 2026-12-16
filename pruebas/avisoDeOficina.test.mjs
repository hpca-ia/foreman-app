// El aviso de Oficina (api/_aviso-oficina.js): a quién le llega cada cosa, y qué
// no dice. Corre el servidor de verdad contra una base y un correo de mentira.
// Todos los datos son inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

process.env.SUPABASE_SECRET_KEY = "sb_secret_de_prueba";
process.env.RESEND_API_KEY = "re_de_prueba";
delete process.env.VERCEL_ENV;
delete process.env.SUPABASE_URL;
const { default: avisoDeOficina, entraAOficina, momentoDe, correoDeOficina, correoDelSueldo } = await import("../api/_aviso-oficina.js");

const contesta = (status, cuerpo) => ({ ok: status < 300, status, json: async () => cuerpo, text: async () => JSON.stringify(cuerpo) });
let tablas, correos, quienEntra;
function base() {
  correos = [];
  tablas = {
    usuarios: [
      { id: 1, nombre: "Directora de Prueba", email: "direccion@prueba.invalid", rol: "owner", activo: true },
      { id: 2, nombre: "Admin de Prueba", email: "admin@prueba.invalid", rol: "assistant", activo: true },
      { id: 3, nombre: "Residente de Prueba", email: "obra@prueba.invalid", rol: "residente", activo: true },
      { id: 4, nombre: "Admin que se fue", email: "vieja@prueba.invalid", rol: "assistant", activo: false },
      { id: 5, nombre: "Con permiso propio", email: "extra@prueba.invalid", rol: "residente", activo: true },
    ],
    permisos_rol: [], usuario_permisos: [{ usuario_id: 5, permiso: "oficina.ver", activo: true }],
    oficina_gastos: [{ id: 7, concepto: "Arriendo de <enero>", proveedor: "Edificio Inventado", monto: 500, estado: "pedido", origen: [], devuelto_nota: null, pedido_por: 2, pedido_nombre: "Admin de Prueba", aprobado_nombre: null }],
    oficina_roles: [{ id: 9, mes: "2026-12-01", estado: "pedido", nota: null, pedido_por: 2, pedido_nombre: "Admin de Prueba", aprobado_nombre: null }],
    oficina_rol_lineas: [
      { rol_id: 9, nombre: "Persona Uno", monto: 1234, origen: [{ cuenta_id: 1, monto: 1234 }] },
      { rol_id: 9, nombre: "Persona Dos", monto: 766, origen: [{ lead_id: 28, monto: 766 }] },
    ],
    oficina_cuentas: [{ id: 1, nombre: "Cuenta de Prueba" }], leads: [{ id: 28, nombre: "Obra Norte" }],
  };
}
globalThis.fetch = async (url, op = {}) => {
  const u = new URL(url);
  if (u.hostname === "api.resend.com") { correos.push(JSON.parse(op.body)); return contesta(200, { id: "re_1" }); }
  if (u.pathname === "/auth/v1/user") return quienEntra ? contesta(200, { app_metadata: { usuario_id: quienEntra } }) : contesta(401, {});
  if (u.pathname.startsWith("/storage/v1/object/task-files/")) {
    papeles.push(decodeURIComponent(u.pathname.slice("/storage/v1/object/task-files/".length)));
    return { ok: !sinPapel, status: sinPapel ? 404 : 200, arrayBuffer: async () => new TextEncoder().encode("%PDF inventado").buffer, json: async () => ({}), text: async () => "" };
  }
  let filas = tablas[u.pathname.replace("/rest/v1/", "")] || [];
  for (const [k, v] of u.searchParams) {
    if (k === "select") continue;
    // Solo el «or» del turno del comprobante: sin estado o con uno que falló.
    if (k === "or") { filas = filas.filter(f => !f.correo_estado || f.correo_estado === "fallo"); continue; }
    if (v.startsWith("eq.")) filas = filas.filter(f => f[k] === undefined || String(f[k]) === v.slice(3));
    else if (v.startsWith("in.(")) { const s = v.slice(4, -1).split(","); filas = filas.filter(f => s.includes(String(f[k]))); }
  }
  if (op.method === "PATCH") filas.forEach(f => Object.assign(f, JSON.parse(op.body)));
  return contesta(200, filas.map(f => ({ ...f })));
};
let papeles = [], sinPapel = false;
async function pedir(body, quien = 2) {
  quienEntra = quien;
  const res = { status(c) { this.codigo = c; return this; }, json(d) { this.cuerpo = d; return this; } };
  await avisoDeOficina({ method: "POST", headers: { authorization: "Bearer x" }, body }, res);
  return res;
}

test("lo pedido le llega al Director, y a nadie más", async () => {
  base();
  const r = await pedir({ que: "gasto", id: 7 });
  assert.equal(r.cuerpo.ok, true);
  assert.deepEqual(correos[0].to, ["direccion@prueba.invalid"]);
  assert.match(correos[0].subject, /^Para aprobar: Arriendo de .* · \$500,00$/);
  assert.match(correos[0].html, /Arriendo de &lt;enero&gt;/, "lo escrito no puede meter código en el correo");
});

test("lo aprobado le llega a quien paga, con el lugar de donde se paga", async () => {
  base();
  Object.assign(tablas.oficina_gastos[0], { estado: "aprobado", aprobado_nombre: "Directora de Prueba", origen: [{ cuenta_id: 1, monto: 300 }, { lead_id: 28, monto: 200 }] });
  await pedir({ que: "gasto", id: 7 }, 1);
  assert.deepEqual(correos[0].to.sort(), ["admin@prueba.invalid", "extra@prueba.invalid"]);
  assert.match(correos[0].html, /Cuenta de Prueba \$300,00 y Obra Norte \$200,00/);
});

test("lo devuelto vuelve a quien lo pidió, con la nota", async () => {
  base();
  Object.assign(tablas.oficina_gastos[0], { estado: "devuelto", devuelto_nota: "Falta la factura" });
  await pedir({ que: "gasto", id: 7 }, 1);
  assert.deepEqual(correos[0].to, ["admin@prueba.invalid"]);
  assert.match(correos[0].html, /Falta la factura/);
  // Un rol devuelto es uno en borrador con nota; uno que solo se volvió a abrir no avisa.
  Object.assign(tablas.oficina_roles[0], { estado: "borrador", nota: "Revisar el reparto" });
  await pedir({ que: "rol", id: 9 }, 1);
  assert.match(correos[1].html, /Revisar el reparto/);
  tablas.oficina_roles[0].nota = null;
  assert.equal((await pedir({ que: "rol", id: 9 }, 1)).cuerpo.nada, true);
  assert.equal(correos.length, 2);
});

test("EL CORREO DE LOS SUELDOS NO DICE CUÁNTO GANA NADIE", async () => {
  base();
  await pedir({ que: "rol", id: 9 });
  const { subject, html } = correos[0];
  assert.equal(subject, "Para aprobar: Sueldos de diciembre de 2026 · $2.000,00");
  assert.doesNotMatch(html, /Persona (Uno|Dos)|1\.234|766/);
  assert.match(html, />2</, "cuántas personas, sí");
});

test("LOS PENDIENTES no se cuentan: el correo dice cuántos quedan, y al aprobar uno habla solo de ese", async () => {
  base();
  tablas.oficina_rol_lineas.push({ rol_id: 9, nombre: "Persona Tres", monto: 500, origen: [], pendiente: true });
  await pedir({ que: "rol", id: 9 });
  assert.equal(correos[0].subject, "Para aprobar: Sueldos de diciembre de 2026 · $2.000,00");
  assert.match(correos[0].html, /1 queda para una segunda aprobación/);

  // El rol ya aprobado y pagado; el Director aprueba al que estaba pendiente.
  base();
  tablas.oficina_roles[0] = { ...tablas.oficina_roles[0], estado: "aprobado", aprobado_nombre: "Directora de Prueba" };
  tablas.oficina_rol_lineas = tablas.oficina_rol_lineas.map(l => ({ ...l, pago_id: 3 }));
  tablas.oficina_rol_lineas.push({ rol_id: 9, nombre: "Persona Tres", monto: 500, origen: [{ cuenta_id: 1, monto: 500 }], pendiente: false });
  await pedir({ que: "rol", id: 9 }, 1);
  assert.equal(correos[0].subject, "Aprobado, para pagar: Sueldos de diciembre de 2026 · $500,00");
  assert.doesNotMatch(correos[0].html, /Pendientes/);
});

function conComprobantes() {
  base();
  papeles = []; sinPapel = false;
  tablas.oficina_empleados = [{ id: 11, nombre: "Persona Uno Inventada", email: " Uno@Prueba.invalid " }, { id: 12, nombre: "Persona Dos", email: "" }];
  tablas.oficina_pagos = [{ id: 3, fecha: "2026-12-30" }];
  tablas.oficina_rol_lineas = [
    { id: 21, rol_id: 9, empleado_id: 11, nombre: "Persona Uno Inventada", monto: 1234, pago_id: 3, comprobante_url: "oficina/sueldos/1-uno.pdf", comprobante_nombre: "uno.pdf", correo_estado: null },
    { id: 22, rol_id: 9, empleado_id: 12, nombre: "Persona Dos", monto: 766, pago_id: 3, comprobante_url: "oficina/sueldos/2-dos.pdf", comprobante_nombre: "dos.pdf", correo_estado: null },
    { id: 23, rol_id: 9, empleado_id: 11, nombre: "Persona Uno Inventada", monto: 5, pago_id: null, comprobante_url: null },
  ];
}

test("EL COMPROBANTE DE UN SUELDO le llega solo a esa persona, con su mes y su monto, y una sola vez", async () => {
  conComprobantes();
  let r = await pedir({ que: "comprobante", id: 21 });
  assert.deepEqual(r.cuerpo, { ok: true, correo: "uno@prueba.invalid" });
  const c = correos[0];
  assert.deepEqual(c.to, ["uno@prueba.invalid"], "solo a esa persona");
  assert.equal(c.subject, "Comprobante de su sueldo de diciembre de 2026");
  assert.match(c.html, /Hola, Persona:/);
  assert.match(c.html, /\$1\.234,00/);
  assert.match(c.html, /30 de diciembre de 2026/);
  assert.doesNotMatch(c.html, /Persona Dos|766/, "nada del sueldo de otro");
  assert.deepEqual(c.attachments.map(a => a.filename), ["uno.pdf"]);
  assert.deepEqual(papeles, ["oficina/sueldos/1-uno.pdf"], "el papel de ese sueldo, leído de la base");
  assert.deepEqual(c.reply_to, ["admin@prueba.invalid"], "la respuesta le llega a quien lo subió");
  assert.equal(tablas.oficina_rol_lineas[0].correo_estado, "enviado");

  r = await pedir({ que: "comprobante", id: 21 });
  assert.equal(r.cuerpo.yaEnviado, true);
  assert.equal(correos.length, 1, "un segundo toque no lo manda otra vez");
});

test("EL COMPROBANTE: sin correo, sin pagar o sin papel no sale nada; si falló, se puede repetir", async () => {
  conComprobantes();
  assert.equal((await pedir({ que: "comprobante", id: 22 })).cuerpo.sinCorreo, true);
  assert.match((await pedir({ que: "comprobante", id: 23 })).cuerpo.error, /todavía no está pagado/);
  assert.equal((await pedir({ que: "comprobante", id: 21 }, 3)).codigo, 403, "quien no entra a Oficina, no");
  sinPapel = true;
  const r = await pedir({ que: "comprobante", id: 21 });
  assert.equal(r.cuerpo.ok, false);
  assert.match(r.cuerpo.error, /no se pudo abrir el comprobante/);
  assert.equal(tablas.oficina_rol_lineas[0].correo_estado, "fallo");
  assert.equal(correos.length, 0, "sin el papel no se manda un correo que dice que va adjunto");
  sinPapel = false;
  assert.equal((await pedir({ que: "comprobante", id: 21 })).cuerpo.ok, true, "falló, y se repite");
  assert.equal(correos.length, 1);
});

test("EL CORREO DEL SUELDO, sin red: sin nombre saluda igual, y escapa lo que viene de la base", () => {
  const { asunto, html } = correoDelSueldo({ nombre: "", mes: "2027-01-01", monto: 950.5, quien: { nombre: "<Admin>" } });
  assert.equal(asunto, "Comprobante de su sueldo de enero de 2027");
  assert.match(html, /Buen día:/);
  assert.match(html, /\$950,50/);
  assert.doesNotMatch(html, /<Admin>/);
});

test("quien no entra a Oficina no puede disparar nada, y sin sesión tampoco", async () => {
  base();
  assert.equal((await pedir({ que: "gasto", id: 7 }, 3)).codigo, 403);
  assert.equal((await pedir({ que: "gasto", id: 7 }, 4)).codigo, 403);
  assert.equal((await pedir({ que: "gasto", id: 7 }, null)).codigo, 401);
  assert.equal((await pedir({ que: "otra cosa", id: 7 })).codigo, 400);
  assert.equal(correos.length, 0);
});

test("al que lo hizo no se le escribe", async () => {
  base();
  // El Director carga un gasto propio y lo pide: no se avisa a sí mismo.
  const r = await pedir({ que: "gasto", id: 7 }, 1);
  assert.equal(r.cuerpo.sinDestino, true);
  assert.equal(correos.length, 0);
});

test("entra a Oficina: lo de la persona manda sobre su cargo, y el Director siempre", () => {
  const u = (rol, id = 8) => ({ id, rol, activo: true });
  assert.equal(entraAOficina({ usuario: u("owner") }), true);
  assert.equal(entraAOficina({ usuario: u("assistant") }), true);
  assert.equal(entraAOficina({ usuario: u("residente") }), false);
  assert.equal(entraAOficina({ usuario: u("assistant"), delRol: [{ rol: "assistant", activo: false }] }), false);
  assert.equal(entraAOficina({ usuario: u("assistant"), delRol: [{ rol: "assistant", activo: false }], propios: [{ usuario_id: 8, activo: true }] }), true);
  assert.equal(entraAOficina({ usuario: { ...u("owner"), activo: false } }), false);
  assert.equal(momentoDe({ que: "gasto", fila: { estado: "pagado" } }), null);
  assert.match(correoDeOficina({ que: "gasto", momento: "devuelto", fila: { monto: 1 } }).html, /hay que revisarlo/);
});

test("el aviso entra por la misma puerta, sin sumar otra función", () => {
  const aviso = readFileSync(new URL("../api/aviso.js", import.meta.url), "utf8");
  assert.match(aviso, /import oficina from "\.\/_aviso-oficina\.js"/);
  assert.match(aviso, /const AVISOS = \{[^}]*\boficina\b/);
});
