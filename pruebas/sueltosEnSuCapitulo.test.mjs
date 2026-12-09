// Lo que no está en el presupuesto entra en su capítulo, como viene en el papel.
//
// Hernán, 7/12/2026: «los rubros que no reconoce del presupuesto los ingresa
// como un capítulo de rubros mezclados, debe ingresarlos igual, tal como en el
// presupuesto que ingresa, para no confundir». Datos inventados.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { planDeSueltos, capituloDelPapel, PEDIDO_DE_CAPITULO, RESTO } from "../src/modules/presupuestos/sueltosEnSuCapitulo.js";

const CAPITULOS = [{ nombre: "ESTRUCTURA", orden: 1 }, { nombre: "ALBAÑILERÍA", orden: 2 }, { nombre: "Carpintería de madera", orden: 3 }];
const ITEMS = [
  { id: 1, capitulo: "ESTRUCTURA", orden: 1000, descripcion: "Hormigón en plintos" },
  { id: 2, capitulo: "ESTRUCTURA", orden: 1001, descripcion: "Acero de refuerzo" },
  { id: 3, capitulo: "ALBAÑILERÍA", orden: 2000, descripcion: "Mampostería" },
  // Un capítulo al que le borraron rubros del medio: el último lugar usado es el 7.
  { id: 4, capitulo: "Carpintería de madera", orden: 3007, descripcion: "Puerta principal" },
];
const r = (descripcion, capitulo, mas = {}) => ({ descripcion, unidad: "u", cantidad: 1, precio_unitario: 10, capitulo, ...mas });

test("el título del papel: sin su número, y nada si no trae", () => {
  assert.equal(capituloDelPapel({ capitulo: "  ESTRUCTURA " }), "ESTRUCTURA");
  assert.equal(capituloDelPapel({ capitulo: "3. ESTRUCTURA" }), "ESTRUCTURA");
  assert.equal(capituloDelPapel({ capitulo: "3 ESTRUCTURA" }), "ESTRUCTURA");
  assert.equal(capituloDelPapel({ capitulo: "2.1) Obras  preliminares" }), "Obras preliminares");
  assert.equal(capituloDelPapel({ capitulo: "A. AGUA POTABLE" }), "A. AGUA POTABLE", "una letra puede ser parte del nombre: no se quita");
  assert.deepEqual([{}, { capitulo: null }, { capitulo: "" }, { capitulo: "  " }, { capitulo: "---" }, null].map(capituloDelPapel), ["", "", "", "", "", ""]);
  assert.equal(capituloDelPapel({ capitulo: "2026" }), "2026", "un título que es solo un número se deja");
});

test("cada renglón suelto entra al capítulo que se llama igual, al final y en el orden del papel", () => {
  const sueltos = [
    r("Malla electrosoldada", "ESTRUCTURA"),
    r("Enlucido de filos", "albañileria"),                // sin tilde ni mayúsculas: es el mismo capítulo
    r("Hormigón en losas", "1. ESTRUCTURA"),              // con su número: también
    r("Closet principal", "CARPINTERIA DE MADERA"),
  ];
  const p = planDeSueltos({ sueltos, capitulos: CAPITULOS, items: ITEMS });
  assert.deepEqual(p.filas.map(f => [f.rubro.descripcion, f.capitulo, f.orden]), [
    ["Malla electrosoldada", "ESTRUCTURA", 1002],
    ["Enlucido de filos", "ALBAÑILERÍA", 2001],
    ["Hormigón en losas", "ESTRUCTURA", 1003],
    ["Closet principal", "Carpintería de madera", 3008],   // después del último lugar usado, no del conteo
  ]);
  // No se crea ningún capítulo, y los del presupuesto quedan como estaban.
  assert.deepEqual(p.nuevos, []);
  assert.deepEqual(p.capitulos, CAPITULOS);
  assert.deepEqual([p.conTitulo, p.sinTitulo], [4, 0]);
  assert.deepEqual(p.grupos.map(g => [g.capitulo, g.nuevo, g.rubros.length]), [["ESTRUCTURA", false, 2], ["ALBAÑILERÍA", false, 1], ["Carpintería de madera", false, 1]]);
});

test("el capítulo que el presupuesto no tiene entra nuevo, al final, con el título del papel; y los capítulos nuevos, en el orden en que aparecen", () => {
  const sueltos = [
    r("Excavación de piscina", "PISCINA"),
    r("Malla electrosoldada", "ESTRUCTURA"),
    r("Bomba y filtro", "Piscina"),                        // el mismo capítulo nuevo, escrito distinto
    r("Jardinera de hormigón", "JARDINERAS"),
  ];
  const p = planDeSueltos({ sueltos, capitulos: CAPITULOS, items: ITEMS });
  assert.deepEqual(p.nuevos, ["PISCINA", "JARDINERAS"]);
  assert.deepEqual(p.capitulos.slice(3), [{ nombre: "PISCINA", orden: 4 }, { nombre: "JARDINERAS", orden: 5 }]);
  assert.deepEqual(p.filas.map(f => [f.capitulo, f.orden]), [["PISCINA", 4000], ["ESTRUCTURA", 1002], ["PISCINA", 4001], ["JARDINERAS", 5000]]);
  assert.deepEqual(p.grupos.map(g => [g.capitulo, g.nuevo, g.rubros.length]), [["PISCINA", true, 2], ["ESTRUCTURA", false, 1], ["JARDINERAS", true, 1]]);
  // Lo que recibió no se toca.
  assert.equal(CAPITULOS.length, 3);
});

