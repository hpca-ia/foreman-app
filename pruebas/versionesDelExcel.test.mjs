// Las versiones de un Excel que alimenta un presupuesto (Hernán, 28/11/2026:
// «que vuelva a leer otra versión y se actualicen rubros, cantidades y precios
// e ingresen nuevos rubros... verificar diferencias, aceptarlas»).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { interpretarPresupuesto } from "../src/modules/controlObra/leerPresupuesto.js";
import {
  renglonesDeLaLectura, compararConElPresupuesto, eleccionesDeEntrada, planDeLaVersion, efectoEnPlata,
  notaDeLaEleccion, cuadreDeLaLectura, etiquetaDeVersion, entraAlgo, CAP_CARGOS,
} from "../src/modules/presupuestos/versionesDelExcel.js";

const codigoDe = r => readFileSync(new URL(r, import.meta.url), "utf8");
const MAPA = { fila_encabezado: 0, col_item: 0, col_descripcion: 1, col_unidad: 2, col_cantidad: 3, col_precio: 4, col_total: 5, col_capitulo: null };
const ENCABEZADO = ["RUBRO", "DESCRIPCION", "UNIDAD", "CANTIDAD", "P.UNITARIO", "TOTAL"];
const leer = filas => interpretarPresupuesto([ENCABEZADO, ...filas], { ...MAPA }, { conPendientes: true, respetarMapa: true });

// Dos versiones del mismo Excel, como las de Casa Machala: la segunda renumera
// todo, cambia un precio de relleno por el real, cambia una cantidad, saca un
// equipo y agrega uno.
const V1 = [
  ["A", "OBRAS PRELIMINARES", "", "", "", ""],
  [1, "Cerramiento provisional general", "ml", 437.17, 17.16, 7501.84],
  [4, "Replanteo y nivelación", "m2", 2086.29, 1.05, 2190.6],
  ["B", "INSTALACIONES", "", "", "", ""],
  [9, "Instalaciones eléctricas", "glb", 1, 70596.98, 70596.98],
  [10, "Split consola de pared 12.000 BTU", "u", 8, 446.04, 3568.32],
  ["", "TOTAL", "", "", "", 83857.74],
];
const V2 = [
  ["A", "OBRAS PRELIMINARES", "", "", "", ""],
  [1, "Cerramiento provisional general", "ml", 400, 17.16, 6864],
  [2, "Replanteo y nivelación", "m2", 2086.29, 1.05, 2190.6],
  ["B", "INSTALACIONES", "", "", "", ""],
  [3, "Instalaciones eléctricas", "glb", 1, 594151.24, 594151.24],
  [4, "Extractor de baño 90 CFM", "u", 18, 93.6, 1684.8],
  ["", "TOTAL", "", "", "", 604890.64],
];

// El presupuesto como lo dejaría «Desde Excel» con la versión 1.
const presupuestoDeV1 = () => renglonesDeLaLectura(leer(V1)).map((l, k) => ({
  id: 100 + k, capitulo: l.capitulo, descripcion: l.descripcion, unidad: l.unidad, cantidad: l.cantidad,
  precio_unitario: Math.round(l.precio * 100) / 100, precio_base: null, utilidad_pct: 0, total: l.total, orden: 1000 + k,
}));

test("los renglones salen sin IVA, con su llave, y el cuadro de hojas del pie no es un cargo", () => {
  const r = { ivaPorFila: 15, rubros: [
    { capitulo: "CASA · ESTRUCTURA", descripcion: "Pilotes", unidad: "u", cantidad: 10, precio_unitario: 100, total: 1150 },
    { capitulo: "CASA · ESTRUCTURA", descripcion: "Pilotes", unidad: "u", cantidad: 2, precio_unitario: 100, total: 230 },
    { capitulo: "CASA · ESTRUCTURA", descripcion: "Global de vigas", unidad: "glb", cantidad: 1, precio_unitario: 0, total: 2300 },
  ], cargos: [
    { descripcion: "IMPREVISTOS OBRA CIVIL", total: 575 },
    { descripcion: "WELLNESS", total: 596180.16 },        // el total de otra hoja, en el cuadro del pie
  ] };
  const l = renglonesDeLaLectura(r, { hojas: ["CASA", "WELLNESS"] });
  assert.deepEqual(l.map(x => [x.descripcion, x.precio, x.total]), [
    ["Pilotes", 100, 1000], ["Pilotes", 100, 200], ["Global de vigas", 0, 2000], ["IMPREVISTOS OBRA CIVIL", 500, 500]]);
  // La misma descripción dos veces en un capítulo: cuenta el orden.
  assert.deepEqual(l.slice(0, 2).map(x => x.llave), ["casa estructura|pilotes|1", "casa estructura|pilotes|2"]);
  assert.equal(l[3].capitulo, CAP_CARGOS);
});

