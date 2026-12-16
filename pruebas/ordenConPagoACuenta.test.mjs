// Regularizar una orden de compra desde el control.
//
// Hernán, 15/12/2026: «¿Qué conexión hay entre orden de compra y control? ¿Se
// puede regularizar una orden de compra desde el control? ¿En control se ve ese
// gasto y ahí se lo sube y cierra el ciclo de la orden de compra?».
//
// Se podía solo con las órdenes sin ningún documento. Una orden a la que se le
// pagó un anticipo, una proforma o un pago sin papel ya tiene un documento en el
// control; cuando su factura se cargaba ahí, entraba como un gasto aparte y la
// orden seguía esperando su factura. Ahora el control la ofrece, y ESE documento
// pasa a ser la factura, como hace «Llegó la factura» en la orden.
//
// Datos inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pedidoDelDocumento, queHacerConElPedido, ordenesACuentaDelDocumento } from "../src/modules/controlObra/contadoDosVeces.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const codigoDe = ruta => leer(ruta).split("\n").filter(l => !l.trim().startsWith("//")).join("\n");

const orden = (id, mas = {}) => ({ id, estado: "comprada", factura_id: 900 + id, proveedor: null, monto: null,
  monto_estimado: null, proforma_id: null, pagado_at: "2026-12-01", pagado_monto: null, obra_rubro_id: 5, ...mas });
const coti = (id, solicitud_id, monto, proveedor, tipo = "cotizacion") => ({ id, solicitud_id, monto, proveedor, tipo });
const pagoACuenta = (id, mas = {}) => ({ id, clase: "factura", total: 500, razon_social: null, ruc: null, numero_factura: null, pagado: 500, ...mas });

const VIDRIOS = orden(1, { proveedor: "Vidrios Inventados", monto: 1000 });
const MADERAS = orden(2, { proveedor: "Maderas de Prueba" });
const PINTURAS = orden(3, { proveedor: "Pinturas Ficticias", monto: 300 });
const A_CUENTA = [
  { pedido: VIDRIOS, documento: pagoACuenta(901, { razon_social: "Vidrios Inventados" }) },
  { pedido: MADERAS, documento: pagoACuenta(902, { clase: "anticipo", total: 400, pagado: 400, razon_social: "Maderas de Prueba", ruc: "1790000000001" }) },
  { pedido: PINTURAS, documento: pagoACuenta(903, { clase: "proforma", total: 300, pagado: 0, razon_social: "Pinturas Ficticias" }) },
];
const ADJUNTOS = [coti(11, 2, 1200, "Maderas de Prueba"), coti(12, 3, 300, "Pinturas Ficticias")];

test("la factura del mismo proveedor y el mismo monto es de esa orden: queda elegida", () => {
  const s = pedidoDelDocumento({ total: 1000, razon_social: "VIDRIOS INVENTADOS", clase: "factura" },
    { solicitudes: [], adjuntos: ADJUNTOS, aCuenta: A_CUENTA });
  assert.equal(s.seguro?.id, 1);
  assert.equal(s.posibles[0].documento.id, 901);
  assert.deepEqual(queHacerConElPedido(s, undefined), { pedidoId: 1, solo: true, falta: false });
});

test("por el RUC del anticipo, aunque el nombre venga escrito de otra forma; el monto es el de su cotización", () => {
  const x = ordenesACuentaDelDocumento({ total: 1200, razon_social: "MADERAS DE PRUEBA CIA. LTDA.", ruc: "1790000000001", clase: "factura" },
    { aCuenta: A_CUENTA, adjuntos: ADJUNTOS });
  assert.equal(x.length, 1);
  assert.equal(x[0].pedido.id, 2);
  assert.equal(x[0].monto, 1200);
  assert.equal(x[0].seguro, true);
});

test("el mismo proveedor por otro monto: se pregunta antes de guardar, no se elige solo", () => {
  const s = pedidoDelDocumento({ total: 777, razon_social: "Vidrios Inventados", clase: "factura" },
    { solicitudes: [], adjuntos: ADJUNTOS, aCuenta: A_CUENTA });
  assert.equal(s.seguro, null);
  assert.equal(s.posibles.length, 1);
  assert.deepEqual(queHacerConElPedido(s, undefined), { pedidoId: null, solo: false, falta: true });
  // Quien carga contesta, y manda lo que contestó.
  assert.deepEqual(queHacerConElPedido(s, ""), { pedidoId: null, solo: false, falta: false });
  assert.deepEqual(queHacerConElPedido(s, "1"), { pedidoId: "1", solo: false, falta: false });
});

