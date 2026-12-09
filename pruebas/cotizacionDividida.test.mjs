// La cotización que viene dividida entra con sus capítulos y subcapítulos
// (Hernán, 2/12/2026: «no las leyó como subcapítulos… están en dos hojas y no
// las divide»). Cada hoja va a un capítulo y cada sección (A, B, C…) a un
// subcapítulo; el tercer nivel de títulos no entra: eligió juntarlo en su
// sección.
//
//   node --test pruebas/

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hojaDe, seccionDe, divisionDe, planDeEntrada, PEDIDO_DE_TITULOS } from "../src/modules/presupuestos/cotizacionDividida.js";
import { partesDelCapitulo } from "../src/modules/presupuestos/subcapitulos.js";

const codigoDe = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const leido = (descripcion, hoja, seccion, precio = 10) => ({ descripcion, unidad: "u", cantidad: 1, precio_unitario: precio, hoja, seccion });

// Dos hojas, con secciones en cada una; un rubro de la primera viene sin título.
const COTIZACION = [
  leido("Acometida principal", "ELECTRICAS", "A RED DE BAJO VOLTAJE"),
  leido("Tablero general", "ELECTRICAS", "A RED DE BAJO VOLTAJE"),
  leido("Luminaria de oficina", "ELECTRICAS", "B ILUMINACION"),
  leido("Transporte", "ELECTRICAS", null),
  leido("Punto de datos", "ELECTRONICAS", "A CABLEADO"),
  leido("Lector de tarjeta", "ELECTRONICAS", "B CONTROL DE ACCESOS"),
];

test("de cada rubro leído se saca su hoja y su sección, sin espacios de más; lo que no viene es vacío", () => {
  assert.equal(hojaDe({ hoja: "  INSTALACIONES   ELECTRICAS " }), "INSTALACIONES ELECTRICAS");
  assert.equal(seccionDe({ seccion: " A  RED DE BAJO VOLTAJE" }), "A RED DE BAJO VOLTAJE");
  assert.deepEqual([hojaDe({}), seccionDe({ seccion: null }), hojaDe(null)], ["", "", ""]);
});

test("la división dice las hojas en su orden, las secciones de cada una y cuántos rubros tienen", () => {
  const d = divisionDe(COTIZACION);
  assert.equal(d.hay, true);
  assert.deepEqual(d.hojas, [
    { nombre: "ELECTRICAS", rubros: 4, sueltos: 1, secciones: [{ nombre: "A RED DE BAJO VOLTAJE", rubros: 2 }, { nombre: "B ILUMINACION", rubros: 1 }] },
    { nombre: "ELECTRONICAS", rubros: 2, sueltos: 0, secciones: [{ nombre: "A CABLEADO", rubros: 1 }, { nombre: "B CONTROL DE ACCESOS", rubros: 1 }] },
  ]);
});

test("una cotización de una hoja y sin títulos no tiene nada que dividir: entra como siempre", () => {
  assert.equal(divisionDe([leido("Uno", null, null), leido("Dos", null, null)]).hay, false);
  assert.equal(divisionDe([]).hay, false);
  // Con una sola hoja pero con secciones, sí.
  assert.equal(divisionDe([leido("Uno", null, "A OBRA CIVIL")]).hay, true);
  // Y con dos hojas sin secciones, también: cada hoja puede ir a su capítulo.
  assert.equal(divisionDe([leido("Uno", "HOJA 1", null), leido("Dos", "HOJA 2", null)]).hay, true);
});

test("cada hoja entra a su capítulo y cada sección a su subcapítulo; los capítulos nuevos van al final", () => {
  const capitulos = [{ nombre: "OBRA CIVIL", orden: 1 }, { nombre: "ELÉCTRICA", orden: 2 }];
  const items = [{ id: 1, capitulo: "OBRA CIVIL", orden: 1000, total: 50 }];
  const plan = planDeEntrada({ rubros: COTIZACION, destinos: { ELECTRICAS: "ELÉCTRICA", ELECTRONICAS: "CABLEADO Y DATOS" }, capitulos, items });
  assert.deepEqual(plan.nuevos, ["CABLEADO Y DATOS"]);
  assert.deepEqual(plan.capitulos.map(c => [c.nombre, c.orden, c.subcapitulos || []]), [
    ["OBRA CIVIL", 1, []],
    ["ELÉCTRICA", 2, ["A RED DE BAJO VOLTAJE", "B ILUMINACION"]],
    ["CABLEADO Y DATOS", 3, ["A CABLEADO", "B CONTROL DE ACCESOS"]],
  ]);
  assert.deepEqual(plan.filas.map(f => [f.rubro.descripcion, f.capitulo, f.subcapitulo, f.orden]), [
    ["Acometida principal", "ELÉCTRICA", "A RED DE BAJO VOLTAJE", 2000],
    ["Tablero general", "ELÉCTRICA", "A RED DE BAJO VOLTAJE", 2001],
    ["Luminaria de oficina", "ELÉCTRICA", "B ILUMINACION", 2002],
    ["Transporte", "ELÉCTRICA", "", 2003],
    ["Punto de datos", "CABLEADO Y DATOS", "A CABLEADO", 3000],
    ["Lector de tarjeta", "CABLEADO Y DATOS", "B CONTROL DE ACCESOS", 3001],
  ]);
  // Lo que se le pasó no se toca.
  assert.deepEqual(capitulos, [{ nombre: "OBRA CIVIL", orden: 1 }, { nombre: "ELÉCTRICA", orden: 2 }]);
});

