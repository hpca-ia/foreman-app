// De qué proveedor es el costo de un rubro, dicho debajo del rubro (Hernán,
// 28/11/2026: «que en notas se diga cuál es el proveedor»).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { notaDelProveedor, renglonDelProveedor } from "../src/modules/presupuestos/proveedorDelRubro.js";

const codigoDe = r => readFileSync(new URL(r, import.meta.url), "utf8");

test("el rubro que vino de la comparativa dice su proveedor", () => {
  assert.equal(notaDelProveedor({ cotizacion_proveedor: "Dekorando", comparativa_fila: "a3" }),
    "Proveedor: Dekorando · elegido en la comparativa");
  // Emparejado con un rubro que ya estaba: la marca empieza con «=».
  assert.equal(notaDelProveedor({ cotizacion_proveedor: "MADEVAL", comparativa_fila: "=b2" }),
    "Proveedor: MADEVAL · elegido en la comparativa");
  // De una proforma, sin la comparativa.
  assert.equal(notaDelProveedor({ cotizacion_proveedor: "Window World" }), "Proveedor: Window World");
});

test("si el renglón de la proforma se repartió entre varios rubros, se dice", () => {
  assert.equal(
    notaDelProveedor({ cotizacion_proveedor: "FOGA", comparativa_fila: "c1", cotizacion_renglon: "Cocina completa · repartido entre 3 rubros" }),
    "Proveedor: FOGA · elegido en la comparativa · repartido entre 3 rubros");
  assert.equal(renglonDelProveedor({ cotizacion_renglon: "Cocina completa · repartido entre 3 rubros" }),
    "En la proforma: «Cocina completa». Solo lo ve el equipo: no sale en el PDF del cliente.");
});

test("sin proveedor no hay línea", () => {
  assert.equal(notaDelProveedor({}), null);
  assert.equal(notaDelProveedor({ cotizacion_proveedor: "  " }), null);
  assert.equal(notaDelProveedor(null), null);
});

test("va debajo de la descripción del rubro y no se escribe en su nota, que sale en el PDF del cliente", () => {
  const p = codigoDe("../src/modules/ModuloPresupuestos.jsx");
  const desc = p.indexOf('titulo="Toca para editar la descripción"');
  const linea = p.indexOf('className="de-quien-es-el-costo"');
  const nota = p.indexOf("<NotaDeRubro item={item}");
  assert.ok(desc > 0 && linea > desc && nota > linea, "descripción, proveedor y nota, en ese orden");
  // Al pasar lo elegido al presupuesto no se toca la nota del rubro.
  const aplicar = p.slice(p.indexOf("async function aplicarElegidos"), p.indexOf("function cargarBase"));
  assert.doesNotMatch(aplicar, /nota\s*:/);
  // El PDF del cliente arma las notas con `nota`, no con el proveedor.
  assert.doesNotMatch(codigoDe("../src/modules/presupuestos/documentoPresupuesto.js"), /notaDelProveedor/);
});
