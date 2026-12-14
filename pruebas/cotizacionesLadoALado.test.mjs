import test from "node:test";
import assert from "node:assert/strict";
import {
  matrizDe, filasDe, elegirEn, elegidosVigentes, loElegido, dichoDelMonto, descripcionDeLaOrden, notaDeLaOrden,
  porMandar, ordenViva, comoVaLaComparacion, planillaDeLoElegido, nombreDeLaPlanilla, siguienteId, pieDelPapel,
  totalDelPapel, dondeUbicar, ponerCantidad, cantidadCorregida, comoSePide, seAjusta, renglonesQueSePiden, cantidadesDelPapel,
  sacarPapel, separarDeLaFila, volverAJuntar, dondeEstaba,
} from "../src/modules/controlObra/cotizacionesLadoALado.js";
import { cuentaDeLoAprobado, comprobar, faltaParaAprobar, notaDeLaAprobacion, dichoDeLaCuenta } from "../src/modules/compras/porRenglones.js";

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

// ── CORREGIR LA CANTIDAD DE LO ELEGIDO ─────────────────────────────────────
// Hernán, 13/12/2026: «a la elegida poder ajustar cantidades, unos proveedores
// envían más o menos cantidad que la realidad».

test("con la cantidad corregida se pide al unitario de su papel, y el papel queda como estaba", () => {
  // Alfa cotizó 7 cerraduras; son 5.
  const papeles = ponerCantidad([alfa, beta], 1, 2, 5);
  assert.equal(cantidadCorregida(papeles[0].renglones[2]), 5);
  assert.equal(papeles[0].renglones[2].cantidad, 7, "lo que dice el papel no se pisa");
  assert.equal(alfa.renglones[2].pedir, undefined, "no toca lo que recibió");
  const m = matrizDe(papeles);
  assert.equal(m.celdaDe("c1-2", 1).total, 280, "la matriz sigue comparando lo que cotizó");
  const lo = loElegido({ matriz: m, elegidos: { "c1-1": 1, "c1-2": 1 }, papeles });
  assert.equal(lo[0].cuenta.subtotal, 1100);               // 900 + 5 × 40
  assert.equal(lo[0].cuenta.total, 1265);                  // + 15 %
  assert.deepEqual(lo[0].ajustados, [{ k: 2, descripcion: "Cerraduras", unidad: "u", papel: 7, pide: 5 }]);
});

test("con todo elegido y una cantidad corregida, el monto ya no es el total del papel", () => {
  const papeles = ponerCantidad([alfa], 1, 1, 8);          // 8 puertas interiores en vez de 6
  const m = matrizDe(papeles);
  const lo = loElegido({ matriz: m, elegidos: elegirEn(m, {}, 1, { todo: true }), papeles });
  assert.equal(lo[0].todos, true);
  assert.equal(lo[0].cuenta.subtotal, 2280);               // 1980 + 2 × 150
  assert.equal(lo[0].cuenta.total, 2622);
  assert.match(dichoDelMonto(lo[0].cuenta), /\$2\.622,00 \(\$2\.280,00 \+ IVA 15 %\)/);
  const nota = notaDeLaOrden({ elegido: lo[0], titulo: "Puertas" });
  assert.match(nota, /Cantidad corregida, distinta de la de su cotización: «Puertas interiores», 8 u en vez de 6\./);
});

test("vaciar la cantidad, o poner la misma, vuelve a la del papel", () => {
  const corregido = ponerCantidad([alfa], 1, 2, 5);
  assert.deepEqual(ponerCantidad(corregido, 1, 2, null)[0], alfa);
  assert.deepEqual(ponerCantidad(corregido, 1, 2, 7)[0], alfa);
  const m = matrizDe([alfa]);
  const lo = loElegido({ matriz: m, elegidos: elegirEn(m, {}, 1, { todo: true }), papeles: ponerCantidad(corregido, 1, 2, "") });
  assert.equal(lo[0].cuenta.total, 2277, "otra vez el total de su papel");
  assert.deepEqual(lo[0].ajustados, []);
});

test("una corrección en un renglón que no se elige no cuenta", () => {
  const papeles = ponerCantidad([alfa, beta], 1, 0, 3);
  const m = matrizDe(papeles);
  const lo = loElegido({ matriz: m, elegidos: { "c1-0": 2, "c1-1": 1 }, papeles });
  const deAlfa = lo.find(x => x.papel.id === 1);
  assert.equal(deAlfa.cuenta.total, 1035);                 // solo las interiores: 900 + 15 %
  assert.deepEqual(deAlfa.ajustados, []);
  assert.deepEqual(cantidadesDelPapel(papeles[0], deAlfa.ks), {});
  assert.equal(renglonesQueSePiden(papeles[0], deAlfa.ks)[0].cantidad, 1, "el que no va queda como lo cotizó");
});