test("en un capítulo que ya tiene rubros y subcapítulos, lo nuevo entra después y lo que estaba no se mueve", () => {
  const capitulos = [{ nombre: "ELÉCTRICA", orden: 4, subcapitulos: ["TABLEROS", "B ILUMINACION"] }];
  const items = [
    { id: 1, capitulo: "ELÉCTRICA", orden: 4000, total: 10, subcapitulo: "TABLEROS" },
    { id: 2, capitulo: "ELÉCTRICA", orden: 4001, total: 20, subcapitulo: "B ILUMINACION" },
  ];
  const plan = planDeEntrada({ rubros: COTIZACION.slice(0, 4), destinos: { ELECTRICAS: "ELÉCTRICA" }, capitulos, items });
  assert.deepEqual(plan.nuevos, []);
  // El subcapítulo que ya estaba recibe los suyos; el nuevo entra al final de la lista.
  assert.deepEqual(plan.capitulos[0].subcapitulos, ["TABLEROS", "B ILUMINACION", "A RED DE BAJO VOLTAJE"]);
  assert.deepEqual(plan.filas.map(f => [f.subcapitulo, f.orden]), [
    ["A RED DE BAJO VOLTAJE", 4002], ["A RED DE BAJO VOLTAJE", 4003], ["B ILUMINACION", 4004], ["", 4005]]);
  // Y así se ve: el suelto primero, y cada subcapítulo con lo suyo, lo viejo antes que lo nuevo.
  const todos = [...items, ...plan.filas.map((f, k) => ({ id: `n${k}`, capitulo: f.capitulo, subcapitulo: f.subcapitulo || null, orden: f.orden, total: 1 }))];
  const partes = partesDelCapitulo(4, plan.capitulos[0], todos);
  assert.deepEqual(partes.filas.filter(f => f.tipo === "rubro").map(f => `${f.numero} ${f.item.id}`),
    ["4.1 n3", "4.2.1 1", "4.3.1 2", "4.3.2 n2", "4.4.1 n0", "4.4.2 n1"]);
});

test("una hoja sin capítulo elegido no se pierde: va al capítulo de las cotizaciones", () => {
  const plan = planDeEntrada({ rubros: [leido("Uno", "HOJA 1", "A")], destinos: {}, capitulos: [], items: [] });
  assert.deepEqual(plan.filas.map(f => [f.capitulo, f.subcapitulo, f.orden]), [["COTIZACIÓN PROVEEDOR", "A", 1000]]);
  assert.deepEqual(plan.nuevos, ["COTIZACIÓN PROVEEDOR"]);
});

test("dos hojas pueden ir al mismo capítulo: sus secciones quedan como subcapítulos de ese", () => {
  const plan = planDeEntrada({ rubros: COTIZACION, destinos: { ELECTRICAS: "INSTALACIONES", ELECTRONICAS: "INSTALACIONES" }, capitulos: [], items: [] });
  assert.deepEqual(plan.capitulos.map(c => [c.nombre, c.subcapitulos]), [
    ["INSTALACIONES", ["A RED DE BAJO VOLTAJE", "B ILUMINACION", "A CABLEADO", "B CONTROL DE ACCESOS"]]]);
  assert.deepEqual(plan.filas.map(f => f.orden), [1000, 1001, 1002, 1003, 1004, 1005]);
});

test("a NOVA se le pide la hoja y el título del primer nivel, sin inventar ni usar los de más adentro", () => {
  assert.match(PEDIDO_DE_TITULOS, /"hoja"/);
  assert.match(PEDIDO_DE_TITULOS, /"seccion"/);
  assert.match(PEDIDO_DE_TITULOS, /PRIMER nivel/);
  assert.match(PEDIDO_DE_TITULOS, /No inventes titulos/);
  // Y el pedido de lectura lo lleva, con los dos campos en el molde del rubro.
  const pantalla = codigoDe("../src/modules/ModuloPresupuestos.jsx");
  assert.match(pantalla, /"hoja":null,"seccion":null\}/);
  assert.match(pantalla, /NO_SON_RUBROS \+ PEDIDO_DE_TITULOS \+/);
});
