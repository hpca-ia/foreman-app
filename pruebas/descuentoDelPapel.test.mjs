import test from "node:test";
import assert from "node:assert/strict";
import { partidasDeCotizacion, costoConDescuento, descuentoQueFalta, avisoDelDescuento } from "../src/modules/controlObra/cuentaOrdenCambio.js";

// Una factura inventada: dos aparatos a $500 de lista, un accesorio a $100, y
// abajo un descuento de $330 sobre el total. Sin IVA: 1.100 − 330 = 770.
const items = [
  { descripcion: "Aparato de prueba", cantidad: 2, monto: 1000 },
  { descripcion: "Accesorio de prueba", cantidad: 1, monto: 100 },
];

test("EL DESCUENTO DEL PAPEL VA AL COSTO de cada renglón, por lo que vale cada uno; el precio no se toca", () => {
  const { partidas, descontado } = costoConDescuento(partidasDeCotizacion(items), 330);
  assert.deepEqual(partidas.map(p => [p.cantidad, p.precio_unitario, p.costo_unitario]), [[2, 500, 350], [1, 100, 70]]);
  assert.equal(descontado, 330);
  // Lo que cuestan juntas es lo que se pagó sin IVA.
  assert.equal(partidas.reduce((t, p) => t + p.cantidad * p.costo_unitario, 0), 770);
  assert.match(avisoDelDescuento(330, descontado), /descuento de \$330,00: ya está en el costo de cada renglón/);
});

test("SI SE TRAEN SOLO ALGUNOS RENGLONES, les toca su parte del descuento, no el descuento entero", () => {
  const soloEl = partidasDeCotizacion([items[0]]);
  const { partidas, descontado } = costoConDescuento(soloEl, 330, 1100);
  assert.equal(partidas[0].costo_unitario, 350);
  assert.equal(descontado, 300);
  assert.match(avisoDelDescuento(330, descontado), /les tocan \$300,00/);
});

test("SIN DESCUENTO, O UNO QUE NO TIENE SENTIDO, las partidas quedan como estaban", () => {
  const partidas = partidasDeCotizacion(items);
  assert.deepEqual(costoConDescuento(partidas, 0), { partidas, descontado: 0 });
  assert.deepEqual(costoConDescuento(partidas, 1100), { partidas, descontado: 0 });
  assert.deepEqual(costoConDescuento([], 50), { partidas: [], descontado: 0 });
  assert.equal(avisoDelDescuento(330, 0), "");
});

test("¿FALTA EL DESCUENTO EN LOS RENGLONES? Lo dice el pie del papel", () => {
  // Renglones a precio de lista, total con IVA de 885,50 (770 + 15 %): falta.
  assert.equal(descuentoQueFalta({ items, descuento: 330, totales: { total: 885.5 }, iva: 15 }), 330);
  // Con el subtotal neto y sin el total, igual.
  assert.equal(descuentoQueFalta({ items, descuento: 330, totales: { subtotal: 770 } }), 330);
  // Una factura del SRI con cada renglón ya descontado y el «total descuento»
  // al pie: los renglones ya suman el total sin IVA, no se resta dos veces.
  const netos = [{ descripcion: "Aparato de prueba", cantidad: 2, monto: 700 }, { descripcion: "Accesorio de prueba", cantidad: 1, monto: 70 }];
  assert.equal(descuentoQueFalta({ items: netos, descuento: 330, totales: { total: 885.5 }, iva: 15 }), 0);
  // Sin pie contra el que mirar, se le cree a la lectura.
  assert.equal(descuentoQueFalta({ items, descuento: 330 }), 330);
  assert.equal(descuentoQueFalta({ items, descuento: 0, totales: { total: 885.5 }, iva: 15 }), 0);
});
