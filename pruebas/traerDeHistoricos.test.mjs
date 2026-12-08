// «Traer de otro presupuesto»: también de los históricos (archivados).
// Hernán, 8/12/2026: «quiero poder traer también de presupuestos archivados,
// no solo de los activos». Datos inventados.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { presupuestosParaTraer } from "../src/modules/presupuestos/deCualTraer.js";

const LISTA = [
  { id: 1, nombre: "Casa del lago v2", cliente_nombre: "Familia Inventada", archivado_at: null },
  { id: 2, nombre: "Casa del lago v1", cliente_nombre: "Familia Inventada", archivado_at: "2026-10-01T12:00:00Z" },
  { id: 3, nombre: "Edificio Árbol", cliente_nombre: "Constructora de prueba", archivado_at: null },
  { id: 4, nombre: "Remodelación oficina", cliente_nombre: null, archivado_at: "2026-05-20T12:00:00Z" },
  { id: 5, nombre: "Quinta en obra", cliente_nombre: "Otro cliente" },
];
const ids = l => l.map(p => p.id);

test("se puede traer de los activos y de los archivados; del que se está trabajando, no", () => {
  const r = presupuestosParaTraer(LISTA, 1);
  assert.deepEqual(ids(r.activos), [3, 5]);
  assert.deepEqual(ids(r.historicos), [2, 4]);
  // Trabajando en uno archivado, los demás siguen estando.
  const desdeHistorico = presupuestosParaTraer(LISTA, 2);
  assert.deepEqual(ids(desdeHistorico.activos), [1, 3, 5]);
  assert.deepEqual(ids(desdeHistorico.historicos), [4]);
});

test("la búsqueda mira los dos grupos, por nombre o cliente, sin tildes ni mayúsculas", () => {
  const lago = presupuestosParaTraer(LISTA, 99, "LAGO");
  assert.deepEqual([ids(lago.activos), ids(lago.historicos)], [[1], [2]]);
  assert.deepEqual(ids(presupuestosParaTraer(LISTA, 99, "arbol").activos), [3]);
  assert.deepEqual(ids(presupuestosParaTraer(LISTA, 99, "  remodelacion  ").historicos), [4]);
  assert.deepEqual(ids(presupuestosParaTraer(LISTA, 99, "constructora de prueba").activos), [3]);
  const nada = presupuestosParaTraer(LISTA, 99, "no existe");
  assert.deepEqual([nada.activos, nada.historicos], [[], []]);
});

test("el orden de cada grupo es el que traía la lista, y el tope es por grupo", () => {
  const muchos = Array.from({ length: 70 }, (_, k) => ({ id: k + 1, nombre: `P${k + 1}`, archivado_at: k % 2 ? "2026-01-01T00:00:00Z" : null }));
  const r = presupuestosParaTraer(muchos, 0, "", 10);
  assert.deepEqual(ids(r.activos), [1, 3, 5, 7, 9, 11, 13, 15, 17, 19]);
  assert.deepEqual(ids(r.historicos), [2, 4, 6, 8, 10, 12, 14, 16, 18, 20]);
  assert.deepEqual(presupuestosParaTraer(), { activos: [], historicos: [] });
});

test("la ventana lista los dos grupos y ya no deja afuera a los archivados", () => {
  const v = readFileSync(new URL("../src/modules/presupuestos/TraerDeOtro.jsx", import.meta.url), "utf8");
  assert.match(v, /presupuestosParaTraer\(presupuestos, actualId, busca\)/);
  assert.doesNotMatch(v, /!p\.archivado_at\)/);
  assert.match(v, /activos\.map\(fila\)/);
  assert.match(v, /historicos\.map\(fila\)/);
  assert.match(v, /HISTÓRICOS \(ARCHIVADOS\)/);
});