test("si el unitario del papel no da su total, el precio sale del total", () => {
  // 10 × 12 = 120, pero la línea trae su propio descuento y cobra 100: cada uno sale 10.
  const r = { descripcion: "Bisagras", unidad: "u", cantidad: 10, precio_unitario: 12, total: 100, pedir: 4 };
  assert.deepEqual([comoSePide(r).precio_unitario, comoSePide(r).total], [10, 40]);
  // Un redondeo de centavos no cambia el precio escrito.
  const foco = { cantidad: 73, precio_unitario: 3.0975, total: 226.12, pedir: 70 };
  assert.deepEqual([comoSePide(foco).precio_unitario, comoSePide(foco).total], [3.0975, 216.83]);
});

test("el que dio un solo total no tiene cantidad que corregir", () => {
  assert.equal(seAjusta(gama.renglones[0], true), false);
  assert.equal(seAjusta(alfa.renglones[1], false), true);
  // Un papel de un solo renglón con su cantidad, sí: «12 puertas a 100».
  assert.equal(seAjusta({ cantidad: 12, precio_unitario: 100, total: 1200 }, true), true);
  assert.equal(seAjusta({ cantidad: 3, precio_unitario: 0, total: 0 }, false), false, "sin precio no hay qué rehacer");
});

test("la planilla para comparar con el presupuesto lleva la cantidad corregida", () => {
  const papeles = ponerCantidad([alfa], 1, 2, 5);
  const m = matrizDe(papeles);
  const filas = planillaDeLoElegido({ matriz: m, elegidos: loElegido({ matriz: m, elegidos: { "c1-2": 1 }, papeles }) });
  assert.deepEqual(filas[1], ["Puertas Alfa", "Cerraduras", "u", 5, 40, 200]);
  assert.equal(filas[2][5], 200);
  // Con un descuento general, al precio con el descuento ya restado.
  const conDescuento = ponerCantidad([{ ...alfa, totales: { subtotal: 1980, descuento_pct: 10, total: 1782 } }], 1, 2, 5);
  const m2 = matrizDe(conDescuento);
  assert.deepEqual(planillaDeLoElegido({ matriz: m2, elegidos: loElegido({ matriz: m2, elegidos: { "c1-2": 1 }, papeles: conDescuento }) })[1],
    ["Puertas Alfa", "Cerraduras", "u", 5, 36, 180]);
});

test("en la orden: vale lo corregido, la lectura se comprueba contra el papel, y aprobar todo no pide explicación", () => {
  const papeles = ponerCantidad([alfa], 1, 2, 5);
  const ks = [0, 1, 2];
  const items = renglonesQueSePiden(papeles[0], ks).map((r, k) => ({ id: 100 + k, orden: k + 1, descripcion: r.descripcion, cantidad: r.cantidad, unitario: r.precio_unitario, monto: r.total }));
  const pie = { ...pieDelPapel(papeles[0]), ...cantidadesDelPapel(papeles[0], ks) };
  assert.deepEqual(pie.cantidades, { 3: { cantidad: 7, monto: 280 } });
  // El papel sigue cuadrando: no se denuncia como mal leído por haber corregido.
  assert.equal(comprobar(items, pie).quedo, "cuadra");
  assert.equal(comprobar(items, pie).suman, 1980);
  const cuenta = cuentaDeLoAprobado({ items, fuera: new Set(), pie, montoDelPapel: 2277 });
  assert.equal(cuenta.parcial, true);
  assert.equal(cuenta.total, 2185);                        // (1980 − 80) + 15 %
  assert.equal(faltaParaAprobar(cuenta, ""), null);
  assert.match(dichoDeLaCuenta(cuenta), /3 de 3 renglones, 1 con la cantidad corregida: \$1\.900,00 \+ IVA 15 %/);
  const nota = notaDeLaAprobacion({ cuenta, proveedor: "Puertas Alfa" });
  assert.match(nota, /^Aprobada con las cantidades corregidas: 3 de 3/);
  assert.doesNotMatch(nota, /No se aprueba/);
  // Si el corregido queda afuera, hay que decir por qué, como siempre.
  assert.match(faltaParaAprobar(cuentaDeLoAprobado({ items, fuera: new Set([102]), pie, montoDelPapel: 2277 }), ""), /por qué no se aprueba/);
  // Sin ninguna corrección, entera sigue siendo el total del papel.
  assert.equal(cuentaDeLoAprobado({ items, fuera: new Set(), pie: pieDelPapel(alfa), montoDelPapel: 2277 }).total, 2277);
});

