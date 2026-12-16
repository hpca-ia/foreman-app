// La cuenta de cada proveedor en su ficha, y la orden nueva que la trae sola
// (Hernán, 16/12/2026). Y la ficha «Borradores» de la lista de órdenes.
// Los nombres, números y correos son inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { aQueFicha, deQueFicha, paraLaFicha, dichoDeLosPuestos, DE_LA_FICHA } from "../src/modules/compras/transferencia.js";
import { CATEGORIAS } from "../src/modules/compras/categorias.js";

// Como lib/proveedores.js: lo que no distingue se saca antes de comparar.
const RELLENO = new Set(["ferreteria", "comercial", "sa", "s.a.", "cia", "ltda"]);
const nucleo = n => String(n ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[.,]/g, "")
  .split(/\s+/).filter(p => p && !RELLENO.has(p)).join(" ");
const parecido = (a, b) => { const x = nucleo(a.nombre), y = nucleo(b.nombre); return !!x && !!y && (x === y || x.includes(y) || y.includes(x)); };

const lista = [
  { id: 1, nombre: "FERRETERÍA INVENTADA", ruc: "1790000000001" },
  { id: 2, nombre: "Vidrios de Prueba S.A.", ruc: null },
  { id: 3, nombre: "Hermanos Repetidos", ruc: "1790000000002" },
  { id: 4, nombre: "Comercial Hermanos Repetidos", ruc: "1790000000003" },
];

test("A QUÉ FICHA VA: la del mismo nombre; con duda, ninguna; sin ninguno parecido, uno nuevo", () => {
  assert.deepEqual(aQueFicha({ lista, proveedor: "Ferretería Inventada", nucleo, parecido }), { id: 1 });
  assert.deepEqual(aQueFicha({ lista, proveedor: "VIDRIOS DE PRUEBA", nucleo, parecido }), { id: 2 });
  // Dos negocios que se llaman igual: no se adivina de quién es la cuenta.
  assert.equal(aQueFicha({ lista, proveedor: "Hermanos Repetidos Cía. Ltda.", nucleo, parecido }), null);
  // Uno que solo se parece («Inventada Norte» no es «Inventada»): tampoco.
  assert.equal(aQueFicha({ lista, proveedor: "Ferretería Inventada Norte", nucleo, parecido }), null);
  assert.deepEqual(aQueFicha({ lista, proveedor: "Maderas Nuevas", nucleo, parecido }), { nuevo: true });
  assert.equal(aQueFicha({ lista, proveedor: "  ", nucleo, parecido }), null);
});

test("DE QUÉ FICHA SE TRAEN: el RUC manda; sin él, el mismo nombre; una sola", () => {
  assert.equal(deQueFicha({ lista, ruc: "179000000000-1", nucleo }), 1);
  assert.equal(deQueFicha({ lista, proveedor: "vidrios de prueba", nucleo }), 2);
  // Dos que se llaman igual: sin el RUC no se sabe cuál; con el RUC, sí.
  assert.equal(deQueFicha({ lista, proveedor: "Hermanos Repetidos", nucleo }), null);
  assert.equal(deQueFicha({ lista, proveedor: "Hermanos Repetidos", ruc: "1790000000003", nucleo }), 4);
  // Mientras se escribe el nombre, una parte no trae la cuenta de otro.
  assert.equal(deQueFicha({ lista, proveedor: "Ferre", nucleo }), null);
  assert.equal(deQueFicha({ lista, proveedor: "Inventa", nucleo }), null);
  assert.equal(deQueFicha({ lista, proveedor: "", ruc: "", nucleo }), null);
  // Un RUC que no está en ninguna: por el nombre.
  assert.equal(deQueFicha({ lista, proveedor: "Ferretería Inventada", ruc: "0999999999001", nucleo }), 1);
});

test("LO QUE SE ESCRIBE EN LA FICHA: lo guardado, sin borrar con blanco lo que ya sabía", () => {
  const orden = { titular: "Empresa Inventada", identificacion: "1790000000001", banco: "Banco Pichincha", tipo_cuenta: "corriente", cuenta: "2100123456",
    correo: "Cobros@Prueba.invalid", contacto: "", entrega: "En obra" };
  const nueva = paraLaFicha(orden, null);
  assert.deepEqual(nueva, { titular: "Empresa Inventada", identificacion: "1790000000001", tipo_identificacion: "ruc", banco: "Banco Pichincha",
    tipo_cuenta: "corriente", cuenta: "2100123456", correo: "cobros@prueba.invalid", contacto: null });
  assert.deepEqual(Object.keys(nueva), DE_LA_FICHA);
  // Lo mismo otra vez: no se escribe.
  assert.equal(paraLaFicha(orden, nueva), null);
  // Otra orden con solo el teléfono: la cuenta sigue.
  assert.deepEqual(paraLaFicha({ contacto: "0990000000" }, nueva), { ...nueva, contacto: "0990000000" });
  // Otra cuenta: queda la última.
  assert.equal(paraLaFicha({ ...orden, cuenta: "2100999999" }, nueva).cuenta, "2100999999");
  // Nada de la cuenta, nada que escribir.
  assert.equal(paraLaFicha({ entrega: "En obra" }, null), null);
});

test("LO QUE SE DICE: de dónde salieron, sin escribir la cuenta entera", () => {
  const fila = { banco: "Banco Pichincha", tipo_cuenta: "ahorros", cuenta: "2200123456", correo: "cobros@prueba.invalid" };
  assert.equal(dichoDeLosPuestos({ de: "ficha", fila }),
    "Puestos de su ficha de proveedor: Banco Pichincha · cuenta de ahorros terminada en 3456 · cobros@prueba.invalid. Si cambió algo, corregilo acá o leé una foto.");
  assert.match(dichoDeLosPuestos({ de: "orden", fila, solicitudId: 80 }), /^Puestos de la orden N° 80 de este proveedor: /);
  assert.equal(dichoDeLosPuestos(null), "");
});

test("BORRADORES: las que se están armando tienen su ficha, al lado de «Por aprobar», y no están en otra", () => {
  assert.deepEqual(CATEGORIAS.map(c => c.id), ["por_aprobar", "borradores", "devueltas", "anuladas", "aprobadas", "todas"]);
  const borrador = { estado: "borrador" };
  assert.deepEqual(CATEGORIAS.filter(c => c.filtra(borrador)).map(c => c.id), ["borradores", "todas"]);
  for (const estado of ["pendiente_aprobacion", "requiere_info", "aprobada", "comprada", "recibida", "anulada"]) {
    assert.equal(CATEGORIAS.find(c => c.id === "borradores").filtra({ estado }), false, estado);
    assert.equal(CATEGORIAS.filter(c => c.id !== "todas" && c.filtra({ estado })).length, 1, estado);
  }
});

test("LA 232: una tabla aparte, cerrada al equipo, sin tocar datos", () => {
  const sql = readFileSync(new URL("../supabase/migrations/232_la_cuenta_en_la_ficha_del_proveedor.sql", import.meta.url), "utf8");
  assert.match(sql, /create table if not exists public\.proveedores_cuentas/);
  assert.match(sql, /proveedor_id\s+bigint primary key references public\.proveedores\(id\) on delete cascade/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /to authenticated using \(true\)/);
  assert.doesNotMatch(sql, /\b(update|delete from|drop|truncate)\b/i);
  // Las columnas que la orden escribe.
  for (const k of DE_LA_FICHA) assert.match(sql, new RegExp(`\\n  ${k}\\s`), k);
});
