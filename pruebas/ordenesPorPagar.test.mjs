// Lo «por pagar» de una orden de compra suma en Proveedores aunque le falte el
// documento (Hernán, 3/12/2026: «si está por pagar sí debe sumar en el
// control, así no tenga un doc, sabiendo que falta el doc»).
//
//   node --test pruebas/
//
// Todos los nombres y los números son inventados.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ordenesPorPagarSinDocumento, conOrdenesPorPagar, claveDeLaOrden, FALTA_DE_LA_ORDEN } from "../src/modules/controlObra/ordenesPorPagar.js";
import { cuentasPorProveedor, totalesPorPagar } from "../src/modules/controlObra/cuentasProveedor.js";
import { proveedoresDeTodo, totalesDeTodo } from "../src/modules/controlObra/proveedoresGlobal.js";
import { enQueEsta, pagadoDeLasOrdenes } from "../src/modules/compras/enQueEsta.js";

const orden = (id, extra) => ({ id, lead_id: 15, estado: "recibida", descripcion: `Compra de prueba ${id}`, proveedor: "Ferretería de Prueba",
  monto: 1000, monto_estimado: null, proforma_id: null, factura_id: null, pagado_at: null, pagado_monto: null, ...extra });
const doc = (id, extra) => ({ id, obra_id: 9, clase: "factura", total: 1000, ruc: "1790000000001", razon_social: "FERRETERIA DE PRUEBA S.A.",
  facturada_con_id: null, anulada_at: null, fecha: "2026-11-20", ...extra });

const de = (solicitudes, facturas = [], pagos = [], adjuntos = []) => ordenesPorPagarSinDocumento({ solicitudes, adjuntos, facturas, pagos });

test("con su factura cargada no se suma nada: esa deuda ya la cuenta el documento", () => {
  const s = [orden(1, { factura_id: 70 })];
  assert.deepEqual(de(s, [doc(70)], []), [], "sin pagar: la factura entera ya está en por pagar");
  assert.deepEqual(de(s, [doc(70)], [{ factura_id: 70, monto: 400 }]), [], "pagada en parte: el saldo es el de la factura");
  assert.deepEqual(de(s, [doc(70, { clase: "recibo" })], []), []);
  assert.deepEqual(de(s, [doc(70, { clase: "nota_venta" })], []), []);
});

test("con solo el anticipo, pagado: se suma el resto de la compra, y dice que falta la factura", () => {
  const r = de([orden(2, { factura_id: 71 })], [doc(71, { clase: "anticipo", total: 300 })], [{ factura_id: 71, monto: 300 }]);
  assert.equal(r.length, 1);
  assert.equal(r[0].monto, 700);
  assert.equal(r[0].compra, 1000);
  assert.equal(r[0].pagado, 300);
  assert.equal(r[0].motivo, "anticipo");
  assert.equal(r[0].falta, "tiene solo el anticipo: falta la factura");
  // Va a la cuenta del proveedor del anticipo, por su RUC.
  assert.equal(r[0].ruc, "1790000000001");
  assert.equal(r[0].obraId, 9);
});

test("con solo el anticipo, sin pagar: el anticipo ya lo cuenta Proveedores; acá va solo lo que falta por encima", () => {
  const facturas = [doc(71, { clase: "anticipo", total: 300 })];
  const r = de([orden(2, { factura_id: 71 })], facturas, []);
  assert.equal(r[0].monto, 700, "1000 de la compra menos los 300 que ya figuran por el anticipo");
  // Las dos cosas juntas son la compra entera, ni más ni menos.
  const cuentas = conOrdenesPorPagar(cuentasPorProveedor(facturas, []), r);
  assert.equal(totalesPorPagar(cuentas).saldo, 1000);
});

test("un anticipo pagado a medias: lo que falta del anticipo más lo que falta por encima suman el saldo de la orden", () => {
  const facturas = [doc(71, { clase: "anticipo", total: 300 })], pagos = [{ factura_id: 71, monto: 100 }];
  const r = de([orden(2, { factura_id: 71 })], facturas, pagos);
  assert.equal(r[0].monto, 700);
  assert.equal(totalesPorPagar(conOrdenesPorPagar(cuentasPorProveedor(facturas, pagos), r)).saldo, 900, "1000 de la compra menos los 100 pagados");
});