test("solo la cierran la factura, la nota de venta o el recibo: otro anticipo o una proforma no", () => {
  for (const clase of ["anticipo", "proforma", "nota_credito", "pasaje"]) {
    assert.deepEqual(ordenesACuentaDelDocumento({ total: 1000, razon_social: "Vidrios Inventados", clase }, { aCuenta: A_CUENTA }), [], clase);
  }
  assert.equal(ordenesACuentaDelDocumento({ total: 300, razon_social: "Pinturas Ficticias", clase: "recibo" }, { aCuenta: A_CUENTA, adjuntos: ADJUNTOS }).length, 1);
  assert.equal(ordenesACuentaDelDocumento({ total: 300, razon_social: "Pinturas Ficticias", clase: "nota_venta" }, { aCuenta: A_CUENTA, adjuntos: ADJUNTOS }).length, 1);
});

test("de otro proveedor y otro monto, ninguna; y las de siempre siguen igual", () => {
  const s = pedidoDelDocumento({ total: 55, razon_social: "Otro Proveedor Inventado", clase: "factura" },
    { solicitudes: [], adjuntos: ADJUNTOS, aCuenta: A_CUENTA });
  assert.deepEqual(s, { seguro: null, posibles: [] });
  // Sin órdenes a cuenta, la regla de los pedidos sin documento no cambia.
  const sin = orden(7, { estado: "aprobada", factura_id: null, pagado_at: null, proveedor: "Vidrios Inventados" });
  const t = pedidoDelDocumento({ total: 450, razon_social: "Vidrios Inventados", clase: "factura" },
    { solicitudes: [sin], adjuntos: [coti(70, 7, 450, "Vidrios Inventados")] });
  assert.equal(t.seguro?.id, 7);
});

test("dos seguras a la vez, una de cada lista: se pregunta cuál", () => {
  const sin = orden(8, { estado: "aprobada", factura_id: null, pagado_at: null, proveedor: "Vidrios Inventados" });
  const s = pedidoDelDocumento({ total: 1000, razon_social: "Vidrios Inventados", clase: "factura" },
    { solicitudes: [sin], adjuntos: [coti(80, 8, 1000, "Vidrios Inventados")], aCuenta: A_CUENTA });
  assert.equal(s.posibles.filter(x => x.seguro).length, 2);
  assert.equal(s.seguro, null);
  assert.equal(queHacerConElPedido(s, undefined).falta, true);
});

test("el control busca también las órdenes con un pago a cuenta de esa obra", () => {
  const c = codigoDe("../src/modules/compras/compras.js");
  const busca = c.slice(c.indexOf("async function ordenesConPagoACuenta("), c.indexOf("export async function facturaSobreElPagoACuenta("));
  assert.match(busca, /\.not\("factura_id", "is", null\)\.in\("estado", vivas\)/);
  assert.match(busca, /\.eq\("obra_id", obraId\);/, "solo los documentos de esta obra");
  assert.match(busca, /\.filter\(d => !d\.anulada_at && esACuenta\(d\)\)/, "a cuenta: anticipo, proforma o pago sin papel");
});

test("al guardar, el pago a cuenta pasa a ser la factura: no entra otro documento", () => {
  const m = codigoDe("../src/modules/controlObra/ModalFactura.jsx");
  const guardar = m.slice(m.indexOf("async function guardar()"));
  const convertir = guardar.indexOf("} else if (aCuentaElegido) {");
  const insertar = guardar.indexOf('await supabase.from("obra_facturas").insert(payload)');
  assert.ok(convertir > 0 && convertir < insertar, "la orden a cuenta va antes del insert, en otra rama");
  assert.match(guardar, /const r = await facturaSobreElPagoACuenta\(aCuentaElegido\.pedido, payload, finales, currentUser\);/);
  assert.match(m, /<PedidoDelDocumento siempre que="esta factura"\s+pedidos=\{pedidos\} aCuenta=\{aCuenta\}/);

  const c = codigoDe("../src/modules/compras/compras.js");
  const pasa = c.slice(c.indexOf("export async function facturaSobreElPagoACuenta("));
  // Es «Llegó la factura» de la orden: los pagos quedan como abonos, la orden queda con su factura.
  assert.match(pasa, /const r = await facturaAlControl\(solicitud, \{/);
  assert.match(pasa, /await supabase\.from\("obra_facturas"\)\.update\(extra\)\.eq\("id", r\.factura\.id\);/);
  assert.match(pasa, /if \(conPlata\.some\(x => x\.tipo === "capitulo"\)\) \{/);
});
