// Los subcapítulos de un capítulo (Hernán, 2/12/2026: «siempre en presupuestos
// hay capítulos y subcapítulos antes de los rubros»): la cuenta 4 / 4.1 /
// 4.1.1, lo que suma cada uno, y que un presupuesto sin subcapítulos sale
// exactamente como antes.
//
//   node --test pruebas/

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  subDe, subcapitulosDe, partesDelCapitulo, numerosDePantalla, juntosPorSubcapitulo, mismoGrupo,
  conSubcapitulos, porQueNoEseNombre, subcapituloCorrido,
} from "../src/modules/presupuestos/subcapitulos.js";
import { estructura, renglonesDe } from "../src/modules/presupuestos/estructura.js";

const rubro = (id, orden, total, mas = {}) => ({ id, capitulo: "ELECTRICA", descripcion: `rubro ${id}`, unidad: "u", cantidad: 1, precio_unitario: total, total, orden, ...mas });
const numeros = partes => partes.filas.filter(f => f.tipo === "rubro").map(f => `${f.numero} ${f.item.id}`);

test("un capítulo sin subcapítulos se numera igual que siempre, con los extras al final", () => {
  const rubros = [rubro("a", 4000, 10), rubro("x", 4001, 5, { extra: true }), rubro("b", 4002, 20)];
  const p = partesDelCapitulo(4, { nombre: "ELECTRICA" }, rubros);
  assert.deepEqual(numeros(p), ["4.1 a", "4.2 b", "4.3 x"]);
  assert.deepEqual(p.subcapitulos, []);
  assert.deepEqual(p.filas.map(f => f.tipo), ["rubro", "rubro", "extras", "rubro"]);
  assert.equal(p.filas[2].subtotal, 5);
});

test("con subcapítulos la cuenta es 4.1 y 4.1.1, y cada uno suma lo suyo", () => {
  const cap = { nombre: "ELECTRICA", subcapitulos: ["A RED", "B MEDIOS"] };
  const rubros = [
    rubro("a1", 4000, 100, { subcapitulo: "A RED" }), rubro("a2", 4001, 50, { subcapitulo: "A RED" }),
    rubro("b1", 4002, 7.25, { subcapitulo: "B MEDIOS" }),
  ];
  const p = partesDelCapitulo(4, cap, rubros);
  assert.deepEqual(numeros(p), ["4.1.1 a1", "4.1.2 a2", "4.2.1 b1"]);
  assert.deepEqual(p.subcapitulos.map(s => [s.numero, s.nombre, s.subtotal, s.rubros]), [["4.1", "A RED", 150, 2], ["4.2", "B MEDIOS", 7.25, 1]]);
  assert.equal(p.numeros.get("b1"), "4.2.1");
});

test("los rubros sueltos van primero y los subcapítulos siguen la cuenta; los extras, al final", () => {
  const cap = { nombre: "ELECTRICA", subcapitulos: ["A RED"] };
  const rubros = [
    rubro("a1", 4000, 100, { subcapitulo: "A RED" }), rubro("s1", 4001, 1), rubro("s2", 4002, 2),
    rubro("x1", 4003, 9, { extra: true }),
  ];
  const p = partesDelCapitulo(4, cap, rubros);
  assert.deepEqual(numeros(p), ["4.1 s1", "4.2 s2", "4.3.1 a1", "4.4 x1"]);
  assert.equal(p.subcapitulos[0].numero, "4.3");
  assert.deepEqual(p.enOrden.map(i => i.id), ["s1", "s2", "a1", "x1"]);
});

test("un subcapítulo sin rubros existe y se lleva su número; uno que solo está en los rubros entra al final", () => {
  const cap = { nombre: "ELECTRICA", subcapitulos: ["A RED", "VACIO"] };
  const rubros = [rubro("c1", 4000, 3, { subcapitulo: "C TABLEROS" }), rubro("a1", 4001, 100, { subcapitulo: "A RED" })];
  assert.deepEqual(subcapitulosDe(cap, rubros), ["A RED", "VACIO", "C TABLEROS"]);
  const p = partesDelCapitulo(4, cap, rubros);
  assert.deepEqual(p.subcapitulos.map(s => [s.numero, s.nombre, s.rubros]), [["4.1", "A RED", 1], ["4.2", "VACIO", 0], ["4.3", "C TABLEROS", 1]]);
  assert.deepEqual([p.subcapitulos[0].primero, p.subcapitulos[2].ultimo], [true, true]);
});