// ── BORRAR UNA COTIZACIÓN DE LA COMPARACIÓN ────────────────────────────────

test("borrar una cotización deja las otras y lo elegido de ellas, aunque fuera la primera", () => {
  // Beta tiene dos renglones en filas que abrió Alfa: al irse Alfa, esas filas siguen con Beta.
  const r = sacarPapel([alfa, beta, gama], { "c1-0": 2, "c1-1": 1, "c1-2": 1 }, 1);
  assert.deepEqual(r.papeles.map(p => p.id), [2, 3]);
  assert.deepEqual(r.elegidos, { "c1-0": 2 });
  const m = matrizDe(r.papeles);
  assert.deepEqual(filasDe(m).map(f => f.clave), ["c1-0", "c1-1", "c2-2", "c3-0"]);
  assert.equal(filasDe(m)[0].descripcion, "Puerta de ingreso madera");
  const lo = loElegido({ matriz: m, elegidos: r.elegidos, papeles: r.papeles });
  assert.equal(lo.length, 1);
  assert.equal(lo[0].cuenta.total, 805);
});

test("la cotización que entra con el número de una borrada no nace elegida", () => {
  const r = sacarPapel([alfa, beta], { "c1-0": 2, "c2-2": 2, "c1-1": 1 }, 2);
  assert.equal(siguienteId(r.papeles), 2, "el número se vuelve a usar");
  const m = matrizDe([...r.papeles, beta]);
  assert.deepEqual(elegidosVigentes(m, r.elegidos), { "c1-1": 1 });
});

test("borrar la única deja la comparación vacía, lista para otra", () => {
  const r = sacarPapel([alfa], { "c1-0": 1 }, 1);
  assert.deepEqual(r, { papeles: [], elegidos: {} });
  assert.deepEqual(filasDe(matrizDe(r.papeles)), []);
  assert.equal(comoVaLaComparacion({ papeles: [], elegidos: {} }).cotizaciones, 0);
  assert.equal(siguienteId([]), 1);
});

// ── SEPARAR UN RENGLÓN DE SU FILA ──────────────────────────────────────────
//
// Hernán, 13/12/2026: «emparejás rubros y puede que no estén bien, por lo que
// quiero poder sacar del emparejamiento y que vayan por sí solos». NOVA puso la
// puerta de ingreso de Beta en la fila de la puerta principal de Alfa; si no
// son lo mismo, cada una va en su fila.

test("separar: el renglón sale de la fila y queda en la suya, con su papel sin tocar", () => {
  const r = separarDeLaFila([alfa, beta, gama], {}, 2, 0);
  const m = matrizDe(r.papeles);
  assert.equal(filasDe(m).length, 6, "una fila más: la de la puerta de Beta");
  assert.equal(m.celdaDe("c1-0", 2), null, "ya no está en la fila de Alfa");
  assert.equal(m.celdaDe("c1-0", 1).total, 800, "la de Alfa sigue en su fila");
  assert.equal(m.celdaDe("c2-0", 2).total, 700, "la de Beta está en la suya, con su precio");
  assert.equal(filasDe(m).find(f => f.clave === "c1-0").menor, null, "una fila con uno solo no tiene «el menor»");
  // Lo demás de Beta sigue donde estaba.
  assert.equal(m.celdaDe("c1-1", 2).total, 1020);
  // Lo que dice el papel no cambia: mismo texto, misma cantidad, mismo total.
  const { filas, fila_antes, ...suyo } = r.papeles[1].renglones[0];
  const { filas: _f, ...original } = beta.renglones[0];
  assert.deepEqual(suyo, original);
  assert.equal(fila_antes, "c1-0", "guarda de dónde salió, para poder volver");
  assert.deepEqual(filas, []);
  // Y no toca los papeles que le dieron.
  assert.deepEqual(beta.renglones[0].filas, ["c1-0"]);
});

