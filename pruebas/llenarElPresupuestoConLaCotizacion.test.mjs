import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rubrosDeLaBase, pedidoDeEmparejar, emparejar, planDeLlenado } from "../src/modules/presupuestos/llenarBase.js";
import { cantidadCotizada, cotizadoEnCero, PEDIDO_DE_CANTIDAD } from "../src/modules/presupuestos/cantidadCotizada.js";

// El presupuesto está en blanco y el proveedor cotiza algunos de sus rubros:
// el precio va a cada rubro, no a un capítulo aparte.

const capitulos = [{ nombre: "PISOS", orden: 2 }, { nombre: "OBRA GRIS", orden: 1 }];
const items = [
  { id: "a", capitulo: "PISOS", orden: 2001, descripcion: "Porcelanato 60x60", unidad: "m2", cantidad: 120, precio_unitario: 0, total: 0 },
  { id: "b", capitulo: "PISOS", orden: 2002, descripcion: "Barredera", unidad: "ml", cantidad: 0, precio_unitario: 0, total: 0 },
  { id: "c", capitulo: "OBRA GRIS", orden: 1001, descripcion: "Contrapiso", unidad: "m2", cantidad: 50, precio_unitario: 10, total: 500 },
];
const base = rubrosDeLaBase({ capitulos, items });

test("la base va en el orden de la pantalla, con su número", () => {
  assert.deepEqual(base.map(b => [b.n, b.numero, b.id]), [[1, "1.1", "c"], [2, "2.1", "a"], [3, "2.2", "b"]]);
  assert.match(pedidoDeEmparejar(base), /2 \| PISOS \| Porcelanato 60x60 \| m2 \| 120/);
  assert.equal(pedidoDeEmparejar([]), "");
});

test("lo que NOVA dice se pasa a ids; lo inventado y lo repetido quedan sin rubro", () => {
  const r = emparejar([{ descripcion: "x", base: 2 }, { descripcion: "y", base: 99 }, { descripcion: "z", base: 2 }, { descripcion: "w", base: null }], base);
  assert.deepEqual(r.map(x => x.base_id), ["a", null, null, null]);
  assert.ok(!("base" in r[0]));
});

test("se escribe el precio; la cantidad del presupuesto manda", () => {
  const p = planDeLlenado([
    { descripcion: "Porcelanato", cantidad: 100, unidad: "m2", precio: 25.5, base_id: "a" },
    { descripcion: "Barredera", cantidad: 80, unidad: "ml", precio: 4, base_id: "b" },
    { descripcion: "Contrapiso", cantidad: 50, precio: 12, base_id: "c" },
    { descripcion: "Transporte", cantidad: 1, precio: 60, base_id: null },
  ], base);
  const de = id => p.cambios.find(c => c.id === id);
  assert.equal(de("a").cantidad, 120); assert.equal(de("a").total, 3060); assert.equal(de("a").ponerCantidad, false);
  // sin cantidad en el presupuesto: entra la cotizada
  assert.equal(de("b").cantidad, 80); assert.equal(de("b").total, 320); assert.equal(de("b").ponerCantidad, true);
  // ya tenía precio: lo que entra es la diferencia
  assert.equal(de("c").precioAntes, 10); assert.equal(de("c").total, 600);
  assert.equal(p.entra, 3060 + 320 + 100);
  assert.deepEqual(p.sueltos.map(s => s.descripcion), ["Transporte"]);
  assert.deepEqual(p.repetidos, []);
});

test("dos renglones al mismo rubro se avisan", () => {
  const p = planDeLlenado([{ precio: 1, base_id: "a" }, { precio: 2, base_id: "a" }], base);
  assert.deepEqual(p.repetidos, ["a"]);
});

test("LA CANTIDAD QUE DICE EL PAPEL: sin cantidad es un global y vale por 1; un 0 escrito es 0", () => {
  assert.deepEqual([undefined, null, "", "  ", "glb"].map(cantidadCotizada), [1, 1, 1, 1, 1]);
  assert.deepEqual([0, "0", "0.00", 0.0, 3, "2.5", 1].map(cantidadCotizada), [0, 0, 0, 0, 3, 2.5, 1]);
  assert.equal(cotizadoEnCero({ cantidad: 0, precio_unitario: 1800 }), true);
  assert.equal(cotizadoEnCero({ cantidad: "0", precio_unitario: 92 }), true);
  assert.equal(cotizadoEnCero({ cantidad: 0, precio_unitario: 0 }), false, "sin precio no hay nada que avisar");
  assert.equal(cotizadoEnCero({ cantidad: null, precio_unitario: 350 }), false, "un global no está en cero");
  assert.equal(cotizadoEnCero({ cantidad: 2, precio_unitario: 350 }), false);
  assert.match(PEDIDO_DE_CANTIDAD, /si esta escrita en 0, pon 0, no la cambies por 1/);
  assert.match(PEDIDO_DE_CANTIDAD, /no trae ninguna cantidad[^.]*pon null/);
});

test("el renglón con precio y cantidad 0 entra a su rubro en $0, no como si fuera 1; el global sin cantidad sigue valiendo por 1", () => {
  const p = planDeLlenado([
    // El rubro «Barredera» no tiene cantidad en el presupuesto, y la cotización la trae en 0.
    { descripcion: "Barredera (opción, sin contar)", cantidad: 0, unidad: "ml", precio: 1800, base_id: "b" },
    // El presupuesto sí tiene cantidad: manda la suya, como siempre.
    { descripcion: "Porcelanato", cantidad: 0, unidad: "m2", precio: 25, base_id: "a" },
  ], base);
  const de = id => p.cambios.find(c => c.id === id);
  assert.equal(de("b").cantidad, 0); assert.equal(de("b").total, 0); assert.equal(de("b").precio_unitario, 1800);
  assert.equal(de("a").cantidad, 120); assert.equal(de("a").total, 3000);
  assert.equal(p.entra, 3000, "los 1.800 que el papel no contó no entran");
  // Un global, sin cantidad: vale por 1.
  const g = planDeLlenado([{ descripcion: "Barredera instalada, global", cantidad: null, precio: 400, base_id: "b" }], base);
  assert.equal(g.cambios[0].cantidad, 1); assert.equal(g.cambios[0].total, 400);
});

test("la pantalla usa esa misma cuenta al sumar, al escribir y al pedirle la lectura a NOVA", () => {
  const panel = readFileSync(new URL("../src/modules/CotizacionPanel.jsx", import.meta.url), "utf8");
  const modulo = readFileSync(new URL("../src/modules/ModuloPresupuestos.jsx", import.meta.url), "utf8");
  // La revisión no vuelve a poner 1 donde el papel dice 0, y avisa cuáles vienen así.
  assert.doesNotMatch(panel, /cantidad \|\| 1/);
  assert.ok(panel.split("cantidadCotizada(r.cantidad)").length - 1 >= 5);
  assert.match(panel, /className="cotizados-en-cero"/);
  // Lo que se agrega como capítulo se escribe con la cantidad del papel.
  const aplicar = modulo.slice(modulo.indexOf("async function aplicarCotizacion("), modulo.indexOf("async function importarCotizacion("));
  assert.ok(aplicar.length > 500);
  assert.doesNotMatch(aplicar, /cantidad\)?\|\|1/);
  assert.match(aplicar, /cantidad:cantidadCotizada\(r\.cantidad\)/);
  assert.match(aplicar, /total:centavos\(cantidadCotizada\(r\.cantidad\)\*/);
  assert.match(modulo, /const pedido = prompt \+ PEDIDO_DE_CANTIDAD \+ NO_SON_RUBROS/);
});
