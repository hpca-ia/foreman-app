import { test } from "node:test";
import assert from "node:assert/strict";
import { faltaParaElVisto } from "../src/modules/compras/faltaParaElVisto.js";

// Hernán, 17/12/2026: «Envío a aprobar y sale sin monto y sin información».
// Montos y nombres inventados.

test("la factura subida sin proveedor ni monto: no sale, y se dice qué falta", () => {
  const papeles = [{ tipo: "cotizacion", es_factura: true, proveedor: null, monto: null }];
  assert.equal(faltaParaElVisto(papeles, null),
    "Faltan el monto y el proveedor de la factura. Escribilos en su fila, o tocá «Leer de nuevo» para que NOVA los lea, y volvé a mandarla.");
});

test("solo sin monto, o solo sin proveedor", () => {
  assert.match(faltaParaElVisto([{ tipo: "cotizacion", proveedor: "FERRETERÍA DE PRUEBA", monto: null }]),
    /^Falta el monto de la cotización\. Escribilo en su fila, .* NOVA lo lea/);
  assert.match(faltaParaElVisto([{ tipo: "cotizacion", proveedor: " ", monto: "120.50" }]),
    /^Falta el proveedor de la cotización\./);
});

test("con monto y proveedor, sale", () => {
  assert.equal(faltaParaElVisto([{ tipo: "cotizacion", proveedor: "FERRETERÍA DE PRUEBA", monto: "120.50" }]), "");
});

test("el monto estimado escrito a mano cuenta como monto", () => {
  assert.equal(faltaParaElVisto([{ tipo: "cotizacion", proveedor: "FERRETERÍA DE PRUEBA", monto: null }], "300"), "");
});

test("con varias cotizaciones, alcanza con que una tenga cada cosa", () => {
  const papeles = [
    { tipo: "cotizacion", proveedor: "", monto: "80" },
    { tipo: "cotizacion", proveedor: "FERRETERÍA DE PRUEBA", monto: null },
  ];
  assert.equal(faltaParaElVisto(papeles), "");
  assert.match(faltaParaElVisto([{ tipo: "cotizacion" }, { tipo: "cotizacion" }]), /de los papeles\./);
});

test("sin ningún papel sale como antes: se puede pedir el visto de algo sin cotizar", () => {
  assert.equal(faltaParaElVisto([], null), "");
  // Los anexos y los comprobantes no son papeles de la compra.
  assert.equal(faltaParaElVisto([{ tipo: "anexo" }, { tipo: "pago" }], null), "");
});
