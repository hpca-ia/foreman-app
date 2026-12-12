import test from "node:test";
import assert from "node:assert/strict";
import {
  matrizDe, filasDe, elegirEn, elegidosVigentes, loElegido, dichoDelMonto, descripcionDeLaOrden, notaDeLaOrden,
  porMandar, ordenViva, comoVaLaComparacion, planillaDeLoElegido, nombreDeLaPlanilla, siguienteId, pieDelPapel,
  totalDelPapel, dondeUbicar,
} from "../src/modules/controlObra/cotizacionesLadoALado.js";

// Hernán, 11/12/2026: «Puedo comparar las dos… o tres, escoger ítems de cada
// una y enviar eso a orden de compra». Tres proveedores inventados de puertas:
// Alfa itemiza tres cosas con IVA 15 % parejo; Beta cotiza dos de esas mismas
// (NOVA las ubicó en las filas de Alfa) y una que Alfa no tiene; Gama da un
// solo total por todo.
const alfa = {
  id: 1, proveedor: "Puertas Alfa",
  renglones: [
    { descripcion: "Puerta principal de madera", unidad: "u", cantidad: 1, precio_unitario: 800, total: 800, filas: [] },
    { descripcion: "Puertas interiores", unidad: "u", cantidad: 6, precio_unitario: 150, total: 900, filas: [] },
    { descripcion: "Cerraduras", unidad: "u", cantidad: 7, precio_unitario: 40, total: 280, filas: [] },
  ],
  totales: { subtotal: 1980, iva: 297, total: 2277 },
};
const beta = {
  id: 2, proveedor: "Carpintería Beta",
  renglones: [
    { descripcion: "Puerta de ingreso madera", unidad: "u", cantidad: 1, precio_unitario: 700, total: 700, filas: ["c1-0"] },
    { descripcion: "Puerta interior", unidad: "u", cantidad: 6, precio_unitario: 170, total: 1020, filas: ["c1-1"] },
    { descripcion: "Instalación", unidad: "glb", cantidad: 1, precio_unitario: 120, total: 120, filas: [] },
  ],
  totales: { subtotal: 1840, iva: 276, total: 2116 },
};
const gama = {
  id: 3, proveedor: "Gama",
  renglones: [{ descripcion: "Puertas completas con cerraduras", unidad: "glb", cantidad: 1, precio_unitario: 2100, total: 2100, filas: [] }],
  totales: { subtotal: 2100, iva: 315, total: 2415 },
};

test("la matriz pone lo mismo en la misma fila y al total en la suya", () => {
  const m = matrizDe([alfa, beta, gama]);
  const filas = filasDe(m);
  // 3 de Alfa + la instalación de Beta + el total de Gama
  assert.equal(filas.length, 5);
  assert.equal(m.celdaDe("c1-0", 2).total, 700);
  assert.equal(m.celdaDe("c1-1", 2).total, 1020);
  const deGama = filas.find(f => f.celdas[3]);
  assert.equal(deGama.suma, true, "el que dio un solo total no se reparte en las filas de nadie");
  assert.equal(Object.keys(deGama.celdas).length, 1);
  // El menor de una fila, entre los que la cotizaron
  assert.equal(filas.find(f => f.clave === "c1-0").menor, "2");
  assert.equal(filas.find(f => f.clave === "c1-1").menor, "1");
});

test("a NOVA se le dicen las filas itemizadas, sin el total de Gama", () => {
  const d = dondeUbicar(matrizDe([alfa, gama]));
  assert.deepEqual(d.capitulos, []);
  assert.deepEqual(d.filas.map(f => f.clave), ["c1-0", "c1-1", "c1-2"]);
});