test("la primera versión sobre un presupuesto armado a mano: llena lo que está en cero y muestra los dos donde había otra cosa", () => {
  const lineas = renglonesDeLaLectura(leer(V1));
  const items = [
    { id: 1, capitulo: "OBRAS PRELIMINARES", descripcion: "CERRAMIENTO PROVISIONAL GENERAL", unidad: "ml", cantidad: 0, precio_unitario: 0, total: 0, orden: 1000 },
    { id: 2, capitulo: "INSTALACIONES", descripcion: "Instalaciones eléctricas", unidad: "glb", cantidad: 1, precio_unitario: 65000, total: 65000, orden: 2000 },
    { id: 3, capitulo: "INSTALACIONES", descripcion: "Puesto a mano, no está en el Excel", unidad: "u", cantidad: 1, precio_unitario: 10, total: 10, orden: 2001 },
  ];
  const c = compararConElPresupuesto({ items, fuenteId: null, lineas, trae: "final" });
  const cerramiento = c.filas.find(f => f.item?.id === 1);
  assert.equal(cerramiento.tipo, "cambia");
  assert.ok(cerramiento.ligar, "se reconoce por capítulo y descripción, sin importar mayúsculas ni tildes");
  assert.deepEqual(cerramiento.campos.map(x => [x.campo, x.choque]), [["cantidad", false], ["precio", false]]);
  const electricas = c.filas.find(f => f.item?.id === 2);
  assert.deepEqual(electricas.campos, [{ campo: "precio", foreman: 65000, excel: 70596.98, choque: true }]);
  assert.equal(c.sinTocar, 1, "lo puesto a mano que no está en el Excel no se toca");
  assert.equal(c.filas.filter(f => f.tipo === "nuevo").length, 2);
  assert.equal(c.filas.filter(f => f.tipo === "quitado").length, 0, "en la primera versión nada «ya no viene»");
  // De entrada: lo del Excel, salvo donde choca, que queda lo de FOREMAN hasta que se elija.
  const e = eleccionesDeEntrada(c.filas);
  assert.equal(entraAlgo(electricas, e[c.filas.indexOf(electricas)]), false);
});

test("la segunda versión: se reconoce aunque todo cambió de número, y solo pregunta lo que el Excel cambió", () => {
  const fuenteId = 7;
  // La versión 1 ya aceptada: cada rubro con su llave y lo que dijo el Excel.
  const v1 = renglonesDeLaLectura(leer(V1));
  const items = presupuestoDeV1().map((i, k) => ({ ...i, fuente_id: fuenteId, fuente_llave: v1[k].llave,
    fuente_valores: { capitulo: v1[k].capitulo, descripcion: v1[k].descripcion, unidad: v1[k].unidad, cantidad: v1[k].cantidad, precio: Math.round(v1[k].precio * 100) / 100 } }));
  // A mano, en FOREMAN: el replanteo a 1,20 (el Excel no lo cambia) y las eléctricas a 80.000 (el Excel sí).
  const replanteo = items.find(i => /Replanteo/.test(i.descripcion));
  replanteo.precio_unitario = 1.2;
  items.find(i => /eléctricas/.test(i.descripcion)).precio_unitario = 80000;

  const c = compararConElPresupuesto({ items, fuenteId, lineas: renglonesDeLaLectura(leer(V2)), trae: "final" });
  const tipos = c.filas.filter(f => f.tipo !== "igual").map(f => [f.tipo, (f.linea || f.item).descripcion, (f.campos || []).map(x => `${x.campo}${x.choque ? "!" : ""}`).join(",")]);
  assert.deepEqual(tipos, [
    ["cambia", "Cerramiento provisional general", "cantidad"],
    ["cambia", "Instalaciones eléctricas", "precio!"],
    ["nuevo", "Extractor de baño 90 CFM", ""],
    ["quitado", "Split consola de pared 12.000 BTU", ""],
  ]);
  // El replanteo no aparece: el Excel dice lo mismo que la vez pasada, y lo puesto a mano queda.
  assert.ok(c.filas.some(f => f.tipo === "igual" && f.item.id === replanteo.id));
});

