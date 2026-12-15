// QUÉ SE COMPRA CON UNA ORDEN, renglón por renglón (Hernán, 14/12/2026:
// «después que Diferencias realiza la ODC, esta debe especificar qué ítems
// comprar y enseñar las cantidades, tal cual como en su proforma analizada»).
//
//   node --test pruebas/
//
// Nombres y montos inventados.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loQueSeCompra, dichoDeLoQueSeCompra, compraDeLaOrden, cuentaDeLoAprobado } from "../src/modules/compras/porRenglones.js";

const codigoDe = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");

// Una cotización de mentira: tres cosas, IVA del 15 % sobre todo.
const ITEMS = [
  { id: 11, adjunto_id: 7, orden: 1, descripcion: "Puerta de ingreso de prueba", cantidad: 1, unidad: "u", unitario: 800, monto: 800, aprobado: null },
  { id: 12, adjunto_id: 7, orden: 2, descripcion: "Puertas interiores de prueba", cantidad: 6, unidad: "u", unitario: 150, monto: 900, aprobado: null },
  { id: 13, adjunto_id: 7, orden: 3, descripcion: "Cerraduras de prueba", cantidad: 7, unidad: "u", unitario: 40, monto: 280, aprobado: null },
];
const PIE = { subtotal: 1980, iva: 297, total: 2277 };

test("entera y como la cotizó: todos sus renglones, con su cantidad, y el pie de su papel", () => {
  const c = loQueSeCompra({ items: ITEMS, pie: PIE, montoDelPapel: 2277 });
  assert.deepEqual(c.renglones.map(r => [r.descripcion, r.cantidad, r.unidad, r.unitario, r.monto]), [
    ["Puerta de ingreso de prueba", 1, "u", 800, 800],
    ["Puertas interiores de prueba", 6, "u", 150, 900],
    ["Cerraduras de prueba", 7, "u", 40, 280],
  ]);
  assert.deepEqual(c.noVan, []);
  assert.deepEqual(c.totales, [["Subtotal", 1980], ["IVA", 297], ["Total", 2277]]);
  assert.equal(c.nota, "");
  assert.equal(dichoDeLoQueSeCompra(c), "Los 3 renglones de su cotización.");
});

test("lo elegido en Diferencias: solo lo que se le compra, y el total es el monto de la orden", () => {
  // Como la deja Diferencias: lo no elegido, sin aprobar.
  const items = ITEMS.map(x => ({ ...x, aprobado: x.id !== 11 }));
  const c = loQueSeCompra({ items, pie: PIE, montoDelPapel: 2277 });
  assert.deepEqual(c.renglones.map(r => r.descripcion), ["Puertas interiores de prueba", "Cerraduras de prueba"]);
  assert.deepEqual(c.noVan.map(r => [r.descripcion, r.monto]), [["Puerta de ingreso de prueba", 800]]);
  assert.deepEqual(c.totales, [["Subtotal", 1180], ["IVA 15 %", 177], ["Total", 1357]]);
  // La misma cuenta que aprueba la orden: no hay dos sumas.
  const cuenta = cuentaDeLoAprobado({ items, fuera: new Set([11]), pie: PIE, montoDelPapel: 2277 });
  assert.equal(c.totales.at(-1)[1], cuenta.total);
  assert.equal(dichoDeLoQueSeCompra(c), "2 de 3 renglones de su cotización.");
});

test("la cantidad corregida es la que se pide, y al lado queda lo que decía su papel", () => {
  // En Diferencias se pidieron 5 cerraduras, no las 7 de la cotización.
  const items = ITEMS.map(x => (x.id === 13 ? { ...x, cantidad: 5, monto: 200 } : x));
  const pie = { ...PIE, cantidades: { 3: { cantidad: 7, monto: 280 } } };
  const c = loQueSeCompra({ items, pie, montoDelPapel: 2277 });
  const cerraduras = c.renglones.find(r => r.id === 13);
  assert.deepEqual([cerraduras.cantidad, cerraduras.monto, cerraduras.delPapel], [5, 200, { cantidad: 7, monto: 280 }]);
  assert.equal(c.renglones.find(r => r.id === 12).delPapel, undefined);
  assert.deepEqual(c.totales, [["Subtotal", 1900], ["IVA 15 %", 285], ["Total", 2185]]);
  assert.equal(dichoDeLoQueSeCompra(c), "Los 3 renglones de su cotización, 1 con la cantidad corregida.");
});

test("lo que se está marcando manda sobre lo guardado: quien da el visto ve lo que va a aprobar", () => {
  const c = loQueSeCompra({ items: ITEMS, fuera: new Set([12, 13]), pie: PIE, montoDelPapel: 2277 });
  assert.deepEqual(c.renglones.map(r => r.id), [11]);
  assert.deepEqual(c.totales, [["Subtotal", 800], ["IVA 15 %", 120], ["Total", 920]]);
  assert.equal(dichoDeLoQueSeCompra(c), "1 de 3 renglones de su cotización.");
});

test("un descuento o un IVA que no se reparten por renglón se dicen, y no se inventa el total", () => {
  const items = ITEMS.map(x => ({ ...x, aprobado: x.id !== 11 }));
  const conDescuento = loQueSeCompra({ items, pie: { subtotal: 1980, descuento: 180, iva: 270, total: 2070 }, montoDelPapel: 2070 });
  assert.deepEqual(conDescuento.totales, [["Suma de estos renglones, a precio de lista y sin IVA", 1180]]);
  assert.match(conDescuento.nota, /descuento de \$180,00 sobre su total, que no se reparte por renglón/);
  // IVA solo sobre una parte del papel: no es parejo.
  const ivaDisparejo = loQueSeCompra({ items, pie: { subtotal: 1980, iva: 120, total: 2100 }, montoDelPapel: 2100 });
  assert.deepEqual(ivaDisparejo.totales, [["Suma de estos renglones, sin IVA", 1180]]);
  assert.match(ivaDisparejo.nota, /no es parejo/);
  // Entera con descuento: el pie de su papel, tal cual.
  const entera = loQueSeCompra({ items: ITEMS, pie: { subtotal: 1980, descuento: 180, iva: 270, total: 2070 }, montoDelPapel: 2070 });
  assert.deepEqual(entera.totales, [["Subtotal", 1980], ["Descuento", -180], ["IVA", 270], ["Total", 2070]]);
});

