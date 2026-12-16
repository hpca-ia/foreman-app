// Con la factura de la orden ya en el control, lo que se pide después no es un
// anticipo: es un abono a esa factura (Hernán, 11/12/2026: «Autorizar otro
// pago»). Todos los nombres y los números son inventados.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DIFERENCIA, esAbono, nombreDe, enCorto, paraElTitulo, anticipoNuevo, notaAlPedir, notaAlResolver, paraLaLista } from "../src/modules/compras/anticipos.js";
import { enQueEsta } from "../src/modules/compras/enQueEsta.js";

const liso = t => String(t).replace(/ | /g, " ");
const codigoDe = r => readFileSync(new URL(r, import.meta.url), "utf8");
const segundo = { tipo: "anticipo", numero: 2, monto: 575 };
const primero = { tipo: "anticipo", numero: 1, monto: 575 };

test("con la factura en el control, el N° 2 en adelante es un abono; el N° 1 sigue siendo el anticipo", () => {
  assert.equal(esAbono(segundo, true), true);
  assert.equal(esAbono(primero, true), false);
  assert.equal(esAbono(segundo, false), false);
  assert.equal(esAbono({ tipo: DIFERENCIA, monto: 50 }, true), false);
  assert.equal(nombreDe(segundo, { conFactura: true }), "Abono N° 2");
  assert.equal(nombreDe(primero, { conFactura: true }), "Anticipo N° 1");
  assert.equal(nombreDe(segundo), "Anticipo N° 2");
  assert.equal(nombreDe({ tipo: DIFERENCIA, monto: 50 }, { conFactura: true }), "Diferencia de la factura");
});

test("la tarea, el historial y la lista dicen «abono»", () => {
  assert.equal(liso(enCorto(segundo, { conFactura: true })), "abono N° 2 · $575,00");
  assert.equal(liso(paraElTitulo(segundo, { conFactura: true })), "abono N° 2 · $575,00");
  assert.equal(liso(notaAlPedir(segundo, { aprobado: true, conFactura: true })), "Se aprueba otro pago. Abono N° 2: $575,00.");
  assert.equal(liso(notaAlResolver(segundo, { aprobado: true, conFactura: true })), "Se aprueba. Abono N° 2: $575,00.");
  assert.equal(liso(paraLaLista({ esperan: [segundo], porPagar: null }, { conFactura: true }).esperaVisto), "abono N° 2 · $575,00");
  // Sin la factura, como siempre.
  assert.equal(liso(paraLaLista({ esperan: [segundo], porPagar: null }).esperaVisto), "anticipo N° 2 · $575,00");
});

test("la fila de la lista: «Por pagar el abono N° 2»", () => {
  const conFactura = enQueEsta({ estado: "comprada", base: 1150, pagado: 575, segun: "control", anticipoPorPagar: { numero: 2, monto: 575 }, conFactura: true });
  assert.equal(conFactura.titulo, "Por pagar el abono N° 2 y recibir");
  const sinFactura = enQueEsta({ estado: "comprada", base: 1150, pagado: 575, segun: "control", anticipoPorPagar: { numero: 2, monto: 575 } });
  assert.equal(sinFactura.titulo, "Por pagar el anticipo N° 2 y recibir");
  const elPrimero = enQueEsta({ estado: "comprada", base: 1150, pagado: 0, segun: "control", anticipoPorPagar: { numero: 1, monto: 575 }, conFactura: true });
  assert.equal(elPrimero.titulo, "Por pagar el anticipo N° 1 y recibir");
});

test("los avisos al pedirlo hablan de pagar, no de anticipar", () => {
  assert.equal(anticipoNuevo({ escrito: "", conFactura: true }).error, "Escribí de cuánto es el abono.");
  assert.match(liso(anticipoNuevo({ escrito: 700, base: 1150, aprobado: 575, conFactura: true }).error),
    /^De esta compra quedan \$575,00 por pagar: no se puede pedir un abono mayor\.$/);
  assert.match(liso(anticipoNuevo({ escrito: 10, base: 1150, aprobado: 1150, conFactura: true }).error), /ya está toda pedida: no queda nada por pagar/);
  assert.deepEqual(anticipoNuevo({ escrito: 575, base: 1150, aprobado: 575, conFactura: true }), { monto: 575 });
});

test("la ventana: con la factura en el control el botón dice «Autorizar otro pago»", () => {
  const caja = codigoDe("../src/modules/compras/AnticiposDeLaOrden.jsx");
  assert.match(caja, /\{conFactura \? "Autorizar otro pago" : lista\.length \? "Otro anticipo" : "Pedir un anticipo"\}/);
  assert.match(caja, /\{conFactura \? "ANTICIPOS Y ABONOS" : "ANTICIPOS"\}/);
  assert.match(caja, /nombreDe\(a, \{ conFactura \}\)/);
  const ventana = codigoDe("../src/modules/compras/ModalSolicitud.jsx");
  assert.match(ventana, /conFactura=\{!!facturaDeLaOrden\} cambiar=/);
  assert.match(ventana, /paraPagar: personaDeCompras\(\),\s+conFactura: !!facturaDeLaOrden \}\);/);
  const compras = codigoDe("../src/modules/compras/compras.js");
  // La lista sabe si el documento ya es la factura, con los mismos datos que usa esACuenta:
  // el documento entero, que trae también la marca de «sin factura» (227).
  const lasDeLaLista = compras.slice(compras.indexOf("export async function pagadoDeLasCompras("));
  assert.match(lasDeLaLista, /\.select\("\*"\)\.in\("id", ids\.slice\(i, i \+ 100\)\);/);
  assert.match(compras, /if \(f && res\[s\.id\]\) res\[s\.id\]\.conFactura = !esACuenta\(f\);/);
});
