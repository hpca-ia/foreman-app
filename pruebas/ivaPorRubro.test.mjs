import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { ivaPorRubro, ivaEnRubros } from "../src/modules/presupuestos/ivaPorRubro.js";
import { totalesPresupuesto } from "../src/modules/presupuestos/honorarios.js";
import { conIvaCuadrado } from "../src/modules/controlObra/cuadrarConElPapel.js";

// Rubros inventados. Los tres de $10,03 son el caso que no cuadra solo: cada
// uno redondea su IVA a $1,50 y entre todos falta un centavo.
const rubros = [
  { id: 11, capitulo: "PRELIMINARES", descripcion: "Replanteo", total: 10.03 },
  { id: 12, capitulo: "PRELIMINARES", descripcion: "Limpieza", total: 10.03 },
  { id: 13, capitulo: "ESTRUCTURA", descripcion: "Hormigón", total: 200 },
  { id: 14, capitulo: "ESTRUCTURA", descripcion: "Curado", total: 10.03, extra: true },
];
const p15 = { iva_pct: 15 };
const suma = (l, k) => Math.round(l.reduce((s, x) => s + x[k], 0) * 100) / 100;

test("cada rubro lleva su IVA y su total con IVA, con la tasa del presupuesto", () => {
  const iva = ivaPorRubro([{ id: 1, total: 100 }, { id: 2, total: 250.5 }], p15);
  assert.equal(iva.tasa, 15);
  assert.deepEqual(iva.de({ id: 1, total: 100 }), { iva: 15, conIva: 115 });
  assert.deepEqual(iva.de({ id: 2, total: 250.5 }), { iva: 37.58, conIva: 288.08 });
});

test("LAS COLUMNAS SUMAN LO DEL PIE: el centavo que falta va al rubro más grande", () => {
  const iva = ivaPorRubro(rubros, p15);
  const pie = totalesPresupuesto(230.09, p15);
  const filas = rubros.map(r => iva.de(r));
  // Renglón por renglón, redondeando, el IVA sumaría $34,50; el pie dice $34,51.
  assert.equal(pie.iva, 34.51);
  assert.equal(suma(filas, "iva"), pie.iva);
  assert.equal(suma(filas, "conIva"), pie.total);
  assert.equal(iva.iva, pie.iva);
  assert.equal(iva.conIva, pie.total);
  // Los chicos quedan como salen de la cuenta; el centavo lo lleva el de $200.
  assert.deepEqual(filas.map(f => f.iva), [1.5, 1.5, 30.01, 1.5]);
  // Y en cada renglón, total + IVA = total con IVA.
  rubros.forEach((r, k) => assert.equal(Math.round((r.total + filas[k].iva) * 100) / 100, filas[k].conIva));
});

test("es el mismo número con el que el rubro entra a la obra", () => {
  const iva = ivaPorRubro(rubros, p15);
  const { totales } = conIvaCuadrado(rubros.map(r => r.total), 15, totalesPresupuesto(230.09, p15).total);
  assert.deepEqual(rubros.map(r => iva.de(r).conIva), totales);
});

test("el orden en que llegan los rubros no cambia a cuál le toca el centavo", () => {
  const iguales = [{ id: 3, total: 10.03 }, { id: 1, total: 10.03 }, { id: 2, total: 10.03 }];
  const a = ivaPorRubro(iguales, p15);
  const b = ivaPorRubro([...iguales].reverse(), p15);
  for (const r of iguales) assert.deepEqual(a.de(r), b.de(r));
  // Con los tres iguales, le toca al de id más bajo.
  assert.deepEqual(a.de({ id: 1 }), { iva: 1.51, conIva: 11.54 });
  assert.deepEqual(a.de({ id: 2 }), { iva: 1.5, conIva: 11.53 });
});

test("un capítulo, lo pedido y sus extras: cada grupo con lo suyo", () => {
  const iva = ivaPorRubro(rubros, p15);
  const estructura = rubros.filter(r => r.capitulo === "ESTRUCTURA");
  assert.deepEqual(iva.suma(estructura), { total: 210.03, iva: 31.51, conIva: 241.54 });
  assert.deepEqual(iva.suma(estructura.filter(r => !r.extra)), { total: 200, iva: 30.01, conIva: 230.01 });
  assert.deepEqual(iva.suma(estructura.filter(r => r.extra)), { total: 10.03, iva: 1.5, conIva: 11.53 });
  assert.deepEqual(iva.suma([]), { total: 0, iva: 0, conIva: 0 });
});

test("los honorarios del pie no son rubros: su IVA sigue al final, con ellos", () => {
  const conHonorarios = { iva_pct: 15, honorarios: [{ nombre: "Honorarios de administración", tipo: "pct", valor: 10 }] };
  const iva = ivaPorRubro(rubros, conHonorarios);
  const pie = totalesPresupuesto(230.09, conHonorarios);
  assert.equal(iva.iva, 34.51);                       // solo el de los rubros
  assert.equal(pie.iva, 37.97);                       // rubros más honorarios
  // Lo que el pie tiene de más es el IVA de los honorarios ($23,01 al 15 %).
  assert.equal(Math.round((pie.iva - iva.iva) * 100) / 100, 3.46);
  assert.equal(Math.round((pie.subtotal + pie.honorarios_monto + pie.iva) * 100) / 100, pie.total);
});

test("con tasa cero no hay nada que sumar", () => {
  const iva = ivaPorRubro(rubros, { iva_pct: 0 });
  assert.deepEqual(iva.de(rubros[2]), { iva: 0, conIva: 200 });
  assert.equal(iva.iva, 0);
});

test("un rubro que el presupuesto no conoce no inventa IVA", () => {
  const iva = ivaPorRubro(rubros, p15);
  assert.deepEqual(iva.de({ id: 999, total: 50 }), { iva: 0, conIva: 50 });
});

test("al final o en cada rubro: lo dice lo que eligió el presupuesto, y por defecto va al final", () => {
  assert.equal(ivaEnRubros({ exportacion: { ivaEnRubros: true } }), true);
  assert.equal(ivaEnRubros({ exportacion: { conIva: true } }), false);
  assert.equal(ivaEnRubros({}), false);
  assert.equal(ivaEnRubros(null), false);
});


test("el selector del IVA está arriba, junto al total, y también al pie: es el mismo", () => {
  const pantalla = readFileSync(new URL("../src/modules/ModuloPresupuestos.jsx", import.meta.url), "utf8");
  // Escrito una sola vez…
  assert.equal(pantalla.split('className="donde-va-el-iva"').length - 1, 1);
  // …y puesto en los dos lugares: al lado del total de arriba y al lado del % del pie.
  assert.match(pantalla, /Total: \$\{fmt\(presupuestoActivo\.total\)\}<\/span>[\s\S]{0,400}selectorDeIva\("arriba"\)/);
  assert.match(pantalla, /<span style=\{\{fontSize:11\}\}>%<\/span>[\s\S]{0,400}selectorDeIva\("pie"\)/);
});