test("el que no está bajo ningún título va al capítulo elegido en el panel, como hasta ahora", () => {
  const sueltos = [r("Transporte", ""), r("Malla electrosoldada", "ESTRUCTURA"), r("Imprevistos", null)];
  const p = planDeSueltos({ sueltos, capitulos: CAPITULOS, items: ITEMS, resto: "VARIOS DEL PROVEEDOR" });
  assert.deepEqual(p.filas.map(f => [f.capitulo, f.orden]), [["VARIOS DEL PROVEEDOR", 4000], ["ESTRUCTURA", 1002], ["VARIOS DEL PROVEEDOR", 4001]]);
  assert.deepEqual([p.conTitulo, p.sinTitulo, p.nuevos], [1, 2, ["VARIOS DEL PROVEEDOR"]]);
  assert.deepEqual(p.grupos.map(g => [g.capitulo, g.sinTitulo]), [["VARIOS DEL PROVEEDOR", 2], ["ESTRUCTURA", 0]]);
  // El elegido puede ser uno que ya existe: entran a continuación de sus rubros.
  const q = planDeSueltos({ sueltos: [r("Transporte", "")], capitulos: CAPITULOS, items: ITEMS, resto: "ALBAÑILERÍA" });
  assert.deepEqual([q.filas[0].capitulo, q.filas[0].orden, q.nuevos], ["ALBAÑILERÍA", 2001, []]);
  // Sin nombre elegido, el de siempre.
  assert.equal(planDeSueltos({ sueltos: [r("Transporte", "")], capitulos: [], items: [], resto: "" }).filas[0].capitulo, RESTO);
  // Una cotización sin ningún título: todo junto, igual que antes de este cambio.
  const todo = planDeSueltos({ sueltos: [r("a"), r("b"), r("c")].map(x => ({ ...x, capitulo: undefined })), capitulos: CAPITULOS, items: ITEMS, resto: "PROVEEDOR UNO" });
  assert.deepEqual(todo.filas.map(f => [f.capitulo, f.orden]), [["PROVEEDOR UNO", 4000], ["PROVEEDOR UNO", 4001], ["PROVEEDOR UNO", 4002]]);
  assert.equal(todo.conTitulo, 0);
  assert.deepEqual(planDeSueltos().filas, []);
});

test("a NOVA se le pide el título de cada renglón, y la pantalla escribe cada suelto en su capítulo", () => {
  assert.match(PEDIDO_DE_CAPITULO, /"capitulo": el TITULO del capitulo bajo el que esta ese renglon/);
  assert.match(PEDIDO_DE_CAPITULO, /sin su numero/);
  assert.match(PEDIDO_DE_CAPITULO, /ningun titulo, pon ""/);
  const modulo = readFileSync(new URL("../src/modules/ModuloPresupuestos.jsx", import.meta.url), "utf8");
  const panel = readFileSync(new URL("../src/modules/CotizacionPanel.jsx", import.meta.url), "utf8");
  assert.match(modulo, /const pedido = prompt \+ PEDIDO_DE_CANTIDAD \+ PEDIDO_DE_CAPITULO \+ NO_SON_RUBROS/);
  const aplicar = modulo.slice(modulo.indexOf("async function aplicarCotizacion("), modulo.indexOf("async function importarCotizacion("));
  // Solo al llenar el presupuesto: «Agregar como capítulo» sigue yendo a uno solo.
  assert.match(aplicar, /if \(alCapitulo\.length && llenado\) \{[\s\S]{0,700}planDeSueltos\(\{ sueltos: alCapitulo, capitulos: capitulosActivos, items: lista, resto: capNombre \}\)/);
  // Primero los rubros; los capítulos nuevos se guardan cuando ya entraron.
  const suelto = aplicar.slice(aplicar.indexOf("if (alCapitulo.length && llenado) {"));
  assert.ok(suelto.indexOf('.from("presupuesto_items").insert(') > 0 && suelto.indexOf('.from("presupuesto_items").insert(') < suelto.indexOf("guardarCapitulos(sueltos.capitulos)"));
  // Y en el panel se ve a dónde va cada grupo antes de aplicar.
  assert.match(panel, /className="sueltos-por-capitulo"/);
  assert.match(panel, /cada uno en su capítulo/);
});