test("elegir de cada uno arma una orden por proveedor, con su IVA parejo", () => {
  const m = matrizDe([alfa, beta, gama]);
  let e = {};
  e = elegirEn(m, e, 2, { fila: "c1-0" });   // la puerta principal, de Beta
  e = elegirEn(m, e, 1, { fila: "c1-1" });   // las interiores, de Alfa
  e = elegirEn(m, e, 1, { fila: "c1-2" });   // las cerraduras, de Alfa
  const lo = loElegido({ matriz: m, elegidos: e, papeles: [alfa, beta, gama] });
  assert.equal(lo.length, 2, "dos proveedores, dos órdenes");
  const deAlfa = lo.find(x => x.papel.id === 1), deBeta = lo.find(x => x.papel.id === 2);
  assert.deepEqual(deAlfa.ks, [1, 2]);
  assert.equal(deAlfa.cuenta.comoVa, "con-iva");
  assert.equal(deAlfa.cuenta.subtotal, 1180);
  assert.equal(deAlfa.cuenta.total, 1357);                 // 1180 + 15 %
  assert.deepEqual(deBeta.ks, [0]);
  assert.equal(deBeta.cuenta.total, 805);                  // 700 + 15 %
  assert.match(dichoDelMonto(deAlfa.cuenta), /\$1\.357,00 \(\$1\.180,00 \+ IVA 15 %\)/);
});

test("elegir otro proveedor en la misma fila lo reemplaza, y elegir todo de uno es su papel entero", () => {
  const m = matrizDe([alfa, beta]);
  let e = elegirEn(m, {}, 1, { fila: "c1-0" });
  e = elegirEn(m, e, 2, { fila: "c1-0" });
  assert.deepEqual(e, { "c1-0": 2 });
  e = elegirEn(m, {}, 1, { todo: true });
  const lo = loElegido({ matriz: m, elegidos: e, papeles: [alfa, beta] });
  assert.equal(lo.length, 1);
  assert.equal(lo[0].todos, true);
  assert.equal(lo[0].cuenta.parcial, false);
  assert.equal(lo[0].cuenta.total, 2277, "entera va por el total de su papel");
  assert.match(dichoDelMonto(lo[0].cuenta), /el total de su cotización/);
  // Tocar «todo» otra vez lo suelta
  assert.deepEqual(elegirEn(m, e, 1, { todo: true }), {});
});

test("el que dio un solo total se elige entero, por su total", () => {
  const m = matrizDe([alfa, gama]);
  const fila = filasDe(m).find(f => f.celdas[3]).clave;
  const lo = loElegido({ matriz: m, elegidos: elegirEn(m, {}, 3, { fila }), papeles: [alfa, gama] });
  assert.equal(lo[0].cuenta.total, 2415);
});

test("un descuento sobre el total no se reparte por renglón", () => {
  const conDescuento = { ...alfa, totales: { subtotal: 1980, descuento_pct: 10, total: 1782 } };
  assert.equal(pieDelPapel(conDescuento).descuento, 198);
  const m = matrizDe([conDescuento]);
  const lo = loElegido({ matriz: m, elegidos: elegirEn(m, {}, 1, { fila: "c1-0" }), papeles: [conDescuento] });
  assert.equal(lo[0].cuenta.comoVa, "sin-repartir-descuento");
  assert.equal(lo[0].cuenta.total, 800, "a precio de lista, sin inventar el descuento de ese renglón");
  assert.match(dichoDelMonto(lo[0].cuenta), /no se reparte por renglón/);
});

test("el total del papel es el que dice el papel", () => {
  assert.equal(totalDelPapel(alfa), 2277);
  assert.equal(totalDelPapel({ ...alfa, totales: { subtotal: 1980, iva: 297 } }), 2277);
  assert.equal(totalDelPapel({ ...alfa, totales: null }), 1980);
});

test("lo elegido de un papel que ya no está, o de una fila que ya no existe, no cuenta", () => {
  const m = matrizDe([alfa]);
  assert.deepEqual(elegidosVigentes(m, { "c1-0": 1, "c2-0": 2, "nada": 1 }), { "c1-0": 1 });
});