test("comprada y sin ningún documento en el control: se suma lo que se debe, y dice que falta cargarlo", () => {
  const sinPago = de([orden(3, { estado: "comprada" })]);
  assert.equal(sinPago[0].monto, 1000);
  assert.equal(sinPago[0].motivo, "sin_documento");
  assert.equal(sinPago[0].falta, FALTA_DE_LA_ORDEN.sin_documento);
  assert.equal(sinPago[0].proveedor, "Ferretería de Prueba");
  // Con un pago anotado en el pedido, lo que falta.
  assert.equal(de([orden(3, { pagado_at: "2026-11-21", pagado_monto: 250 })])[0].monto, 750);
});

test("lo que no se debe no se suma", () => {
  assert.deepEqual(de([orden(4, { estado: "aprobada" })]), [], "aprobada y sin comprar: no le debe nada a nadie");
  assert.deepEqual(de([orden(4, { estado: "pendiente_aprobacion" })]), []);
  assert.deepEqual(de([orden(4, { estado: "anulada" })]), []);
  assert.deepEqual(de([orden(4, { lead_id: null })]), [], "un gasto de oficina no es de ninguna obra");
  assert.deepEqual(de([orden(4, { pagado_at: "2026-11-21", pagado_monto: 1000 })]), [], "pagada entera");
  assert.deepEqual(de([orden(4, { pagado_at: "2026-11-21" })]), [], "«se pagó» sin monto: vale la palabra del pedido");
  assert.deepEqual(de([orden(4, { monto: null })]), [], "sin un monto cierto no se inventa cuánto se debe");
  assert.deepEqual(de(null), []);
});

test("el anticipo que ya tiene su factura no se suma: la deuda la cuenta la factura", () => {
  const facturas = [doc(71, { clase: "anticipo", total: 300, facturada_con_id: 80 }), doc(80, { total: 1000 })];
  assert.deepEqual(de([orden(5, { factura_id: 71 })], facturas, [{ factura_id: 71, monto: 300 }]), []);
});

test("si su documento está anulado, es como no tenerlo", () => {
  const r = de([orden(6, { factura_id: 72 })], [doc(72, { anulada_at: "2026-11-25" })], [{ factura_id: 72, monto: 1000 }]);
  assert.equal(r.length, 1);
  assert.equal(r[0].motivo, "sin_documento");
  assert.equal(r[0].monto, 1000);
});

test("el monto es el de la cotización cuando el pedido no tiene uno acordado", () => {
  const r = de([orden(7, { monto: null })], [], [], [{ id: 1, solicitud_id: 7, tipo: "cotizacion", monto: 480 }]);
  assert.equal(r[0].compra, 480);
  assert.equal(r[0].monto, 480);
});

test("es la misma plata que la orden dice que falta pagar en la lista", () => {
  const solicitudes = [orden(2, { factura_id: 71, pagado_at: "2026-11-21", pagado_monto: 300 })];
  const facturas = [doc(71, { clase: "anticipo", total: 300 })], pagos = [{ factura_id: 71, monto: 300 }];
  const lista = enQueEsta({ estado: "recibida", base: 1000, ...pagadoDeLasOrdenes(solicitudes, facturas, pagos)[2], marcada: true });
  assert.equal(lista.titulo, "Por pagar el saldo");
  assert.equal(de(solicitudes, facturas, pagos)[0].monto, 700);
});

// ── en las cuentas de los proveedores ───────────────────────────────────────

const FACTURAS = [
  doc(70, { total: 500 }),                                                 // una factura de otra compra, sin pagar
  doc(71, { clase: "anticipo", total: 300 }),                               // el anticipo de la orden 2, pagado
  doc(90, { total: 200, ruc: "1790000000002", razon_social: "Pinturas de Prueba" }),
];
const PAGOS = [{ factura_id: 71, monto: 300 }];
const ORDENES = [
  orden(2, { factura_id: 71 }),                                             // falta el resto: 700
  orden(3, { estado: "comprada", proveedor: "pinturas de prueba", monto: 150 }),   // sin documento, mismo proveedor por nombre
  orden(8, { estado: "comprada", proveedor: "Vidriería de Prueba", monto: 90 }),   // sin documento, proveedor nuevo
];

