// El pie de una hoja como el de «Presupuesto base Casa Machala» (28/11/2026):
// IVA en cada fila, un «SUBTOTAL SIN IVA», el cuadro de áreas y el resumen de
// las tres hojas del libro. Nada de eso es un descuadre.
import { test } from "node:test";
import assert from "node:assert/strict";
import { interpretarPresupuesto, interpretarVariasHojas } from "../src/modules/controlObra/leerPresupuesto.js";

const MAPA = { fila_encabezado: 0, col_item: 0, col_descripcion: 1, col_unidad: 2, col_cantidad: 3, col_precio: 4, col_total: 7, col_capitulo: null };
const ENCABEZADO = ["RUBRO", "DESCRIPCION", "UNIDAD", "CANTIDAD", "P.UNITARIO", "IVA 15%", "P.UNITARIO CON IVA", "TOTAL"];
const rubro = (n, d, u, q, p) => [n, d, u, q, p, p * 0.15, p * 1.15, q * p * 1.15];

// Como en Casa Machala: los imprevistos entre dos capítulos. Rubros con IVA
// 5.980 + imprevistos 575 = 6.555; sin IVA, 5.700.
const CASA = [
  ENCABEZADO,
  ["A", "OBRAS PRELIMINARES", "", "", "", "", "", 3680],
  rubro(1, "Cerramiento provisional", "ml", 10, 100),
  rubro(2, "Trazo de ejes", "u", 1, 2000),
  rubro(3, "Replanteo", "m2", 5, 40),
  ["B", "IMPREVISTOS OBRA CIVIL", "", "", "", "", "", 575],
  ["C", "ESTRUCTURA", "", "", "", "", "", 2300],
  rubro(4, "Pilotes", "u", 4, 250),
  rubro(5, "Vigas", "ml", 2, 500),
  ["", "SUBTOTAL SIN IVA 15%", "", "", "", "", "", 5700],
  ["", "TOTAL", "", "", "", "", "", 6555],
  ["", "", "", "", "", "TOTALES GENERALES", "", 6555],
  // El cuadro de áreas: el texto en la columna de la unidad, el área en la de la cantidad.
  ["", "", "AREA VERDE", 6499.45, "", "CASA SIN IVA", "", 5700],
  ["", "", "CAMINERIAS", 582, "", "OTRA SIN IVA", "", 3500],
  ["", "", "TOTAL", 7081.45, "", "TOTAL SIN IVA", "", 9200],
  // El resumen de las hojas del libro.
  ["", "", "", "", "", "CASA", "", 6555],
  ["", "", "", "", "", "OTRA", "", 4025],
  ["", "", "", "", "", "TOTAL CON IVA", "", 10580],
];
// Su SUBTOTAL no dice «sin IVA», pero lo es.
const OTRA = [
  ENCABEZADO,
  ["A", "ESTRUCTURA", "", "", "", "", "", 4025],
  rubro(1, "Pilotes", "u", 10, 100),
  rubro(2, "Columnas", "u", 2, 300),
  rubro(3, "Losa", "m2", 3, 200),
  rubro(4, "Escalera", "glb", 1, 800),
  rubro(5, "Contrapiso", "m2", 10, 50),
  ["", "SUBTOTAL", "", "", "", "", "", 3500],
  ["", "TOTAL", "", "", "", "", "", 4025],
];

test("en un libro de varias hojas, el resumen de las hojas al pie no es plata de esta hoja", () => {
  const r = interpretarPresupuesto(CASA, { ...MAPA }, { conPendientes: true, respetarMapa: true, hojasDelLibro: ["CASA", "OTRA"] });
  assert.deepEqual(r.cargos.map(c => [c.descripcion, c.total]), [["IMPREVISTOS OBRA CIVIL", 575]]);
  assert.equal(r.totalExcel, 6555, "el TOTAL de la hoja, no el TOTAL CON IVA del libro");
  assert.equal(r.subtotalExcel, 5700, "el cuadro de áreas ya no esconde el subtotal");
  assert.equal(r.rubros.length, 5);
  assert.deepEqual(r.advertencias.filter(a => a.nivel === "error").map(a => a.tipo), []);
});

test("el SUBTOTAL puede ser la suma sin IVA, con o sin los cargos, y eso cuadra", () => {
  const r = interpretarVariasHojas([{ nombre: "CASA", filas: CASA, mapa: { ...MAPA } }, { nombre: "OTRA", filas: OTRA, mapa: { ...MAPA } }], { conPendientes: true, respetarMapa: true });
  assert.deepEqual(r.advertencias.filter(a => a.nivel === "error").map(a => `${a.hoja}: ${a.tipo}`), []);
  assert.deepEqual(r.hojas.map(h => [h.nombre, h.total, h.declarado]), [["CASA", 6555, 6555], ["OTRA", 4025, 4025]]);
});

test("pero un subtotal que no es ni con IVA ni sin IVA sigue siendo un error", () => {
  const mal = CASA.map(f => (f[1] === "SUBTOTAL SIN IVA 15%" ? [...f.slice(0, 7), 5600] : f));
  const r = interpretarPresupuesto(mal, { ...MAPA }, { conPendientes: true, respetarMapa: true, hojasDelLibro: ["CASA", "OTRA"] });
  assert.ok(r.advertencias.some(a => a.tipo === "suma_subtotal"));
});

test("una hoja sola, sin otras en el libro, se lee como antes", () => {
  const r = interpretarPresupuesto(OTRA, { ...MAPA }, { conPendientes: true, respetarMapa: true });
  assert.equal(r.totalExcel, 4025);
  assert.deepEqual(r.advertencias.filter(a => a.nivel === "error"), []);
});