test("lo elegido: el costo mantiene la utilidad, la nota dice cuál quedó, y lo que se dijo que no queda anotado", () => {
  const fuenteId = 7;
  const v1 = renglonesDeLaLectura(leer(V1));
  const items = presupuestoDeV1().map((i, k) => ({ ...i, utilidad_pct: 20, precio_base: Math.round(v1[k].precio * 100) / 100,
    precio_unitario: Math.round(v1[k].precio * 1.2 * 100) / 100, fuente_id: fuenteId, fuente_llave: v1[k].llave,
    fuente_valores: { capitulo: v1[k].capitulo, descripcion: v1[k].descripcion, unidad: v1[k].unidad, cantidad: v1[k].cantidad, precio: Math.round(v1[k].precio * 100) / 100 } }));
  // A mano: el costo de las eléctricas a 75.000.
  const elec = items.find(i => /eléctricas/.test(i.descripcion));
  elec.precio_base = 75000; elec.precio_unitario = 90000;
  const c = compararConElPresupuesto({ items, fuenteId, lineas: renglonesDeLaLectura(leer(V2)), trae: "costo" });
  const e = eleccionesDeEntrada(c.filas);
  const k = c.filas.findIndex(f => f.item?.id === elec.id);
  e[k] = { ...e[k], campos: { precio: "excel" } };                         // en el choque, el del Excel
  const kNuevo = c.filas.findIndex(f => f.tipo === "nuevo");
  e[kNuevo] = { ...e[kNuevo], si: false };                                  // el extractor, no
  const kQuita = c.filas.findIndex(f => f.tipo === "quitado");
  e[kQuita] = { ...e[kQuita], si: false };                                  // el split se queda

  const plan = planDeLaVersion({ filas: c.filas, elecciones: e, fuenteId, trae: "costo", etiqueta: "Versión 2 (28/11)" });
  const u = plan.actualizar.find(x => x.id === elec.id);
  assert.equal(u.campos.precio_base, 594151.24);
  assert.equal(u.campos.precio_unitario, 712981.49, "el costo nuevo con la utilidad de siempre, 20 %");
  assert.equal(u.campos.fuente_nota, "Versión 2 (28/11): quedó el precio del Excel, $594.151,24; en FOREMAN era $75.000,00.");
  assert.equal(u.campos.fuente_valores.precio, 594151.24);
  // El extractor no entra y queda anotado para no volver a preguntarlo.
  assert.equal(plan.entran.length, 0);
  assert.deepEqual(plan.noAceptados.map(x => x.llave), ["instalaciones|extractor de bano 90 cfm|1"]);
  // El split se queda, deja de ser del Excel y lo dice.
  const split = plan.actualizar.find(x => x.id === c.filas[kQuita].item.id);
  assert.deepEqual(split.campos, { fuente_id: null, fuente_llave: null, fuente_valores: null, fuente_nota: "Versión 2 (28/11): ya no venía en el Excel y se dejó." });
  assert.equal(plan.quitar.length, 0);
  assert.deepEqual({ cambian: plan.resumen.cambian, nuevos: plan.resumen.nuevos, quitados: plan.resumen.quitados, choques: plan.resumen.choques }, { cambian: 2, nuevos: 1, quitados: 1, choques: 1 });

  // La versión 3 trae el extractor igual: no se vuelve a preguntar.
  const otra = compararConElPresupuesto({ items: items.filter(i => i.id !== split.id), fuenteId, lineas: renglonesDeLaLectura(leer(V2)), trae: "costo", yaNo: plan.noAceptados });
  assert.equal(otra.filas.filter(f => f.tipo === "nuevo").length, 0);
  assert.equal(otra.yaDijisteQueNo, 1);
});

test("si en el choque queda lo de FOREMAN, la nota lo dice con los dos valores", () => {
  const f = { tipo: "cambia", item: {}, campos: [{ campo: "precio", foreman: 65000, excel: 70596.98, choque: true }, { campo: "cantidad", foreman: 1, excel: 2, choque: false }] };
  assert.equal(notaDeLaEleccion(f, { si: true, campos: { precio: "foreman" } }, "Versión 1 (28/11)"),
    "Versión 1 (28/11): quedó el precio de FOREMAN, $65.000,00; el Excel decía $70.596,98.");
  // Sin choque no hay nota: es el Excel, que es lo que se esperaba.
  assert.equal(notaDeLaEleccion({ campos: [{ campo: "cantidad", foreman: 1, excel: 2, choque: false }] }, { si: true }, "x"), null);
});

