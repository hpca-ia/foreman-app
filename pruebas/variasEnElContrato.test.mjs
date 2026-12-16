// Diferencias contra el contrato con varias cotizaciones (Hernán, 16/12/2026).
// Datos inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  cotizacionesDelAnalisis, tieneVarias, papelDeLaLinea, laProxima, marcaDe, sumaDe, proveedoresDe, comoUnoSolo,
} from "../src/modules/controlObra/variasEnElContrato.js";

const uno = { id: 1, modo: "contrato", proveedor: "Puertas Uno", archivo_nombre: "puertas.pdf", archivo_path: "obra-1/analisis/a.pdf",
  descuento: 0, items: [{ descripcion: "Puerta", monto: 100 }, { descripcion: "Marco", monto: 50.5 }] };
const dos = { ...uno, papeles: [{ n: 2, proveedor: "Closets Dos", archivo_nombre: "closets.pdf", archivo_path: "obra-1/analisis/b.pdf",
  descuento: 20, items: [{ descripcion: "Closet", monto: 300 }] }] };

test("una sola cotización: no se marca nada, y la orden la ve igual que siempre", () => {
  assert.equal(cotizacionesDelAnalisis(uno).length, 1);
  assert.equal(tieneVarias(uno), false);
  assert.equal(comoUnoSolo(uno), uno);
  assert.equal(laProxima(uno), 2);
});

test("con dos, cada una con su número y su proveedor", () => {
  const cs = cotizacionesDelAnalisis(dos);
  assert.deepEqual(cs.map(marcaDe), ["C1 · Puertas Uno", "C2 · Closets Dos"]);
  assert.deepEqual(cs.map(sumaDe), [150.5, 300]);
  assert.equal(tieneVarias(dos), true);
  assert.equal(laProxima(dos), 3);
  assert.equal(proveedoresDe(dos), "Puertas Uno y Closets Dos");
});

test("la orden y el PDF nombran a todos, y suman los descuentos", () => {
  const a = comoUnoSolo(dos);
  assert.equal(a.proveedor, "Puertas Uno y Closets Dos");
  assert.equal(a.archivo_nombre, "C1 · Puertas Uno (puertas.pdf) · C2 · Closets Dos (closets.pdf)");
  assert.equal(a.descuento, 20);
});

test("lo guardado antes es de la primera", () => {
  assert.equal(papelDeLaLinea({}), 1);
  assert.equal(papelDeLaLinea({ papel: null }), 1);
  assert.equal(papelDeLaLinea({ papel: 2 }), 2);
});

test("la comparación entre cotizaciones no se confunde con esto", () => {
  assert.deepEqual(cotizacionesDelAnalisis({ modo: "proformas", papeles: [{ n: 1 }, { n: 2 }] }), []);
  assert.equal(tieneVarias({ modo: "proformas", papeles: [{ n: 1 }, { n: 2 }, { n: 3 }] }), false);
});

test("sin nombre de proveedor, el del archivo", () => {
  assert.equal(marcaDe({ n: 3, proveedor: "", archivo_nombre: "cotizacion-closets.pdf" }), "C3 · cotizacion-closets");
});

test("la migración 234 solo agrega la columna, y se puede correr dos veces", () => {
  const sql = readFileSync(new URL("../supabase/migrations/234_varias_cotizaciones_contra_el_contrato.sql", import.meta.url), "utf8");
  assert.match(sql, /add column if not exists papel smallint/);
  assert.doesNotMatch(sql.replace(/--.*$/gm, ""), /\b(drop|delete|update|truncate)\b/i);
});
