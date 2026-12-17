// Qué papel es, en la orden de compra (migración 233).
//
// Hernán, 16/12/2026: «Lo que dice "es la factura" es confuso. NOVA debe saber
// que es una cotización y que es una factura o nota de venta».
import { test } from "node:test";
import assert from "node:assert/strict";
import { papelDe, papelLeido, papelAlSubir, esDeVenta, nombreDelPapel, papelConArticulo } from "../src/modules/compras/quePapelEs.js";

test("lo que dice NOVA, en una de las cuatro claves", () => {
  assert.equal(papelLeido({ papel: "cotizacion" }), "cotizacion");
  assert.equal(papelLeido({ papel: "nota_venta" }), "nota_venta");
  assert.equal(papelLeido({ papel: "Nota de venta" }), "nota_venta");
  assert.equal(papelLeido({ papel: "FACTURA" }), "factura");
  assert.equal(papelLeido({ papel: "recibo" }), "recibo");
  assert.equal(papelLeido({ papel: "proforma" }), "cotizacion");
  // Lo que no se entiende: su marca de antes, y si no, cotización.
  assert.equal(papelLeido({ papel: "", es_factura: true }), "factura");
  assert.equal(papelLeido({}), "cotizacion");
});

test("al subir: NOVA manda cuando ve un papel emitido; si no, lo que dijo quien lo subió", () => {
  assert.equal(papelAlSubir({ comoFactura: false, leido: { papel: "nota_venta" } }), "nota_venta");
  assert.equal(papelAlSubir({ comoFactura: false, leido: { papel: "cotizacion" } }), "cotizacion");
  // Subida como factura, NOVA ve más precisión: nota de venta.
  assert.equal(papelAlSubir({ comoFactura: true, leido: { papel: "nota_venta" } }), "nota_venta");
  // Subida como factura y NOVA ve una cotización: queda como la subieron (se avisa).
  assert.equal(papelAlSubir({ comoFactura: true, leido: { papel: "cotizacion" } }), "factura");
  // NOVA no pudo leer: lo que dijo quien la subió.
  assert.equal(papelAlSubir({ comoFactura: false, leido: { error: "sin señal" } }), "cotizacion");
  assert.equal(papelAlSubir({ comoFactura: true, leido: null }), "factura");
});

test("los papeles de antes de la 233 se muestran por su marca", () => {
  assert.equal(papelDe({ es_factura: true }), "factura");
  assert.equal(papelDe({ es_factura: false }), "cotizacion");
  assert.equal(papelDe({ es_factura: true, papel_es: "nota_venta" }), "nota_venta");
  assert.equal(papelDe({ papel_es: "otra cosa" }), "cotizacion");
});

test("nombres y cuáles se pagan", () => {
  assert.equal(nombreDelPapel("nota_venta"), "Nota de venta");
  assert.equal(papelConArticulo("recibo"), "un recibo");
  assert.equal(esDeVenta("cotizacion"), false);
  assert.equal(esDeVenta("factura"), true);
  assert.equal(esDeVenta("nota_venta"), true);
  assert.equal(esDeVenta(undefined), false);
});