test("la plata: cuánto suman los rubros antes y con lo marcado", () => {
  const items = presupuestoDeV1();
  const c = compararConElPresupuesto({ items, fuenteId: null, lineas: renglonesDeLaLectura(leer(V2)), trae: "final" });
  const todo = efectoEnPlata(c.filas, eleccionesDeEntrada(c.filas), "final", items);
  assert.equal(todo.antes, 83857.74);
  // Ese presupuesto no es de ningún Excel todavía y ya tiene valores: todo lo
  // distinto choca, y de entrada queda lo de FOREMAN. Solo entra el extractor.
  assert.equal(todo.mueve, 1684.8);
  // Eligiendo el Excel en cada choque: cerramiento −637,84, eléctricas +523.554,26, extractor +1.684,80.
  const delExcel = eleccionesDeEntrada(c.filas).map((e, k) => ({ ...e,
    campos: Object.fromEntries((c.filas[k].campos || []).filter(x => x.choque).map(x => [x.campo, "excel"])) }));
  const r = efectoEnPlata(c.filas, delExcel, "final", items);
  assert.equal(r.mueve, Math.round((-637.84 + (594151.24 - 70596.98) + 1684.8) * 100) / 100);
  assert.equal(r.despues, Math.round((83857.74 + r.mueve) * 100) / 100);
});

test("un renglón sin precio todavía entra en $0, pero el cuadro de áreas del pie no", () => {
  // Como al pie de la REV de Casa Machala: el texto cae en la columna de la
  // unidad y el área en la de la cantidad, sin descripción propia.
  const r = leer([
    ["A", "CARPINTERIA", "", "", "", ""],
    [1, "Madera pivotante simple", "u", 4, 508, 2032],
    [2, "Madera corrediza", "u", 0, 215, ""],
    ["", "TOTAL", "", "", "", 2032],
    ["", "", "AREA VERDE", 6499.45, "", ""],
    ["", "", "CAMINERIAS", 582, "", ""],
  ]);
  assert.deepEqual(r.rubros.map(x => [x.descripcion, x.pendiente || false]), [["Madera pivotante simple", false], ["Madera corrediza", true]]);
});

test("¿cuadra?: los errores de sumas del lector, para verlos antes de comparar", () => {
  const bien = cuadreDeLaLectura(leer(V2));
  assert.equal(bien.ok, true);
  const mal = cuadreDeLaLectura(leer([...V2.slice(0, -1), ["", "TOTAL", "", "", "", 600000]]));
  assert.equal(mal.ok, false);
  assert.match(mal.errores[0].texto, /TOTAL del Excel dice \$600\.000,00/);
  assert.equal(etiquetaDeVersion(3, "2026-11-28T15:00:00"), "Versión 3 (28/11)");
});

test("la nota de la versión va debajo del rubro, no sale en el PDF del cliente, y la 205 solo agrega", () => {
  const p = codigoDe("../src/modules/ModuloPresupuestos.jsx");
  const desc = p.indexOf('titulo="Toca para editar la descripción"');
  const nota = p.indexOf('className="nota-de-la-version"');
  assert.ok(desc > 0 && nota > desc && p.indexOf("<NotaDeRubro item={item}") > nota);
  assert.match(p, /<ActualizarDesdeExcel presupuesto=\{presupuestoActivo\}/);
  assert.doesNotMatch(codigoDe("../src/modules/presupuestos/documentoPresupuesto.js"), /fuente_nota/);
  const m = codigoDe("../supabase/migrations/205_versiones_del_excel_del_presupuesto.sql");
  assert.doesNotMatch(m, /drop table|delete from|\bupdate public\./i);
  assert.match(m, /alter table public\.presupuesto_items add column if not exists fuente_nota/);
  // Sin ventanas del navegador.
  assert.doesNotMatch(codigoDe("../src/modules/presupuestos/ActualizarDesdeExcel.jsx"), /window\.confirm|window\.alert|\balert\(/);
});

test("si el Excel no cuadra, el porqué y la casilla están abajo, junto al botón: en el iPad no hay títulos al pasar el mouse", () => {
  const c = codigoDe("../src/modules/presupuestos/ActualizarDesdeExcel.jsx");
  const pie = c.slice(c.indexOf("pie = ("), c.indexOf('className="aceptar-la-version"'));
  assert.match(pie, /className="vi-que-no-cuadra-abajo"/);
  assert.match(pie, /El Excel no cuadra/);
  // Un botón apagado no se explica con su título.
  assert.doesNotMatch(c, /title=\{bloqueadoPorCuadre/);
});