test("una orden ya mandada no sale dos veces; si la anularon, sí", () => {
  const m = matrizDe([alfa, beta]);
  const elegidos = elegirEn(m, elegirEn(m, {}, 1, { fila: "c1-1" }), 2, { fila: "c1-0" });
  const mandada = { ...alfa, orden: { solicitud_id: 40 } };
  const lo = loElegido({ matriz: m, elegidos, papeles: [mandada, beta] });
  assert.deepEqual(porMandar(lo, { 40: "aprobada" }).map(x => x.papel.id), [2]);
  assert.deepEqual(porMandar(lo, { 40: "anulada" }).map(x => x.papel.id), [1, 2]);
  assert.equal(ordenViva(mandada, { 40: "comprada" }), true);
  assert.equal(ordenViva(mandada, { 40: "no-esta" }), false);
  assert.equal(ordenViva(beta, {}), false);
});

test("qué dice la orden y su historial", () => {
  assert.equal(descripcionDeLaOrden(alfa, [1]), "Puertas interiores");
  assert.equal(descripcionDeLaOrden(alfa, [1, 2]), "Puertas interiores y Cerraduras");
  assert.equal(descripcionDeLaOrden(alfa, [0, 1, 2]), "Puerta principal de madera y 2 cosas más");
  const m = matrizDe([alfa, beta]);
  const lo = loElegido({ matriz: m, elegidos: elegirEn(m, {}, 1, { fila: "c1-1" }), papeles: [alfa, beta] });
  const nota = notaDeLaOrden({ elegido: lo[0], titulo: "Puertas", otros: ["Carpintería Beta"] });
  assert.match(nota, /Sale de Diferencias, «Puertas»: se comparó con Carpintería Beta\./);
  assert.match(nota, /Se eligen 1 de 3 renglones de la cotización de Puertas Alfa, por \$1\.035,00/);
});

test("cómo va, para la lista", () => {
  const a = { papeles: [alfa, beta], elegidos: { "c1-0": 2, "c1-1": 1 } };
  const v = comoVaLaComparacion(a);
  assert.equal(v.cotizaciones, 2);
  assert.equal(v.filas, 4);
  assert.equal(v.elegidas, 2);
  assert.equal(v.mandadas, 0);
  assert.equal(siguienteId([alfa, gama]), 4);
  assert.equal(siguienteId([]), 1);
});

test("lo elegido como planilla, con la suma al pie", () => {
  const m = matrizDe([alfa, beta]);
  const elegidos = elegirEn(m, elegirEn(m, {}, 2, { fila: "c1-0" }), 1, { fila: "c1-1" });
  const lo = loElegido({ matriz: m, elegidos, papeles: [alfa, beta] });
  const hoja = planillaDeLoElegido({ matriz: m, elegidos: lo });
  assert.deepEqual(hoja[0], ["Proveedor", "Descripción", "Unidad", "Cantidad", "P. unitario", "Total"]);
  assert.deepEqual(hoja[1], ["Puertas Alfa", "Puertas interiores", "u", 6, 150, 900]);
  assert.deepEqual(hoja[2], ["Carpintería Beta", "Puerta de ingreso madera", "u", 1, 700, 700]);
  assert.deepEqual(hoja.at(-1), ["", "Subtotal", "", "", "", 1600]);
  assert.equal(nombreDeLaPlanilla(lo), "Lo elegido de Puertas Alfa + Carpintería Beta.xlsx");
});

test("en la planilla, el descuento general de cada papel ya va restado", () => {
  const conDescuento = { ...beta, totales: { descuento_pct: 10 } };
  const m = matrizDe([alfa, conDescuento]);
  const lo = loElegido({ matriz: m, elegidos: elegirEn(m, {}, 2, { fila: "c1-0" }), papeles: [alfa, conDescuento] });
  const hoja = planillaDeLoElegido({ matriz: m, elegidos: lo });
  assert.deepEqual(hoja[1], ["Carpintería Beta", "Puerta de ingreso madera", "u", 1, 630, 630]);
});