test("separar: lo elegido sigue al renglón que cambia de fila", () => {
  // Estaba elegida la de Beta en la fila compartida: sigue elegida, en su fila.
  const r = separarDeLaFila([alfa, beta], { "c1-0": 2, "c1-1": 1 }, 2, 0);
  assert.deepEqual(r.elegidos, { "c2-0": 2, "c1-1": 1 });
  const lo = loElegido({ matriz: matrizDe(r.papeles), elegidos: r.elegidos, papeles: r.papeles });
  assert.deepEqual(lo.find(x => x.papel.id === 2).ks, [0]);
  assert.deepEqual(lo.find(x => x.papel.id === 1).ks, [1]);
  // Estaba elegida la de Alfa: Alfa no se mueve, y la de Beta queda sin elegir.
  const r2 = separarDeLaFila([alfa, beta], { "c1-0": 1 }, 2, 0);
  assert.deepEqual(r2.elegidos, { "c1-0": 1 });
  // Y ahora se pueden elegir las dos, que es para lo que se separó.
  const m = matrizDe(r2.papeles);
  const las2 = elegirEn(m, r2.elegidos, 2, { fila: "c2-0" });
  assert.deepEqual(elegidosVigentes(m, las2), { "c1-0": 1, "c2-0": 2 });
});

test("separar al dueño de la fila: los otros siguen juntos, en la fila de uno de ellos", () => {
  // Tres que cotizaron lo mismo; la de Alfa es la que no era.
  const delta = { id: 3, proveedor: "Delta", renglones: [
    { descripcion: "Puerta de entrada", unidad: "u", cantidad: 1, precio_unitario: 750, total: 750, filas: ["c1-0"] },
  ], totales: {} };
  const r = separarDeLaFila([alfa, beta, delta], { "c1-0": 3 }, 1, 0);
  const m = matrizDe(r.papeles);
  assert.deepEqual(Object.keys(filasDe(m).find(f => f.clave === "c1-0").celdas), ["1"], "Alfa quedó sola en la suya");
  const juntas = filasDe(m).find(f => f.clave === "c2-0");
  assert.deepEqual(Object.keys(juntas.celdas).sort(), ["2", "3"], "Beta y Delta siguen comparándose");
  assert.equal(juntas.menor, "2");
  assert.deepEqual(r.elegidos, { "c2-0": 3 }, "lo elegido de Delta se fue con Delta");
  // Cada una vuelve, por separado, a donde la había puesto NOVA.
  const v = volverAJuntar(r.papeles, r.elegidos, 2, 0);
  assert.deepEqual(Object.keys(filasDe(matrizDe(v.papeles)).find(f => f.clave === "c1-0").celdas).sort(), ["1", "2"]);
});

test("separar: el que ya está solo en su fila no se separa de nadie", () => {
  assert.equal(separarDeLaFila([alfa, beta], {}, 2, 2), null, "la instalación de Beta ya está sola");
  assert.equal(separarDeLaFila([alfa, beta], {}, 1, 2), null, "las cerraduras de Alfa también");
  assert.equal(separarDeLaFila([alfa, beta], {}, 9, 0), null, "un papel que no existe");
});

test("volver a juntar: el renglón vuelve a la fila donde lo puso NOVA y suelta lo elegido", () => {
  const sep = separarDeLaFila([alfa, beta], { "c1-0": 2 }, 2, 0);
  const antes = dondeEstaba(matrizDe(sep.papeles), sep.papeles, 2, 0);
  assert.equal(antes.clave, "c1-0");
  assert.equal(antes.descripcion, "Puerta principal de madera");
  const r = volverAJuntar(sep.papeles, sep.elegidos, 2, 0);
  assert.deepEqual(r.papeles[1].renglones[0], beta.renglones[0], "queda igual que antes de separar");
  assert.deepEqual(r.elegidos, {}, "la fila a la que vuelve es de uno solo: se elige de nuevo");
  assert.equal(matrizDe(r.papeles).celdaDe("c1-0", 2).total, 700);
  // Uno que nunca se separó no tiene a dónde volver.
  assert.equal(volverAJuntar([alfa, beta], {}, 2, 1), null);
  assert.equal(dondeEstaba(matrizDe([alfa, beta]), [alfa, beta], 2, 1), null);
});

test("volver a juntar no se ofrece si la fila de antes ya no existe", () => {
  const sep = separarDeLaFila([alfa, beta], {}, 2, 0);
  // Se saca la cotización de Alfa: la fila c1-0 desaparece.
  const sinAlfa = sacarPapel(sep.papeles, sep.elegidos, 1);
  assert.equal(dondeEstaba(matrizDe(sinAlfa.papeles), sinAlfa.papeles, 2, 0), null);
});

test("la cantidad corregida viaja con el renglón que se separa", () => {
  const conCantidad = ponerCantidad([alfa, beta], 2, 1, 4);
  const r = separarDeLaFila(conCantidad, { "c1-1": 2 }, 2, 1);
  assert.equal(r.papeles[1].renglones[1].pedir, 4);
  const lo = loElegido({ matriz: matrizDe(r.papeles), elegidos: r.elegidos, papeles: r.papeles });
  assert.deepEqual(lo[0].ajustados.map(a => a.pide), [4]);
});
