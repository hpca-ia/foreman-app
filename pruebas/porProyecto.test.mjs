// Las órdenes de compra, por proyecto (Hernán, 3/12/2026: «cambio de proyecto
// y no salen del proyecto… debería poder ver por proyecto y una opción de ver
// todas también»).
//
//   node --test pruebas/

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TODOS, OFICINA, delProyecto, opcionesDeProyecto, cuantosPedidos, etiquetaDeOpcion, nombreDeLoElegido,
  listaVacia, avisoDeOtros } from "../src/modules/compras/porProyecto.js";

const codigoDe = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");

// Tres obras, dos proyectos que todavía no lo son, y pedidos solo en una obra y en la oficina.
const PROYECTOS = [
  { id: 1, nombre: "Obra Norte", obra_id: 10 },
  { id: 2, nombre: "Obra Centro", obra_id: 11 },
  { id: 3, nombre: "obra austral", obra_id: 12 },
  { id: 4, nombre: "Casa en estudio", obra_id: null },
  { id: 5, nombre: "Anteproyecto", obra_id: null },
];
const PEDIDOS = [
  { id: 101, lead_id: 1 }, { id: 102, lead_id: 1 }, { id: 103, lead_id: 1 },
  { id: 104, lead_id: null }, { id: 105, lead_id: null },
];

test("sin elegir proyecto salen todos los pedidos; eligiendo uno, solo los suyos", () => {
  assert.equal(PEDIDOS.filter(s => delProyecto(s, TODOS)).length, 5);
  assert.deepEqual(PEDIDOS.filter(s => delProyecto(s, "1")).map(s => s.id), [101, 102, 103]);
  // El caso del pedido: la obra que no tiene ninguno deja la lista vacía, no la de otra obra.
  assert.deepEqual(PEDIDOS.filter(s => delProyecto(s, "2")), []);
  // El id llega como texto desde el selector y como número desde la base.
  assert.equal(delProyecto({ lead_id: "1" }, 1), true);
  assert.equal(delProyecto({ lead_id: 12 }, "1"), false);
});

test("la oficina es un proyecto más del selector: los pedidos sin obra", () => {
  assert.deepEqual(PEDIDOS.filter(s => delProyecto(s, OFICINA)).map(s => s.id), [104, 105]);
  assert.equal(delProyecto({ lead_id: null }, "1"), false);
  assert.equal(delProyecto({ lead_id: 0 }, OFICINA), false);
});

test("el selector trae la obra sin pedidos, con su cero, y primero las obras", () => {
  const ops = opcionesDeProyecto(PEDIDOS, PROYECTOS);
  assert.deepEqual(ops.map(o => [o.valor, o.cuantos, o.grupo]), [
    ["3", 0, "obras"], ["2", 0, "obras"], ["1", 3, "obras"],
    ["5", 0, "otros"], ["4", 0, "otros"],
    [OFICINA, 2, "oficina"],
  ]);
  // Por nombre, sin que la mayúscula mande.
  assert.deepEqual(ops.filter(o => o.grupo === "obras").map(o => o.nombre), ["obra austral", "Obra Centro", "Obra Norte"]);
});

test("cada opción dice cuántos pedidos tiene; la que todavía no es obra va solo con su nombre", () => {
  const ops = opcionesDeProyecto(PEDIDOS, PROYECTOS);
  assert.equal(etiquetaDeOpcion(ops.find(o => o.valor === "1")), "Obra Norte · 3 pedidos");
  assert.equal(etiquetaDeOpcion(ops.find(o => o.valor === "2")), "Obra Centro · sin pedidos");
  assert.equal(etiquetaDeOpcion(ops.find(o => o.valor === "4")), "Casa en estudio");
  assert.equal(etiquetaDeOpcion(ops.find(o => o.valor === OFICINA)), "Oficina · sin obra · 2 pedidos");
  assert.equal(cuantosPedidos(1), "1 pedido");
  assert.equal(cuantosPedidos(0), "sin pedidos");
});

test("quien no ve todas las obras elige entre las suyas, y entre las que tienen un pedido que sí ve", () => {
  const mias = new Set([2]);
  const ops = opcionesDeProyecto([{ id: 101, lead_id: 1 }], PROYECTOS, p => mias.has(p.id));
  assert.deepEqual(ops.map(o => [o.valor, o.cuantos]), [["2", 0], ["1", 1]]);
  // Sin pedidos de oficina a la vista, la oficina no sale.
  assert.equal(ops.some(o => o.valor === OFICINA), false);
});

test("un proyecto sin obra pero con pedidos va con las obras; y el que ya no está en la lista conserva dónde verse", () => {
  const ops = opcionesDeProyecto([{ id: 1, lead_id: 4 }, { id: 2, lead_id: 99 }], PROYECTOS, () => false);
  assert.deepEqual(ops.map(o => [o.valor, o.nombre, o.cuantos, o.grupo]), [
    ["4", "Casa en estudio", 1, "obras"],
    ["99", "Proyecto 99", 1, "obras"],
  ]);
});

