// El membrete con dos logos (Hernán, 2/12/2026: «al exportar se puede poner un
// logo... quiero la opción de poner dos logos... el segundo es una
// colaboración»). El segundo va al lado del primero; con uno solo, el
// documento sale con las cuentas de siempre.
//
//   node --test pruebas/

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { segundoLogo, alElegirElPrimero, dosLogosEnElPdf, dosLogosEnElExcel, AIRE_DE_LA_RAYA, AIRE_EN_EL_EXCEL } from "../src/modules/presupuestos/logosDelMembrete.js";

const codigoDe = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const cerca = (a, b, que) => assert.ok(Math.abs(a - b) < 0.01, `${que}: ${a} no es ${b}`);
// La hoja A4 del presupuesto: 595,28 de ancho y 48 de margen.
const HOJA = { izquierda: 48, arriba: 40, ancho: 595.28 - 96 };
const APAISADO = { width: 600, height: 200 }, CUADRADO = { width: 300, height: 300 }, ANCHO = { width: 900, height: 150 };
const LOGOS = [{ id: "empresa", nombre: "La oficina" }, { id: "logos/1-socio.png", nombre: "Socio" }, { id: "logos/2-otro.png", nombre: "Otro" }];

test("el segundo logo es el elegido; sin elegir, borrado o igual al primero, no hay segundo", () => {
  assert.equal(segundoLogo("logos/1-socio.png", LOGOS[0], LOGOS), LOGOS[1]);
  assert.equal(segundoLogo("", LOGOS[0], LOGOS), null);
  assert.equal(segundoLogo("logos/9-borrado.png", LOGOS[0], LOGOS), null);
  assert.equal(segundoLogo("empresa", LOGOS[0], LOGOS), null);
});

test("con «Sin logo» arriba, el segundo elegido sigue valiendo: sale él solo", () => {
  assert.equal(segundoLogo("logos/1-socio.png", null, LOGOS), LOGOS[1]);
});

test("tocar de primero el logo que estaba de segundo los cruza, y no se pierde ninguno", () => {
  assert.deepEqual(alElegirElPrimero("logos/1-socio.png", { primero: "empresa", segundo: "logos/1-socio.png" }), { primero: "logos/1-socio.png", segundo: "empresa" });
  // Arriba estaba «Sin logo»: no hay con qué cruzarlo.
  assert.deepEqual(alElegirElPrimero("logos/1-socio.png", { primero: "ninguno", segundo: "logos/1-socio.png" }), { primero: "logos/1-socio.png", segundo: "" });
});

test("tocar otro logo de primero no cambia el segundo", () => {
  assert.deepEqual(alElegirElPrimero("logos/2-otro.png", { primero: "empresa", segundo: "logos/1-socio.png" }), { primero: "logos/2-otro.png", segundo: "logos/1-socio.png" });
  assert.deepEqual(alElegirElPrimero("logos/2-otro.png", { primero: "empresa", segundo: "" }), { primero: "logos/2-otro.png", segundo: "" });
});

test("en el PDF van uno al lado del otro, cada uno del tamaño del logo solo", () => {
  const { piezas, raya, alto } = dosLogosEnElPdf([APAISADO, CUADRADO], HOJA);
  // El apaisado llena los 140 de ancho; el cuadrado, los 50 de alto: lo mismo que solos.
  cerca(piezas[0].w, 140, "ancho del primero"); cerca(piezas[0].h, 140 / 3, "alto del primero");
  cerca(piezas[1].w, 50, "ancho del segundo"); cerca(piezas[1].h, 50, "alto del segundo");
  // El primero arranca en el margen, como siempre.
  assert.equal(piezas[0].x, 48);
  cerca(raya.x, 48 + 140 + AIRE_DE_LA_RAYA, "la raya");
  cerca(piezas[1].x, raya.x + AIRE_DE_LA_RAYA, "el segundo");
  assert.equal(alto, 50);
});

test("quedan centrados a la misma altura, y la raya va de arriba abajo", () => {
  const { piezas, raya, alto } = dosLogosEnElPdf([APAISADO, CUADRADO], HOJA);
  const centro = p => p.y + p.h / 2;
  cerca(centro(piezas[0]), centro(piezas[1]), "los centros");
  cerca(centro(piezas[0]), 40 + alto / 2, "el centro de la fila");
  assert.deepEqual([raya.desde, raya.hasta], [40, 40 + alto]);
});

test("si el texto del membrete no les deja lugar, se achican los dos por igual y no lo pisan", () => {
  const sinTexto = dosLogosEnElPdf([ANCHO, ANCHO], HOJA);
  cerca(sinTexto.piezas[0].w, 140, "sin texto no se achican");
  // Con un texto corto entran igual.
  cerca(dosLogosEnElPdf([ANCHO, ANCHO], { ...HOJA, anchoTexto: 150 }).piezas[0].w, 140, "con texto corto no se achican");
  const conTexto = dosLogosEnElPdf([ANCHO, ANCHO], { ...HOJA, anchoTexto: 260 });
  const [a, b] = conTexto.piezas;
  assert.ok(a.w < 140 && Math.abs(a.w - b.w) < 0.01, "los dos por igual");
  cerca(a.w / a.h, 6, "sin deformarse");
  const dondeEmpiezaElTexto = 48 + HOJA.ancho - 260;
  assert.ok(b.x + b.w <= dondeEmpiezaElTexto - 17.99, "queda aire antes del texto");
});

