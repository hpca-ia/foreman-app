import test from "node:test";
import assert from "node:assert/strict";
import { correrMarcados, llevarMarcados } from "../src/modules/presupuestos/moverEnGrupo.js";

// Mover varios capítulos juntos: el bloque se mueve entero, sin mezclarse y
// sin cambiar el orden entre los marcados.

const L = ["A", "B", "C", "D", "E", "F"];

test("subir un bloque contiguo lo corre un lugar", () => {
  assert.deepEqual(correrMarcados(L, ["C", "D"], -1), ["A", "C", "D", "B", "E", "F"]);
});

test("bajar un bloque contiguo lo corre un lugar", () => {
  assert.deepEqual(correrMarcados(L, ["C", "D"], 1), ["A", "B", "E", "C", "D", "F"]);
});

test("marcados sueltos suben cada uno un lugar, sin saltarse entre ellos", () => {
  assert.deepEqual(correrMarcados(L, ["B", "E"], -1), ["B", "A", "C", "E", "D", "F"]);
});

test("en el borde, el bloque se queda quieto", () => {
  assert.deepEqual(correrMarcados(L, ["A", "B"], -1), L);
  assert.deepEqual(correrMarcados(L, ["E", "F"], 1), L);
});

test("al principio y al final, en su orden", () => {
  assert.deepEqual(llevarMarcados(L, ["E", "C"], "A"), ["C", "E", "A", "B", "D", "F"]);
  assert.deepEqual(llevarMarcados(L, ["B", "D"], null), ["A", "C", "E", "F", "B", "D"]);
});

test("soltados antes de otro capítulo, quedan juntos ahí", () => {
  assert.deepEqual(llevarMarcados(L, ["E", "F"], "B"), ["A", "E", "F", "B", "C", "D"]);
});

test("no se pierde ni se duplica ninguno", () => {
  const r = llevarMarcados(L, ["A", "D", "F"], "C");
  assert.deepEqual([...r].sort(), [...L].sort());
});

// UN CAPÍTULO NUEVO ENTRA AL FINAL (Hernán, 1/12/2026: «el que agrego primero
// debe quedar primero en la lista, el segundo segundo»).
import { conCapituloNuevo, lugarDelRubroNuevo } from "../src/modules/presupuestos/moverEnGrupo.js";
import { readFileSync } from "node:fs";

test("los capítulos agregados de a uno quedan en el orden en que se agregaron", () => {
  let lista = [];
  for (const n of ["PRELIMINARES", "ESTRUCTURA", "ACABADOS"]) lista = conCapituloNuevo(lista, n);
  assert.deepEqual(lista, [{ nombre: "PRELIMINARES", orden: 1 }, { nombre: "ESTRUCTURA", orden: 2 }, { nombre: "ACABADOS", orden: 3 }]);
});

test("en un presupuesto que ya tiene capítulos, el nuevo va al final y los demás no se mueven", () => {
  // Con huecos en la numeración (1, 8, 9), como quedaban los viejos: se endereza.
  const antes = [{ nombre: "A", orden: 1 }, { nombre: "B", orden: 8 }, { nombre: "C", orden: 9 }];
  const r = conCapituloNuevo(conCapituloNuevo(antes, "X"), "Y");
  assert.deepEqual(r.map(c => c.nombre), ["A", "B", "C", "X", "Y"]);
  assert.deepEqual(r.map(c => c.orden), [1, 2, 3, 4, 5]);
  assert.deepEqual(antes.map(c => c.orden), [1, 8, 9], "no cambia la lista que recibe");
});

test("la pantalla agrega el capítulo con esa regla, y no arriba", () => {
  const s = readFileSync(new URL("../src/modules/ModuloPresupuestos.jsx", import.meta.url), "utf8");
  assert.match(s, /const reordenados = conCapituloNuevo\(capitulosActivos, trimmed\);/);
  assert.doesNotMatch(s, /\[\{ nombre:trimmed \}, \.\.\.capitulosActivos\]/);
});

// UN RUBRO NUEVO ENTRA AL FINAL DE SU CAPÍTULO (Hernán, 1/12/2026: igual que
// los capítulos, en el orden en que se agregan).
test("los rubros agregados de a uno quedan en el orden en que se agregaron", () => {
  const cap = 3, rubros = [];
  for (const d of ["Replanteo", "Excavación", "Relleno"]) rubros.push({ descripcion: d, orden: cap * 1000 + lugarDelRubroNuevo(rubros) });
  assert.deepEqual(rubros.map(r => r.orden), [3000, 3001, 3002]);
});

test("un rubro nuevo va después del último, aunque haya huecos o el orden venga como texto", () => {
  assert.equal(lugarDelRubroNuevo([]), 0);
  assert.equal(lugarDelRubroNuevo([{ orden: 2000 }, { orden: "2007" }, { orden: 2003 }]), 8);
  assert.equal(lugarDelRubroNuevo([{ orden: null }]), 1);
});

test("la pantalla agrega el rubro al final y ya no corre a los demás", () => {
  const s = readFileSync(new URL("../src/modules/ModuloPresupuestos.jsx", import.meta.url), "utf8");
  assert.match(s, /const orden = capOrden \* 1000 \+ lugarDelRubroNuevo\(delCap\);/);
  assert.doesNotMatch(s, /const corridos/);
});

// LAS HOJAS COMO BLOQUES: un capítulo se mueve dentro de su hoja y las hojas
// se mueven enteras.
import { juntarPorHoja, correrEnSuHoja, llevarEnSuHoja, moverHoja } from "../src/modules/presupuestos/moverEnGrupo.js";