test("en la obra: suma a «por pagar» y a lo que se le debe a cada proveedor, y no toca lo facturado", () => {
  const antes = cuentasPorProveedor(FACTURAS, PAGOS);
  const sinDoc = de(ORDENES, FACTURAS, PAGOS);
  assert.deepEqual(sinDoc.map(o => [o.id, o.monto]), [[2, 700], [3, 150], [8, 90]]);
  const cuentas = conOrdenesPorPagar(antes, sinDoc);
  const t0 = totalesPorPagar(antes), t1 = totalesPorPagar(cuentas);
  assert.equal(t1.saldo, t0.saldo + 940);
  assert.equal(t1.facturado, t0.facturado, "no hay factura: no es facturado");
  assert.equal(t1.pagado, t0.pagado);
  // La orden con anticipo va a la cuenta de su RUC.
  const ferreteria = cuentas.find(c => c.clave === "1790000000001");
  assert.equal(ferreteria.sinDocumento, 700);
  assert.equal(ferreteria.saldo, 500 + 700);
  assert.deepEqual(ferreteria.ordenes.map(o => o.id), [2]);
  // La que solo tiene el nombre encuentra la cuenta de ese proveedor, aunque esté por RUC y escrito distinto.
  const pinturas = cuentas.find(c => c.clave === "1790000000002");
  assert.equal(pinturas.sinDocumento, 150);
  assert.equal(pinturas.saldo, 350);
  // Y el proveedor que no tenía ningún documento abre su cuenta.
  const vidrieria = cuentas.find(c => c.nombre === "Vidriería de Prueba");
  assert.equal(vidrieria.clave, claveDeLaOrden({ proveedor: "Vidriería de Prueba" }));
  assert.equal(vidrieria.saldo, 90);
  assert.equal(cuentas.length, antes.length + 1);
  // Las cuentas de antes no se tocan: se devuelven copias.
  assert.equal(antes.find(c => c.clave === "1790000000001").saldo, 500);
});

test("en todos los proyectos: el mismo total", () => {
  const sinDoc = de(ORDENES, FACTURAS, PAGOS);
  const antes = proveedoresDeTodo(FACTURAS, PAGOS, () => "Obra de prueba");
  const cuentas = conOrdenesPorPagar(antes, sinDoc,
    (clave, o) => ({ clave, ruc: "", nombre: o.proveedor, comprado: 0, pagado: 0, saldo: 0, credito: 0, documentos: 0, obras: [] }));
  assert.equal(totalesDeTodo(cuentas).saldo, totalesDeTodo(antes).saldo + 940);
  assert.equal(totalesDeTodo(cuentas).comprado, totalesDeTodo(antes).comprado);
  // Y es el mismo «por pagar» que da la vista de la obra con los mismos datos.
  assert.equal(totalesDeTodo(cuentas).saldo, totalesPorPagar(conOrdenesPorPagar(cuentasPorProveedor(FACTURAS, PAGOS), sinDoc)).saldo);
});

test("sin órdenes que sumar, las cuentas quedan iguales, con la lista vacía", () => {
  const antes = cuentasPorProveedor(FACTURAS, PAGOS);
  const cuentas = conOrdenesPorPagar(antes, []);
  assert.deepEqual(cuentas.map(c => [c.clave, c.saldo, c.sinDocumento, c.ordenes.length]), antes.map(c => [c.clave, c.saldo, 0, 0]));
});

test("la pestaña Proveedores de la obra lo suma y lo dice; la de todas las obras lo toma de la base (225)", () => {
  const codigo = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
  const obra = codigo("../src/modules/controlObra/PanelProveedores.jsx");
  assert.match(obra, /conOrdenesPorPagar\(cuentasPorProveedor\(facturas, pagos\), ordenesSinDocumento\)/);
  assert.match(obra, /ÓRDENES DE COMPRA POR PAGAR SIN SU DOCUMENTO/);
  assert.match(codigo("../src/modules/controlObra/VistaObra.jsx"), /<PanelProveedores obra=\{obra\} facturas=\{facturas\} solicitudes=\{solicitudes\} adjuntos=\{adjuntos\}/);
  const todo = codigo("../src/modules/controlObra/ProveedoresDeTodo.jsx");
  // Desde el 15/12/2026 la de todas las obras no suma nada: la deuda, orden por orden, la saca la base.
  assert.match(todo, /deudaDeLaBase\(ids\)/);
  assert.match(codigo("../src/modules/controlObra/deudaDeLaBase.js"), /supabase\.rpc\("deuda_con_proveedores", \{ p_obras: ids \}\)/);
  assert.match(todo, /deudaPorProveedor\(deLaObra\(filas, obra\)\)/);
  assert.doesNotMatch(todo, /ordenesPorPagarSinDocumento/);
});