test("la lista vacía dice de qué proyecto no hay, en vez de «todavía no hay solicitudes»", () => {
  const mias = { id: "mias", label: "Me toca a mí" }, aprobadas = { id: "aprobadas", label: "Aprobadas" }, todas = { id: "todas", label: "Todas" };
  // La obra sin ningún pedido: se dice eso, esté en la ficha que esté.
  assert.equal(listaVacia({ cuadro: mias, nombre: "Obra Centro", delProyectoHay: 0 }), "No hay pedidos de Obra Centro.");
  assert.equal(listaVacia({ cuadro: aprobadas, nombre: "Obra Centro", delProyectoHay: 0, filtrando: true }), "No hay pedidos de Obra Centro.");
  // La obra tiene pedidos, pero ninguno en esta ficha.
  assert.equal(listaVacia({ cuadro: mias, nombre: "Obra Norte", delProyectoHay: 3 }), "Nada de Obra Norte esperando por vos.");
  assert.equal(listaVacia({ cuadro: aprobadas, nombre: "Obra Norte", delProyectoHay: 3 }), "Nada de Obra Norte en «Aprobadas».");
  assert.equal(listaVacia({ cuadro: todas, nombre: "Obra Norte", delProyectoHay: 3, filtrando: true }), "Ningún pedido de Obra Norte coincide con lo que buscás.");
  // Sin proyecto elegido queda lo de siempre.
  assert.equal(listaVacia({ cuadro: mias }), "Nada esperando por vos.");
  assert.equal(listaVacia({ cuadro: todas }), "Todavía no hay solicitudes. Toca “Pedir algo”.");
  assert.equal(listaVacia({ cuadro: aprobadas }), "Nada en «Aprobadas».");
  assert.equal(listaVacia({ cuadro: todas, filtrando: true }), "Ningún pedido coincide con lo que buscás.");
});

test("lo elegido tiene nombre, y lo que le toca en otros proyectos se avisa", () => {
  const ops = opcionesDeProyecto(PEDIDOS, PROYECTOS);
  assert.equal(nombreDeLoElegido(TODOS, ops), "");
  assert.equal(nombreDeLoElegido("2", ops), "Obra Centro");
  assert.equal(nombreDeLoElegido(OFICINA, ops), "la oficina");
  assert.equal(avisoDeOtros(0), "");
  assert.equal(avisoDeOtros(1), "Hay 1 pedido que te toca en otro proyecto.");
  assert.equal(avisoDeOtros(4), "Hay 4 pedidos que te tocan en otros proyectos.");
});

// ── La pantalla, por su texto ───────────────────────────────────────────

test("hay un solo selector de proyecto y manda sobre la lista, las fichas y las proformas", () => {
  const p = codigoDe("../src/modules/compras/ModuloCompras.jsx");
  assert.equal(p.split("<select").length - 1, 1, "un solo selector en la pantalla");
  assert.match(p, /<option value=\{TODOS\}>Todos los proyectos · \{cuantosPedidos\(visibles\.length\)\}<\/option>/);
  // La lista y la cuenta de cada ficha salen de lo del proyecto elegido.
  assert.match(p, /const delElegido = visibles\.filter\(s => delProyecto\(s, proyecto\)\);/);
  assert.match(p, /const base = delElegido\.filter\(cuadro\.filtra\);/);
  assert.match(p, /const n = id === "mias" \? pendientesMias : delElegido\.filter\(c\.filtra\)\.length;/);
  // Las proformas ya no tienen su propio selector: el que se cambiaba sin mover la lista.
  assert.doesNotMatch(p, /proyectoProformas/);
  assert.match(p, /<Proformas leadId=\{leadDeProformas\}/);
});

test("elegir un proyecto no esconde lo que a uno le toca en los otros, y el estado elegido siempre se puede soltar", () => {
  const p = codigoDe("../src/modules/compras/ModuloCompras.jsx");
  assert.match(p, /const meTocanEnOtros = proyecto === TODOS \? 0 : visibles\.filter\(esParaMi\)\.length - pendientesMias;/);
  assert.match(p, /\{meTocanEnOtros > 0 && \(/);
  // La ficha del estado puesto sale aunque no haya ninguno así: antes quedaba la lista vacía y sin cómo sacarlo.
  assert.match(p, /\.filter\(\(\[id, , n\]\) => n > 0 \|\| estadoF === id\)/);
  assert.match(p, /\{\(base\.length > 0 \|\| !!estadoF\) && \(/);
});

test("si el archivo de la cotización no está, se dice eso y no «Object not found»", () => {
  const p = codigoDe("../src/modules/compras/renglones.js");
  assert.match(p, /"el archivo no está guardado en FOREMAN\. Subí la cotización de nuevo\."/);
  assert.match(p, /const noEsta = !error \|\| \/not found\|no such\|404\/i\.test\(error\.message \|\| ""\);/);
  assert.doesNotMatch(p, /No se pudo abrir el papel/);
});