const H = ["CASA · A", "CASA · B", "CASA · C", "CUIDADOR · D", "CUIDADOR · E", "EXTERIOR · F"];

test("una hoja desordenada se junta sin cambiar el orden de las hojas", () => {
  assert.deepEqual(juntarPorHoja(["CASA · A", "CUIDADOR · D", "CASA · B", "CUIDADOR · E"]),
    ["CASA · A", "CASA · B", "CUIDADOR · D", "CUIDADOR · E"]);
});

test("un capítulo no se pasa a otra hoja al subirlo o bajarlo", () => {
  assert.deepEqual(correrEnSuHoja(H, ["CUIDADOR · D"], -1), H);          // ya es el primero de su hoja
  assert.deepEqual(correrEnSuHoja(H, ["CASA · C"], 1), H);               // ya es el último de su hoja
  assert.deepEqual(correrEnSuHoja(H, ["CUIDADOR · E"], -1),
    ["CASA · A", "CASA · B", "CASA · C", "CUIDADOR · E", "CUIDADOR · D", "EXTERIOR · F"]);
});

test("al principio y al final, de su hoja", () => {
  assert.deepEqual(llevarEnSuHoja(H, ["CASA · C"], "inicio"), ["CASA · C", "CASA · A", "CASA · B", "CUIDADOR · D", "CUIDADOR · E", "EXTERIOR · F"]);
  assert.deepEqual(llevarEnSuHoja(H, ["CUIDADOR · D"], "final"), ["CASA · A", "CASA · B", "CASA · C", "CUIDADOR · E", "CUIDADOR · D", "EXTERIOR · F"]);
});

test("una hoja se mueve entera, con sus capítulos en su orden", () => {
  assert.deepEqual(moverHoja(H, "CUIDADOR", -1), ["CUIDADOR · D", "CUIDADOR · E", "CASA · A", "CASA · B", "CASA · C", "EXTERIOR · F"]);
  assert.deepEqual(moverHoja(H, "EXTERIOR", 1), H);
});

// LLEVAR VARIOS RUBROS A UN CAPÍTULO, DE UNA (Hernán, 1/12/2026: «seleccionar
// rubros de otros capítulos para mover a otros capítulos… varias selecciones,
// no de una en una»). El destino puede estar vacío.
import { alFinalDelCapitulo } from "../src/modules/presupuestos/moverEnGrupo.js";

const R = [
  { id: 1, capitulo: "VIEJO A", orden: 14000 }, { id: 2, capitulo: "VIEJO A", orden: 14001 }, { id: 3, capitulo: "VIEJO A", orden: 14002 },
  { id: 4, capitulo: "VIEJO B", orden: 15000 }, { id: 5, capitulo: "VIEJO B", orden: 15001 },
  { id: 6, capitulo: "CON RUBROS", orden: 2000 }, { id: 7, capitulo: "CON RUBROS", orden: 2001 },
];

test("rubros de dos capítulos entran juntos a uno vacío, en el orden que tenían", () => {
  // Marcados en otro orden: no importa cuál se tocó primero.
  assert.deepEqual(alFinalDelCapitulo(R, [5, 1, 3], "DEL CLIENTE"), { cambian: [1, 3, 5], fila: [1, 3, 5] });
});

test("en un capítulo con rubros entran al final, y los que estaban no se mueven", () => {
  assert.deepEqual(alFinalDelCapitulo(R, [4, 2], "CON RUBROS"), { cambian: [2, 4], fila: [6, 7, 2, 4] });
});

test("un marcado que ya era de ese capítulo pasa al final sin cambiar de capítulo", () => {
  assert.deepEqual(alFinalDelCapitulo(R, [6, 4], "CON RUBROS"), { cambian: [4], fila: [7, 6, 4] });
});

test("al llevar rubros a un capítulo no se pierde ni se duplica ninguno", () => {
  const { fila } = alFinalDelCapitulo(R, [1, 2, 3, 4, 5, 6, 7], "CON RUBROS");
  assert.deepEqual([...fila].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7]);
  // Uno que ya no existe (lo borró otro mientras estaba marcado) no entra ni rompe.
  assert.deepEqual(alFinalDelCapitulo(R, [1, 99], "DEL CLIENTE"), { cambian: [1], fila: [1] });
  // Y el orden puede venir como texto.
  assert.deepEqual(alFinalDelCapitulo([{ id: 1, capitulo: "A", orden: "10" }, { id: 2, capitulo: "A", orden: "9" }], [1, 2], "B").fila, [2, 1]);
});

test("la pantalla lleva los marcados al capítulo desde su título y desde la barra de abajo", () => {
  const s = readFileSync(new URL("../src/modules/ModuloPresupuestos.jsx", import.meta.url), "utf8");
  assert.match(s, /const \{ cambian, fila \} = alFinalDelCapitulo\(items, ids, destino\);/);
  // En el título de cada capítulo, también de uno vacío: fuera de la tabla de rubros.
  const titulo = s.indexOf('className="mover-aca"'), tabla = s.indexOf('<div className="pres-tabla">');
  assert.ok(titulo > 0 && titulo < tabla, "«Mover acá» va en la cabeza del capítulo, antes de la tabla");
  assert.match(s, /await llevarRubrosAlCapitulo\(ms,cap\.nombre\)/);
  assert.match(s, /className="barra-de-marcados"/);
  assert.match(s, /await llevarRubrosAlCapitulo\(ms,destino\)/);
  // «acá», sobre una fila, sigue como estaba.
  assert.match(s, /await moverRubrosJuntoA\(ms,item\)/);
});