test("por más largo que sea el texto, no bajan de la mitad", () => {
  const { piezas } = dosLogosEnElPdf([ANCHO, ANCHO], { ...HOJA, anchoTexto: 480 });
  cerca(piezas[0].w, 70, "la mitad");
});

test("en el Excel el primero queda donde va el logo solo, y el segundo después", () => {
  const [a, b] = dosLogosEnElExcel([APAISADO, CUADRADO]);
  // 600×200 en la caja de 190×60 son 180×60; el cuadrado, 60×60.
  assert.deepEqual(a.ext, { width: 180, height: 60 });
  assert.deepEqual(b.ext, { width: 60, height: 60 });
  assert.deepEqual(a.tl, { nativeCol: 0, nativeColOff: 10500, nativeRow: 0, nativeRowOff: 72000 });
  // El segundo cae en la columna B: 49 pixeles más allá empieza a contar.
  const x = 10500 + (180 + AIRE_EN_EL_EXCEL) * 9525;
  assert.deepEqual(b.tl, { nativeCol: 1, nativeColOff: x - 49 * 9525, nativeRow: 0, nativeRowOff: 72000 });
});

test("en el Excel, un primer logo muy angosto deja al segundo todavía en la columna A", () => {
  const [, b] = dosLogosEnElExcel([{ width: 60, height: 300 }, CUADRADO]);
  assert.equal(b.tl.nativeCol, 0);
  assert.equal(b.tl.nativeColOff, 10500 + (12 + AIRE_EN_EL_EXCEL) * 9525);
});

test("en el Excel, el más bajo se centra contra el más alto, pasando de fila si hace falta", () => {
  const [a, b] = dosLogosEnElExcel([ANCHO, CUADRADO]);
  // 900×150 son 190×31,67: le faltan 14,17 pixeles arriba para quedar centrado.
  const y = 72000 + Math.round(((60 - 190 / 6) / 2) * 9525);
  assert.ok(y > 16 * 12700, "pasa de la primera fila");
  assert.deepEqual([a.tl.nativeRow, a.tl.nativeRowOff], [1, y - 16 * 12700]);
  assert.deepEqual([b.tl.nativeRow, b.tl.nativeRowOff], [0, 72000]);
});

test("los dos logos, uno al lado del otro en el Excel, entran antes del texto del membrete", () => {
  // El caso más ancho: los dos llenan sus 190 pixeles. Las columnas A y B suman 455.
  const [a, b] = dosLogosEnElExcel([ANCHO, ANCHO]);
  const derecha = (b.tl.nativeCol ? 49 * 9525 : 0) + b.tl.nativeColOff + b.ext.width * 9525;
  assert.ok(derecha <= 455 * 9525, `llega hasta ${derecha / 9525} pixeles`);
  assert.equal(a.tl.nativeColOff, 10500);
});

test("las medidas que se repiten acá siguen siendo las del documento", () => {
  const doc = codigoDe("../src/modules/presupuestos/documentoPresupuesto.js");
  assert.ok(doc.includes("ws.columns = [{ width: 7 }, { width: 58 },"), "la columna A mide 7 y la B, 58");
  assert.ok(doc.includes("for (let r = 1; r <= 5; r++) ws.getRow(r).height = 16;"), "las filas del membrete miden 16");
});

test("con un solo logo, el PDF y el Excel lo ponen con las cuentas de siempre", () => {
  const doc = codigoDe("../src/modules/presupuestos/documentoPresupuesto.js");
  assert.ok(doc.includes(`const esc = Math.min(140 / uno.width, 50 / uno.height);
    doc.addImage(uno.dataUrl, "PNG", M, 40, uno.width * esc, uno.height * esc);`), "el PDF");
  assert.ok(doc.includes(`const esc = Math.min(190 / uno.width, 60 / uno.height);
    ws.addImage(id, { tl: { col: 0.15, row: 0.4 }, ext: { width: uno.width * esc, height: uno.height * esc } });`), "el Excel");
  // Las cuentas de dos logos se usan solo cuando están los dos.
  assert.equal(doc.split("if (logo && logo2) {").length - 1, 2);
});

test("el segundo logo se guarda con el presupuesto, y no con lo predeterminado de la oficina", () => {
  const pantalla = codigoDe("../src/modules/presupuestos/ExportarPresupuesto.jsx");
  assert.ok(pantalla.includes("...(logo2Sel ? { logo2: logo2Sel } : {}),"), "se guarda solo si hay");
  assert.ok(pantalla.includes("guardarPredeterminados({ plantilla, formato, logo: logoSel, validez, conIva, membrete, firma, aceptacion }, currentUser?.id)"), "lo predeterminado no lo lleva");
  assert.ok(/\}, \[cargado, plantilla, formato, logoSel, logo2Sel, /.test(pantalla), "se guarda solo al cambiarlo");
});