test("sin pie, o con el monto de la cotización corregido a mano, no se muestran partes que no lo explican", () => {
  const sinPie = loQueSeCompra({ items: ITEMS, pie: null, montoDelPapel: null });
  assert.deepEqual(sinPie.totales, [["Suma de los renglones", 1980]]);
  const aMano = loQueSeCompra({ items: ITEMS, pie: PIE, montoDelPapel: 2200 });
  assert.deepEqual(aMano.totales, [["Total", 2200]]);
  // El renglón sin unitario en el papel queda sin unitario: no se saca dividiendo.
  const sinUnitario = loQueSeCompra({ items: [{ id: 1, orden: 1, descripcion: "Instalación de prueba", cantidad: 3, unidad: "u", unitario: null, monto: 90 }], pie: null });
  assert.equal(sinUnitario.renglones[0].unitario, null);
});

test("el papel de la orden saca la lista de la cotización con la que se compra, y solo de esa", () => {
  const adjuntos = [
    { id: 7, tipo: "cotizacion", proveedor: "PROVEEDOR ALFA DE PRUEBA", monto: 2277, lectura: PIE },
    { id: 8, tipo: "cotizacion", proveedor: "PROVEEDOR BETA DE PRUEBA", monto: 500, lectura: null },
  ];
  const items = [...ITEMS.map(x => ({ ...x, aprobado: x.id !== 11 })),
    { id: 21, adjunto_id: 8, orden: 1, descripcion: "Otra cosa de prueba", cantidad: 1, unidad: "u", unitario: 500, monto: 500 }];
  const c = compraDeLaOrden({ id: 1, proforma_id: 7 }, adjuntos, items);
  assert.equal(c.proveedor, "PROVEEDOR ALFA DE PRUEBA");
  assert.deepEqual(c.renglones.map(r => r.id), [12, 13]);
  assert.equal(c.totales.at(-1)[1], 1357);
  // Sin cotización elegida, o sin renglones leídos, no hay lista: el papel sale como antes.
  assert.equal(compraDeLaOrden({ id: 1, proforma_id: null }, adjuntos, items), null);
  assert.equal(compraDeLaOrden({ id: 1, proforma_id: 9 }, adjuntos, items), null);
  assert.equal(compraDeLaOrden({ id: 1, proforma_id: 7 }, adjuntos, []), null);
});

test("la ventana y el papel de la orden muestran la lista, y el papel se arma con lo recién guardado", () => {
  const m = codigoDe("../src/modules/compras/ModalSolicitud.jsx");
  assert.match(m, /<QueSeCompra compra=\{seCompra\}/);
  // Sigue lo que se está marcando, y solo cuando la orden ya dice con qué cotización se compra.
  assert.match(m, /viva\?\.proforma_id != null && enJuego && Number\(enJuego\.id\) === Number\(viva\.proforma_id\)/);
  assert.match(m, /loQueSeCompra\(\{ items: renglonesEnJuego, fuera, pie: enJuego\.lectura \|\| null, montoDelPapel: enJuego\.monto \}\)/);
  const p = codigoDe("../src/modules/compras/pdfSolicitud.js");
  assert.match(p, /const compra = compraDeLaOrden\(solicitud, adjuntos, items\);/);
  const c = codigoDe("../src/modules/compras/compras.js");
  assert.match(c, /pedirElVistoPorCorreo\(\{ \.\.\.solicitud, \.\.\.campos \}, tarea, siguientes\)/);
  assert.match(c, /items: renglones\?\.items \|\| \[\]/);
});

test("LA TARJETA Y LA SUMA SON LAS DE LO ESCOGIDO, no las del papel entero (Hernán, 14/12/2026)", () => {
  // «La suma está mal, la suma debe aparecer lo escogido, no el total de la proforma».
  const m = codigoDe("../src/modules/compras/ModalSolicitud.jsx");
  assert.match(m, /const loEscogido = elegida && soloParte && Number\(enJuego\?\.id\) === Number\(a\.id\) \? seCompra : null;/);
  // Se vea editable o solo para leer, el monto de la tarjeta es el mismo.
  assert.equal(m.split("plataDeRenglon(loEscogido.cuenta.total)").length - 1, 2);
  // Y la suma está una sola vez, al pie de «Qué se compra»: la tarjeta de esa cotización no repite sus renglones.
  assert.match(m, /arriba=\{!!seCompra && Number\(enJuego\.id\) === Number\(a\.id\)\}/);
  const r = codigoDe("../src/modules/compras/RenglonesDeCotizacion.jsx");
  assert.ok(r.indexOf("if (arriba) {") > 0 && r.indexOf("if (arriba) {") < r.indexOf('className="ver-renglones"'));
  // Y al volver a leer esa cotización para pagar, o al decir que es la factura, el total del papel no reemplaza lo escogido.
  assert.match(m, /const dejado = quedaLoEscogido\(yaEsta, leido\.monto\);/);
  // Con el total que dice el SRI, si lo confirmó (Hernán, 15/12/2026).
  assert.match(m, /const dejado = quedaLoEscogido\(adjunto, delSri\?\.total \?\? leido\.monto\);/);
});
