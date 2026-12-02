import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { calcular, leerNumero, paraLeer, paraPegar, paraSeguir, dentroDeLaPantalla } from "../src/modules/presupuestos/calculadora.js";

// LA CALCULADORA DEL PRESUPUESTO (Hernán, 1/12/2026: «calculadora en
// presupuestos como widget»).

const da = (texto, valor) => assert.deepEqual(calcular(texto), { valor }, texto);

test("suma, resta, multiplica y divide, con la multiplicación primero", () => {
  da("2+3", 5); da("10-4", 6); da("6*7", 42); da("9/3", 3);
  da("2+3*4", 14); da("(2+3)*4", 20); da("100-20-30", 50); da("100/4/5", 5);
  da("-5+8", 3); da("3*-2", -6); da("2*(3+(4-1))", 12);
});

test("los signos de la pantalla y los del teclado son los mismos", () => {
  da("12,5 × 3,2 + 40", 80); da("12.5*3.2+40", 80); da("12,5 x 3,2 + 40", 80);
  da("9 ÷ 3", 3); da("9 : 3", 3); da("10 − 4", 6);
});

test("sin los restos de la coma flotante", () => {
  da("0,1+0,2", 0.3); da("1,1*3", 3.3); da("0,07*100", 7); da("3,45*2,5", 8.625);
});

test("el porcentaje es el de una calculadora de mano", () => {
  da("200+15%", 230);        // el 15 % de lo que venía
  da("200-15%", 170);
  da("200*15%", 30);
  da("15%", 0.15);
  da("1250,40+15%", 1437.96);   // el IVA de un subtotal
  da("100+10%+10%", 121);
});

test("un número copiado de la pantalla, con sus miles, se entiende", () => {
  assert.equal(leerNumero("1.234,56"), 1234.56);
  assert.equal(leerNumero("1,234.56"), 1234.56);
  assert.equal(leerNumero("1.234.567"), 1234567);
  assert.equal(leerNumero("12,5"), 12.5);
  assert.equal(leerNumero("12.5"), 12.5);
  assert.equal(leerNumero("1.2.3,4,5"), null);
  da("1.234,56*2", 2469.12);
});

test("a medio escribir no hay resultado, y tampoco es un error", () => {
  for (const t of ["", "   ", "12*", "12+", "(3+", "-", "5*(", ",", "12+,"]) assert.equal(calcular(t), null, JSON.stringify(t));
  da("(3+4", 7);             // sin cerrar al final se da por cerrado
  da("2(3+4)", 14);          // y pegado a un paréntesis, multiplica
});

test("lo que no es una cuenta se rechaza, y nunca se ejecuta", () => {
  for (const t of ["hola", "2+a", "alert(1)", "2**3", "3)", "()", "2+*3", "process.exit()", "1;2", "5$"]) {
    assert.deepEqual(calcular(t), { error: "No entiendo esa cuenta" }, t);
  }
  assert.deepEqual(calcular("5/0"), { error: "No se puede dividir para cero" });
  assert.deepEqual(calcular("5/(2-2)"), { error: "No se puede dividir para cero" });
  const s = readFileSync(new URL("../src/modules/presupuestos/calculadora.js", import.meta.url), "utf8").replace(/\/\/.*$/gm, "");
  assert.doesNotMatch(s, /\beval\s*\(|new Function|Function\s*\(/);
});

test("se lee con los miles y la coma de acá, y se pega como lo aceptan las casillas", () => {
  assert.equal(paraLeer(1234.5), "1.234,5");
  assert.equal(paraLeer(0.3), "0,3");
  assert.equal(paraLeer(80), "80");
  assert.equal(paraPegar(1234.5), "1234.5");     // sin miles y con punto: así entra en una casilla de número
  assert.equal(paraPegar(1437.96), "1437.96");
  assert.equal(paraPegar(2 / 3), "0.666667");
  assert.equal(paraSeguir(1234.5), "1234,5");
  da(`${paraSeguir(1234.5)}*2`, 2469);
});

test("arrastrada, la calculadora nunca sale de la pantalla", () => {
  const caja = { left: 700, top: 300, width: 250, height: 380 }, ventana = { ancho: 1000, alto: 760 };
  const libre = dentroDeLaPantalla(caja, { x: 0, y: 0 }, { x: -200, y: -100 }, ventana);
  assert.deepEqual(libre, { x: -200, y: -100 });
  // A la derecha y abajo no pasa del borde (con su margen de 8).
  assert.deepEqual(dentroDeLaPantalla(caja, { x: 0, y: 0 }, { x: 500, y: 500 }, ventana), { x: 42, y: 72 });
  // A la izquierda y arriba tampoco, y cuenta desde donde ya estaba corrida.
  assert.deepEqual(dentroDeLaPantalla({ ...caja, left: 500, top: 200 }, { x: -200, y: -100 }, { x: -900, y: -900 }, ventana), { x: -692, y: -292 });
  // En una pantalla más chica que la calculadora queda pegada arriba a la izquierda.
  assert.deepEqual(dentroDeLaPantalla({ left: 50, top: 50, width: 250, height: 380 }, { x: 0, y: 0 }, { x: 30, y: 30 }, { ancho: 200, alto: 300 }), { x: -42, y: -42 });
});