test("las flechas de un rubro llegan hasta el borde de su grupo, no del capítulo", () => {
  const cap = { nombre: "ELECTRICA", subcapitulos: ["A RED", "B MEDIOS"] };
  const rubros = [
    rubro("s1", 4000, 1), rubro("a1", 4001, 1, { subcapitulo: "A RED" }), rubro("a2", 4002, 1, { subcapitulo: "A RED" }),
    rubro("b1", 4003, 1, { subcapitulo: "B MEDIOS" }),
  ];
  const bordes = Object.fromEntries(partesDelCapitulo(4, cap, rubros).filas.filter(f => f.tipo === "rubro").map(f => [f.item.id, [f.primero, f.ultimo]]));
  assert.deepEqual(bordes, { s1: [true, true], a1: [true, false], a2: [false, true], b1: [true, true] });
  assert.equal(mismoGrupo(rubros[1], rubros[2]), true);
  assert.equal(mismoGrupo(rubros[2], rubros[3]), false);
  assert.equal(mismoGrupo(rubros[0], { ...rubros[0], extra: true }), false);
});

test("el nombre de un subcapítulo se compara sin los espacios de los bordes, y vacío es suelto", () => {
  assert.equal(subDe({ subcapitulo: "  A RED " }), "A RED");
  assert.equal(subDe({ subcapitulo: null }), "");
  assert.equal(subDe({}), "");
  assert.deepEqual(subcapitulosDe({ subcapitulos: [" A ", "", "A", null, "B"] }, []), ["A", "B"]);
});

test("al guardar el orden cada subcapítulo queda junto, y sin subcapítulos la fila no cambia", () => {
  const fila = [rubro("b1", 0, 1, { subcapitulo: "B" }), rubro("s1", 0, 1), rubro("a1", 0, 1, { subcapitulo: "A" }), rubro("b2", 0, 1, { subcapitulo: "B" }), rubro("s2", 0, 1)];
  assert.deepEqual(juntosPorSubcapitulo(fila, ["A", "B"]).map(i => i.id), ["s1", "s2", "a1", "b1", "b2"]);
  const sinSubs = [rubro("c", 0, 1), rubro("a", 0, 1, { extra: true }), rubro("b", 0, 1)];
  assert.deepEqual(juntosPorSubcapitulo(sinSubs, []).map(i => i.id), ["c", "a", "b"]);
});

test("el número de pantalla de cada rubro sale de la misma cuenta, capítulo por capítulo", () => {
  const capitulos = [{ nombre: "OBRA", orden: 1 }, { nombre: "ELECTRICA", orden: 2, subcapitulos: ["A RED"] }];
  const items = [
    { id: 1, capitulo: "OBRA", orden: 1000, total: 1 }, { id: 2, capitulo: "OBRA", orden: 1001, total: 1 },
    { id: 3, capitulo: "ELECTRICA", orden: 2000, total: 1, subcapitulo: "A RED" },
  ];
  assert.deepEqual([...numerosDePantalla(capitulos, items)], [[1, "1.1"], [2, "1.2"], [3, "2.1.1"]]);
});

test("la lista de subcapítulos de un capítulo: cambiarla, y sin ninguno el campo no queda", () => {
  const caps = [{ nombre: "OBRA", orden: 1 }, { nombre: "ELECTRICA", orden: 2, subcapitulos: ["A"] }];
  assert.deepEqual(conSubcapitulos(caps, "ELECTRICA", ["A", "B"])[1], { nombre: "ELECTRICA", orden: 2, subcapitulos: ["A", "B"] });
  assert.deepEqual(conSubcapitulos(caps, "ELECTRICA", [])[1], { nombre: "ELECTRICA", orden: 2 });
  assert.equal(conSubcapitulos(caps, "ELECTRICA", ["A", "B"])[0], caps[0]);
  assert.deepEqual(caps[1].subcapitulos, ["A"]);   // la de entrada no se toca
});

