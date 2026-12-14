// EL LISTADO DE ÓRDENES: PROVEEDOR Y DESPUÉS EL CONCEPTO (Hernán, 14/12/2026:
// «ahora aparece el concepto y es difícil buscar»). Nombres inventados.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { proveedorDeLaOrden } from "../src/modules/compras/proveedorDeLaOrden.js";

const papel = (id, solicitud_id, proveedor, tipo = "cotizacion") => ({ id, solicitud_id, proveedor, tipo });

test("el de la orden manda; si no lo tiene, el de la cotización elegida", () => {
  const papeles = [papel(1, 10, "ALFA DE PRUEBA"), papel(2, 10, "BETA DE PRUEBA")];
  assert.deepEqual(proveedorDeLaOrden({ id: 10, proveedor: " GAMA  DE PRUEBA " }, papeles), { nombre: "GAMA DE PRUEBA", cotizan: [] });
  assert.deepEqual(proveedorDeLaOrden({ id: 10, proveedor: null, proforma_id: "2" }, papeles), { nombre: "BETA DE PRUEBA", cotizan: [] });
});

test("con una sola cotización es ese; con varias y ninguna elegida, se dice quiénes cotizaron y no se elige por él", () => {
  assert.equal(proveedorDeLaOrden({ id: 10 }, [papel(1, 10, "ALFA DE PRUEBA"), papel(5, 11, "OTRO")]).nombre, "ALFA DE PRUEBA");
  // Dos papeles del mismo proveedor, escrito distinto, son uno.
  assert.equal(proveedorDeLaOrden({ id: 10 }, [papel(1, 10, "Alfa de prueba"), papel(2, 10, "ALFA DE  PRUEBA")]).nombre !== "", true);
  assert.deepEqual(proveedorDeLaOrden({ id: 10 }, [papel(1, 10, "ALFA"), papel(2, 10, "BETA")]), { nombre: "", cotizan: ["ALFA", "BETA"] });
});

test("un comprobante de pago no es una cotización, y sin papeles no se inventa nada", () => {
  assert.deepEqual(proveedorDeLaOrden({ id: 10 }, [papel(1, 10, "BANCO DE PRUEBA", "pago")]), { nombre: "", cotizan: [] });
  assert.deepEqual(proveedorDeLaOrden({ id: 10 }), { nombre: "", cotizan: [] });
});

test("la fila: primero el proveedor y después el concepto, y se busca por el que muestra", () => {
  const lista = readFileSync(new URL("../src/modules/compras/ModuloCompras.jsx", import.meta.url), "utf8");
  assert.match(lista, /<div>PROVEEDOR<\/div><div>CONCEPTO<\/div><div>PROYECTO<\/div><div>EN QUÉ ESTÁ<\/div>/);
  const fila = lista.slice(lista.indexOf("{listas.map(s => {"));
  assert.ok(fila.indexOf('className="col-proveedor"') < fila.indexOf('className="col-concepto"'));
  assert.match(lista, /camposDeTexto = \["proveedor", "cotizan", "descripcion"/);
  assert.match(lista, /proveedor: p\.nombre \|\| null/);
});
