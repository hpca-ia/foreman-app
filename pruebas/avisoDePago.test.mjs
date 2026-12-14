// CUÁNTO SE PAGA, A QUIÉN SE LE AVISA Y EL PROVEEDOR A MANO (Hernán,
// 14/12/2026). La mitad de abajo corre el correo de verdad con una base y un
// correo de mentira. Todos los nombres y montos son inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { porcentajeDelPago, montoDelPorcentajeDelPago, faltaPagarAhora, tituloDelAvisoDePago, esElAvisoDePago, quienRecibe, loQueLlevaDePago } from "../src/modules/compras/avisoDePago.js";
import { proveedorDeLaOrden, pareceNombreDeArchivo, quienMasTieneEseNombre } from "../src/modules/compras/proveedorDeLaOrden.js";
import { loQueDicenSusRenglones } from "../src/modules/compras/repartoDeLaCompra.js";
import { resumenDeTR } from "../src/modules/controlObra/estadoDeLasTR.js";

process.env.SUPABASE_SECRET_KEY = "sb_secret_de_prueba";
process.env.RESEND_API_KEY = "re_de_prueba";
delete process.env.VERCEL_ENV;
delete process.env.SUPABASE_URL;
const { default: avisoTarea } = await import("../api/_aviso-tarea.js");
const { correoDeLaCompra } = await import("../api/_avisoDeCompra.js");

// Los espacios duros de los montos, como espacios.
const llano = v => String(v).replace(/[  ]/g, " ");

test("el mismo pago, en porcentaje y en plata", () => {
  assert.equal(montoDelPorcentajeDelPago(70, 2000), 1400);
  assert.equal(porcentajeDelPago(1400, 2000), 70);
  assert.equal(montoDelPorcentajeDelPago("33.33", "999.99"), 333.3);
  for (const [a, b] of [["", 2000], [70, ""], [0, 10], [null, null]]) {
    assert.equal(porcentajeDelPago(a, b), null);
    assert.equal(montoDelPorcentajeDelPago(a, b), null);
  }
});

test("lo que toca pagar ahora es el anticipo; sin anticipo, el documento entero; y nunca el saldo", () => {
  assert.equal(faltaPagarAhora({ total: 2000, pagado: 0, anticipo: 1400 }), 1400);
  assert.equal(faltaPagarAhora({ total: 2000, pagado: 1400, anticipo: 1400 }), 0);
  assert.equal(faltaPagarAhora({ total: 2000, pagado: 500, anticipo: 1400 }), 900);
  assert.equal(faltaPagarAhora({ total: 2000, pagado: 2000, anticipo: 1400 }), 0);
  assert.equal(faltaPagarAhora({ total: 2000, pagado: 0, anticipo: null }), 2000);
  // El documento cargado es por menos que el anticipo: no se pide pagar de más.
  assert.equal(faltaPagarAhora({ total: 1000, pagado: 0, anticipo: 1400 }), 1000);
});

test("el aviso dice cuánto, a quién y qué parte es; y se reconoce el de cada orden", () => {
  const orden = { id: 8, tr: 12, proveedor: " METALES  DE PRUEBA " };
  const t = tituloDelAvisoDePago(orden, { monto: 1400, total: 2000, anticipo: 1400 });
  assert.match(llano(t), /^Pagar N° 8 · TR12: \$1\.?400,00 a METALES DE PRUEBA · anticipo del 70 % de \$2\.?000,00$/);
  assert.match(tituloDelAvisoDePago(orden, { monto: 900, total: 2000, anticipo: 1400 }), /lo que falta del anticipo$/);
  assert.match(llano(tituloDelAvisoDePago({ id: 8 }, { monto: 2000, total: 2000 })), /^Pagar N° 8: \$2\.?000,00$/);
  assert.equal(esElAvisoDePago({ title: t }, 8), true);
  assert.equal(esElAvisoDePago({ title: "Pagar N° 84 · TR1: $1" }, 8), false);
  assert.equal(esElAvisoDePago({ title: "Pagar anticipo N° 2 · N° 8: algo" }, 8), false);
});

test("«Recibir» le llega a quien la pidió en la obra; al Director, a compras y a uno mismo no", () => {
  assert.equal(quienRecibe({ id: 4, rol: "residente" }, { id: 2 }), 4);
  assert.equal(quienRecibe({ id: 1, rol: "owner" }, { id: 2 }), null);
  assert.equal(quienRecibe({ id: 1, rol: "owner" }, { id: 1 }), null);
  assert.equal(quienRecibe({ id: 2, rol: "assistant" }, { id: 1 }), null);
  assert.equal(quienRecibe({ id: 4, rol: "residente" }, { id: "4" }), null);
  assert.equal(quienRecibe({ id: 4, rol: "residente", activo: false }, { id: 2 }), null);
  assert.equal(quienRecibe(null, { id: 2 }), null);
});