test("un nombre vacío o repetido no sirve para un subcapítulo; el propio, al renombrar, sí", () => {
  assert.match(porQueNoEseNombre(["A", "B"], "  "), /nombre/);
  assert.match(porQueNoEseNombre(["A", "B"], " B "), /ya tiene/);
  assert.equal(porQueNoEseNombre(["A", "B"], "C"), null);
  assert.equal(porQueNoEseNombre(["A", "B"], "B", "B"), null);
});

test("un subcapítulo se corre un lugar, y en el borde se queda", () => {
  assert.deepEqual(subcapituloCorrido(["A", "B", "C"], "B", -1), ["B", "A", "C"]);
  assert.deepEqual(subcapituloCorrido(["A", "B", "C"], "B", 1), ["A", "C", "B"]);
  assert.deepEqual(subcapituloCorrido(["A", "B", "C"], "A", -1), ["A", "B", "C"]);
  assert.deepEqual(subcapituloCorrido(["A", "B", "C"], "Z", 1), ["A", "B", "C"]);
});

// ── Lo que sale impreso ──

const capitulos = [{ nombre: "OBRA", orden: 1 }, { nombre: "ELECTRICA", orden: 2, subcapitulos: ["A RED", "VACIO", "B MEDIOS"] }];
const items = [
  { id: 1, capitulo: "OBRA", orden: 1000, descripcion: "pared", unidad: "m2", cantidad: 2, precio_unitario: 5, total: 10 },
  rubro("b1", 2003, 7, { subcapitulo: "B MEDIOS" }), rubro("a1", 2001, 100, { subcapitulo: "A RED" }),
  rubro("s1", 2002, 3), rubro("a2", 2004, 50, { subcapitulo: "A RED" }),
  rubro("x1", 2000, 9, { extra: true, subcapitulo: "A RED" }),
];

test("el documento sale con la misma cuenta, y un subcapítulo sin rubros no se lleva número", () => {
  const [obra, elec] = estructura({ capitulos, items });
  assert.deepEqual(obra.subcapitulos, []);
  assert.deepEqual(obra.rubros.map(r => [r.numero, r.subcapitulo]), [["1.1", ""]]);
  assert.deepEqual(elec.subcapitulos, [{ numero: "2.2", nombre: "A RED", subtotal: 150 }, { numero: "2.3", nombre: "B MEDIOS", subtotal: 7 }]);
  assert.deepEqual(elec.rubros.map(r => `${r.numero} ${r.id} [${r.subcapitulo}]`),
    ["2.1 s1 []", "2.2.1 a1 [A RED]", "2.2.2 a2 [A RED]", "2.3.1 b1 [B MEDIOS]", "2.4 x1 []"]);
  // El capítulo suma todo; lo pedido y los extras, aparte, como siempre.
  assert.deepEqual([elec.subtotal, elec.subtotalBase, elec.subtotalExtras, elec.hayExtras], [169, 160, 9, true]);
});

test("los renglones del capítulo llevan el título de cada subcapítulo antes de su primer rubro", () => {
  const [obra, elec] = estructura({ capitulos, items });
  assert.deepEqual(renglonesDe(obra).map(x => x.tipo), ["rubro"]);
  assert.deepEqual(renglonesDe(elec).map(x => (x.tipo === "rubro" ? x.r.numero : `${x.tipo}:${x.numero || ""}:${x.subtotal}:${x.rubros}`)),
    ["2.1", "sub:2.2:150:2", "2.2.1", "2.2.2", "sub:2.3:7:1", "2.3.1", "extras::9:1", "2.4"]);
});

test("un presupuesto sin subcapítulos sale como antes: la misma numeración y las mismas sumas", () => {
  const sin = items.map(({ subcapitulo: _s, ...i }) => i);
  const [, elec] = estructura({ capitulos: capitulos.map(({ subcapitulos: _s, ...c }) => c), items: sin });
  assert.deepEqual(elec.rubros.map(r => `${r.numero} ${r.id}`), ["2.1 a1", "2.2 s1", "2.3 b1", "2.4 a2", "2.5 x1"]);
  assert.deepEqual(elec.subcapitulos, []);
  assert.deepEqual(renglonesDe(elec).map(x => x.tipo), ["rubro", "rubro", "rubro", "rubro", "extras", "rubro"]);
});
