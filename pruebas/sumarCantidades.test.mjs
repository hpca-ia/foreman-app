// Presupuestos: sumar las cantidades de unos rubros a otro rubro.
// Hernán, 02/01/2027: «En presupuestos quiero sumar cantidades de rubros para
// sumarlas a otro rubro». Todos los datos son inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const S = await import("../src/modules/presupuestos/sumarCantidades.js");
const leer = ruta => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");

const PAREDES = [
  { id: 1, descripcion: "Mampostería pared norte", unidad: "m2", cantidad: 20.5 },
  { id: 2, descripcion: "Mampostería pared sur", unidad: "m2", cantidad: "14.5" },
];

test("la cuenta: lo que suman, lo que ya tiene el rubro y en cuánto queda", () => {
  const c = S.cuentaDeLaSuma(PAREDES, { id: 9, descripcion: "Enlucido", unidad: "m2", cantidad: 10 });
  assert.deepEqual(c, { cuantos: 2, suma: 35, tiene: 10, queda: 45, unidades: ["m2"], distintas: false });
  // Sin rubro elegido todavía: ya se sabe cuánto suman.
  assert.deepEqual(S.cuentaDeLaSuma(PAREDES), { cuantos: 2, suma: 35, tiene: 0, queda: 35, unidades: ["m2"], distintas: false });
  // Sin nada marcado no hay cuenta.
  assert.equal(S.cuentaDeLaSuma([], { id: 9, cantidad: 3 }).cuantos, 0);
});

test("sin ruido de decimales, y una cantidad vacía o mal escrita vale cero", () => {
  assert.equal(S.cuentaDeLaSuma([{ id: 1, cantidad: 0.1 }, { id: 2, cantidad: 0.2 }]).suma, 0.3);
  assert.equal(S.cuentaDeLaSuma([{ id: 1, cantidad: 1.005 }, { id: 2, cantidad: 2.0051 }], { id: 3, cantidad: 0.0049 }).queda, 3.015);
  assert.equal(S.cuentaDeLaSuma([{ id: 1, cantidad: "" }, { id: 2, cantidad: null }, { id: 3, cantidad: "abc" }, { id: 4, cantidad: 4 }]).suma, 4);
});

test("un rubro no se suma a sí mismo, y las unidades distintas se avisan sin frenar", () => {
  const destino = { id: 2, unidad: "m2", cantidad: 14.5 };
  assert.deepEqual(S.cuentaDeLaSuma(PAREDES, destino), { cuantos: 1, suma: 20.5, tiene: 14.5, queda: 35, unidades: ["m2"], distintas: false });
  // «M2» y «m2» son la misma; «u» no.
  assert.equal(S.cuentaDeLaSuma([{ id: 1, unidad: "M2", cantidad: 1 }, { id: 2, unidad: " m2 ", cantidad: 1 }]).distintas, false);
  const mezcla = S.cuentaDeLaSuma([{ id: 1, unidad: "m2", cantidad: 1 }, { id: 2, unidad: "u", cantidad: 2 }]);
  assert.deepEqual([mezcla.suma, mezcla.distintas, mezcla.unidades], [3, true, ["m2", "u"]]);
  // La del que las recibe también cuenta; una unidad sin escribir no avisa.
  assert.equal(S.cuentaDeLaSuma(PAREDES, { id: 9, unidad: "ml", cantidad: 0 }).distintas, true);
  assert.equal(S.cuentaDeLaSuma(PAREDES, { id: 9, unidad: "", cantidad: 0 }).distintas, false);
});

test("cómo se lee una cantidad y lo que dice el aviso", () => {
  assert.equal(S.cantidadLeida(35), "35");
  assert.equal(S.cantidadLeida(12.5), "12,5");
  assert.equal(S.cantidadLeida("0.3000"), "0,3");
  assert.equal(S.avisoDeLaSuma({ cuantos: 2, antes: 10, ahora: 45, numero: "3.02" }), "El rubro 3.02 pasó de 10 a 45, con las cantidades de 2 rubros.");
  assert.equal(S.avisoDeLaSuma({ cuantos: 1, antes: "", ahora: 20.5 }), "El rubro pasó de 0 a 20,5, con las cantidades de 1 rubro.");
});

test("en la pantalla: es el tercer modo de la barra, la cuenta se ve antes de hacerla y se puede deshacer", () => {
  const p = leer("src/modules/ModuloPresupuestos.jsx");
  assert.match(p, /\["mover","Mover","modo-mover"\],\["duplicar","Duplicar","modo-duplicar"\],\["sumar","Sumar cantidades","modo-sumar"\]/);
  // El rubro que las recibe se toca en su fila: nada de listas desplegables.
  assert.match(p, /<button className="sumar-aca" aria-pressed=\{sumarEn\?\.id===item\.id\} onClick=\{\(\)=>setSumarEn\(\{id:item\.id,numero:f\.numero\}\)\}/);
  assert.match(p, /\{sumando && moviendo\.length > 0 && !marcado\(item\.id\) && \(/);
  // Mientras se suma no hay dónde «soltar»: ni en las filas ni en los títulos.
  assert.match(p, /\{!sumando && moviendo\.length > 0 && \(copiando \|\| !marcado\(item\.id\)\) && \(/);
  assert.match(p, /\{moviendo\.length>0&&!sumando&&\(\s+<button className="mover-aca"/);
  assert.match(p, /\{moviendo\.length>0&&!sumando&&\(\s+<button className="mover-al-subcapitulo"/);
  // La cuenta, con las cantidades de ahora, y los dos resultados escritos en su botón.
  assert.match(p, /const hoy=moviendo\.map\(m=>items\.find\(i=>i\.id===m\.id\)\)\.filter\(Boolean\);/);
  assert.match(p, /Sumarle: queda en \{cantidadLeida\(c\.queda\)\}/);
  assert.match(p, /\{c\.tiene!==0&&<button className="que-sea-la-suma"/);
  // No pregunta con ventanas; se deshace desde el aviso de abajo.
  const f = p.slice(p.indexOf("async function sumarCantidadesA("), p.indexOf("async function sumarCantidadesA(") + 1400);
  assert.ok(!/confirm\(|alert\(|prompt\(/.test(f));
  assert.match(f, /if \(!puedeEditar \|\| bloqueado\) return;/);
  assert.match(f, /await actualizarItemMulti\(destino\.id, \{ cantidad \}\);/);
  assert.match(f, /await actualizarItemMulti\(destino\.id, \{ cantidad: antes \}\);/);
  // Los marcados no se tocan: solo cambia el rubro que las recibe.
  assert.equal((f.match(/actualizarItemMulti\(/g) || []).length, 2);
  // Al soltar la selección, vuelve a «mover».
  assert.match(p, /if \(!moviendo\.length\) \{ setCopiando\(false\); setSumando\(false\); setSumarEn\(null\); \}/);
});