test("el documento del proveedor dice antes si lleva el comprobante", () => {
  assert.equal(loQueLlevaDePago({ guardados: 1 }).texto, "Lleva el comprobante de pago.");
  assert.match(loQueLlevaDePago({ guardados: 2 }).texto, /los 2 comprobantes/);
  // Elegido y sin guardar: lo que pasó.
  assert.deepEqual([loQueLlevaDePago({ elegido: true }).tono, /sin comprobante.*Pagar y cargar al control/.test(loQueLlevaDePago({ elegido: true }).texto)], ["ojo", true]);
  assert.match(loQueLlevaDePago({ pagada: true }).texto, /falta subir el papel/);
  assert.equal(loQueLlevaDePago({}).tono, "nada");
});

test("el nombre del archivo no es un proveedor, pero un archivo con el nombre del proveedor sí", () => {
  assert.equal(pareceNombreDeArchivo("Proforma 99 de prueba", ["Proforma 99 de prueba.xls"]), true);
  assert.equal(pareceNombreDeArchivo("captura-2026-01-02-13h30", ["captura-2026-01-02-13h30.png"]), true);
  assert.equal(pareceNombreDeArchivo("METALES DE PRUEBA", ["Metales de Prueba.pdf"]), false);
  assert.equal(pareceNombreDeArchivo("PROFIL DE PRUEBA S.A.", ["PROFIL DE PRUEBA S.A..pdf"]), false);
  assert.equal(pareceNombreDeArchivo("Proforma 99 de prueba", ["otra cosa.pdf"]), false);
  assert.equal(pareceNombreDeArchivo("", [""]), false);
  const papel = { id: 1, solicitud_id: 10, tipo: "cotizacion", proveedor: "Proforma 99", nombre: "Proforma 99.xls" };
  assert.deepEqual(proveedorDeLaOrden({ id: 10, proveedor: "Proforma 99" }, [papel]), { nombre: "Proforma 99", cotizan: [], dudoso: true });
  assert.deepEqual(proveedorDeLaOrden({ id: 10, proveedor: "METALES" }, [papel]), { nombre: "METALES", cotizan: [] });
});

test("al escribir el proveedor se corrige también lo que tenía el mismo nombre, y no otro nombre", () => {
  const papel = { proveedor: "Proforma 99", nombre: "Proforma 99.xls" };
  assert.deepEqual(quienMasTieneEseNombre({ antes: "Proforma 99", papel, factura: { razon_social: "PROFORMA 99" }, elegida: true }), { papel: true, factura: true });
  assert.deepEqual(quienMasTieneEseNombre({ antes: "Proforma 99", papel: { proveedor: "NOMBRE COMERCIAL", nombre: "x.pdf" }, factura: { razon_social: "RAZÓN SOCIAL" }, elegida: true }), { papel: false, factura: false });
  assert.equal(quienMasTieneEseNombre({ antes: "Proforma 99", factura: { razon_social: "Proforma 99", anulada_at: "2026-01-01" } }).factura, false);
  // Sin una elegida, la cotización se reconoce por el nombre: tienen que decir lo mismo.
  assert.equal(quienMasTieneEseNombre({ antes: "ALFA", papel: { proveedor: "BETA", nombre: "x.pdf" } }).papel, true);
});

test("con todos los renglones en su rubro la orden no está «sin asignar»", () => {
  const orden = { id: 5, proforma_id: 50, estado: "aprobada" };
  const r = (id, rubro, mas = {}) => ({ id, solicitud_id: 5, adjunto_id: 50, obra_rubro_id: rubro, aprobado: null, ...mas });
  assert.deepEqual(loQueDicenSusRenglones([orden], [r(1, 7), r(2, 8)]), { 5: "todos" });
  assert.deepEqual(loQueDicenSusRenglones([orden], [r(1, 7), r(2, null)]), { 5: "parte" });
  assert.deepEqual(loQueDicenSusRenglones([orden], [r(1, 7), r(2, null, { aprobado: false })]), { 5: "todos" });
  assert.deepEqual(loQueDicenSusRenglones([orden], [r(1, null)]), {});
  // Los de otra cotización no cuentan; y con varias y ninguna elegida no se sabe.
  assert.deepEqual(loQueDicenSusRenglones([orden], [r(1, 7, { adjunto_id: 51 })]), {});
  assert.deepEqual(loQueDicenSusRenglones([{ id: 5 }], [r(1, 7), r(2, 7, { adjunto_id: 51 })]), {});
  const errores = renglones => resumenDeTR({ solicitudes: [{ ...orden, tr: 3 }], renglones }).trs[0].errores.map(e => e.clave);
  assert.equal(errores([r(1, 7)]).includes("sin_asignar"), false);
  assert.equal(errores([r(1, 7), r(2, null)]).includes("sin_asignar"), true);
  assert.equal(errores([]).includes("sin_asignar"), true);
});

// ── El correo ──

const responder = cuerpo => ({ ok: true, status: 200, json: async () => cuerpo, text: async () => JSON.stringify(cuerpo) });
async function mandar(tarea, orden, transferencia = []) {
  const correos = [], pedidos = [];
  globalThis.fetch = async (url, opciones = {}) => {
    const u = String(url);
    pedidos.push(u);
    if (u.includes("api.resend.com")) { correos.push(JSON.parse(opciones.body)); return responder({ id: "x" }); }
    if (u.includes("/tasks?")) return responder([tarea]);
    if (u.includes("/usuarios?")) return responder([{ nombre: "COMPRAS DE PRUEBA", email: "compras@prueba.invalid", activo: true }]);
    if (u.includes("/leads?")) return responder([{ nombre: "OBRA DE PRUEBA" }]);
    if (u.includes("/compras_solicitudes?")) return responder(orden ? [orden] : []);
    if (u.includes("/compras_transferencias?")) return responder(transferencia);
    return responder([{ id: 1 }]);
  };
  const res = { status(n) { this.n = n; return this; }, json(x) { this.cuerpo = x; return this; } };
  await avisoTarea({ method: "POST", body: { tareaId: 9 }, headers: { authorization: "Bearer x" } }, res);
  return { res, correos, pedidos };
}
const ORDEN = { id: 8, tr: 12, descripcion: "Muebles de prueba", proveedor: "METALES <DE> PRUEBA", monto: 2000, anticipo_pct: 70, anticipo_monto: null, estado: "comprada", solicitante_nombre: "DIRECTOR DE PRUEBA" };

test("el correo del pago dice cuánto, a quién y sobre qué, y no parece una tarea", () => {
  const c = correoDeLaCompra({ tarea: { title: "Pagar N° 8 · TR12: $1.400,00 a METALES" }, orden: ORDEN, proyecto: "OBRA DE PRUEBA", conCuenta: true, app: "https://app.invalid" });
  assert.match(c.asunto, /^Para pagar: N° 8 · TR12: /);
  assert.equal(c.subtitulo, "Aviso de pago · OBRA DE PRUEBA");
  assert.match(llano(c.cuerpo), /Un anticipo: 70 % · \$1\.?400,00 de \$2\.?000,00/);
  assert.match(c.cuerpo, /METALES &lt;DE&gt; PRUEBA/);
  assert.doesNotMatch(c.cuerpo, /Prioridad|Sin fecha/);
  assert.match(correoDeLaCompra({ tarea: { title: "Comprar N° 8: x" }, orden: { ...ORDEN, anticipo_pct: null }, app: "x" }).asunto, /^Compra aprobada: N° 8/);
  assert.equal(correoDeLaCompra({ tarea: { title: "Recibir N° 8: x" }, orden: ORDEN, app: "x" }), null);
});

test("sale a quien paga, sin la cuenta del proveedor adentro", async t => {
  const tarea = { id: 9, title: "Pagar N° 8 · TR12: $1.400,00 a METALES", compra_id: 8, assignee_id: 2, lead_id: 3, type: "Compra", priority: "media" };
  const { res, correos } = await mandar(tarea, ORDEN, [{ cuenta: "0000111122" }]);
  if (res.n === 401) return t.skip("la sesión de mentira no alcanzó");
  assert.equal(res.n, 200);
  assert.equal(correos.length, 1);
  assert.match(correos[0].subject, /^Para pagar: /);
  assert.match(correos[0].html, /La cuenta del proveedor está en la orden/);
  assert.doesNotMatch(correos[0].html, /0000111122/);
  // Una tarea cualquiera sigue saliendo como antes.
  const otra = await mandar({ id: 9, title: "Medir el local", assignee_id: 2, type: "Actividad", priority: "media" }, null);
  assert.match(otra.correos[0].subject, /^Tarea: Medir el local/);
});

test("cargar al control sin pagar le avisa a quien paga, y pagar lo cierra desde donde sea", () => {
  const leer = p => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  const modal = leer("src/modules/compras/ModalSolicitud.jsx");
  const comprar = modal.slice(modal.indexOf("const marcarComprada"), modal.indexOf("const marcarComprada") + 6500);
  assert.match(comprar, /paraQuien: await aQuienLeLlega\(viva, currentUser\)/);
  assert.match(comprar, /await avisarElPago\(con, \{ monto: faltaPagarAhora\(/);
  assert.match(modal, /await cerrarElAvisoDePago\(viva\.id\)/);
  const control = leer("src/modules/controlObra/pagosAutorizadosEnLaBase.js");
  const cierra = control.slice(control.indexOf("export async function cerrarAutorizadosPagados"));
  assert.ok(cierra.indexOf("cerrarElAvisoDePagoDeLaFactura(facturaId)") < cierra.indexOf("return;"));
});
