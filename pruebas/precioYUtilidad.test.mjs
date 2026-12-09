import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { alCambiarElPrecio, alCopiarElRubro, alFijarElPrecio, paraFijar, baseEsCosto, margenSobre } from "../src/modules/presupuestos/precioYUtilidad.js";
import { compararConElPresupuesto, eleccionesDeEntrada, planDeLaVersion } from "../src/modules/presupuestos/versionesDelExcel.js";

// EL PRECIO, LA BASE Y LA UTILIDAD (Hernán, 2/12/2026: los rubros «vienen con
// ese porcentaje de utilidad arrastrando de otros presupuestos… no es una
// utilidad, es un ajuste de precio, lo que me puede dañar el presupuesto al
// encerar»).

// Los dos rubros de su captura.
const lavamanos = { id: 1, orden: 7001, capitulo: "Hidrosanitarios", descripcion: "Punto de agua", cantidad: 4, precio_base: 7.91, utilidad_pct: 342.48, precio_unitario: 35, total: 140 };
const inodoro = { id: 4, orden: 7004, capitulo: "Hidrosanitarios", descripcion: "Punto de desagüe", cantidad: 2, precio_base: 55.5, utilidad_pct: -28.86, precio_unitario: 39.48, total: 78.96 };

// Lo que hace «encerar»: Util% en 0, y el precio vuelve a la base.
const alEncerar = i => Math.round((Number(i.precio_base) || Number(i.precio_unitario)) * 100) / 100;

test("cambiar un precio a mano no crea utilidad: la base se mueve con el precio", () => {
  const rubro = { precio_base: 7.91, utilidad_pct: 0, precio_unitario: 7.91 };
  assert.deepEqual(alCambiarElPrecio(rubro, 35), { precio_unitario: 35, precio_base: 35, utilidad_pct: 0 });
  // Antes quedaba base 7,91 y «342,48 %»; ahora encerar no lo mueve.
  assert.equal(alEncerar({ ...rubro, ...alCambiarElPrecio(rubro, 35) }), 35);
  // Un rubro que nunca tuvo base: igual.
  assert.deepEqual(alCambiarElPrecio({ precio_base: null, utilidad_pct: 0, precio_unitario: 12 }, "18.5"), { precio_unitario: 18.5, precio_base: 18.5, utilidad_pct: 0 });
  assert.deepEqual(alCambiarElPrecio({}, 20), { precio_unitario: 20, precio_base: 20, utilidad_pct: 0 });
  // Se guarda en centavos.
  assert.equal(alCambiarElPrecio(rubro, "35.004").precio_unitario, 35);
});

test("la utilidad que se escribió en Util% no se pierde al cambiar el precio", () => {
  const rubro = { precio_base: 100, utilidad_pct: 15, precio_unitario: 115 };
  const c = alCambiarElPrecio(rubro, 138);
  assert.deepEqual(c, { precio_unitario: 138, precio_base: 120, utilidad_pct: 15 });
  // La base va en centavos, y el precio escrito no se toca.
  assert.deepEqual(alCambiarElPrecio({ precio_base: 30, utilidad_pct: 10, precio_unitario: 33 }, 35), { precio_unitario: 35, precio_base: 31.82, utilidad_pct: 10 });
  // Con un % negativo, también.
  assert.deepEqual(alCambiarElPrecio({ precio_base: 50, utilidad_pct: -20, precio_unitario: 40 }, 80), { precio_unitario: 80, precio_base: 100, utilidad_pct: -20 });
  // El precio en cero no borra la utilidad puesta.
  assert.deepEqual(alCambiarElPrecio(rubro, 0), { precio_unitario: 0, precio_base: 0, utilidad_pct: 15 });
  // Un «−100 %» no es una utilidad: salió de un precio en cero. El precio nuevo es la base.
  assert.deepEqual(alCambiarElPrecio({ precio_base: 40, utilidad_pct: -100, precio_unitario: 0 }, 25), { precio_unitario: 25, precio_base: 25, utilidad_pct: 0 });
});

test("sobre el costo que cotizó un proveedor, la base no se mueve y la diferencia es margen", () => {
  const rubro = { precio_base: 200, utilidad_pct: 10, precio_unitario: 220, cotizacion_proveedor: "Aceros del Sur" };
  assert.equal(baseEsCosto(rubro), true);
  assert.deepEqual(alCambiarElPrecio(rubro, 250), { precio_unitario: 250, utilidad_pct: 25 });
  assert.equal(margenSobre(250, 200), 25);
  assert.equal(margenSobre(35, 7.91), 342.48);
  // Sin el costo, es un rubro como cualquiera.
  assert.equal(baseEsCosto({ cotizacion_proveedor: "  " }), false);
  assert.deepEqual(alCambiarElPrecio({ precio_base: 0, utilidad_pct: 0, precio_unitario: 0, cotizacion_proveedor: "Aceros del Sur" }, 90), { precio_unitario: 90, precio_base: 90, utilidad_pct: 0 });
});

test("fijar el precio: el precio final queda, pasa a ser la base, y Util% queda en 0", () => {
  assert.deepEqual(alFijarElPrecio(lavamanos), { precio_base: 35, utilidad_pct: 0 });
  assert.deepEqual(alFijarElPrecio(inodoro), { precio_base: 39.48, utilidad_pct: 0 });
  // Antes de fijar, encerar los devolvía a $7,91 y $55,50. Después, no los mueve.
  assert.equal(alEncerar(lavamanos), 7.91);
  for (const r of [lavamanos, inodoro]) assert.equal(alEncerar({ ...r, ...alFijarElPrecio(r) }), r.precio_unitario);
  // No toca el precio ni el total: no vienen en lo que se guarda.
  assert.deepEqual(Object.keys(alFijarElPrecio(lavamanos)).sort(), ["precio_base", "utilidad_pct"]);
  // Un rubro sin base y con un %: también.
  assert.deepEqual(alFijarElPrecio({ precio_base: null, utilidad_pct: 12.5, precio_unitario: 80 }), { precio_base: 80, utilidad_pct: 0 });
  // Con Util% en 0 pero la base distinta del precio: encerar también lo movería.
  assert.deepEqual(alFijarElPrecio({ precio_base: 55.5, utilidad_pct: 0, precio_unitario: 39.48 }), { precio_base: 39.48, utilidad_pct: 0 });
});

test("lo que no se fija: lo que ya está fijo, lo que no tiene precio y el costo de una cotización", () => {
  assert.equal(alFijarElPrecio({ precio_base: 35, utilidad_pct: 0, precio_unitario: 35 }), null);
  assert.equal(alFijarElPrecio({ precio_base: null, utilidad_pct: 0, precio_unitario: 35 }), null, "sin base y sin %: no hay nada que fijar");
  assert.equal(alFijarElPrecio({ precio_base: 40, utilidad_pct: -100, precio_unitario: 0 }), null, "sin precio no hay qué fijar");
  assert.equal(alFijarElPrecio({ precio_base: 200, utilidad_pct: 10, precio_unitario: 220, cotizacion_proveedor: "Aceros del Sur" }), null, "fijarlo borraría el costo");
  assert.equal(alFijarElPrecio(null), null);
});

test("la lista para fijar va en el orden del presupuesto y dice cuántos quedan afuera, y por qué", () => {
  const items = [
    inodoro, lavamanos,
    { id: 2, orden: 7002, precio_base: 10, utilidad_pct: 0, precio_unitario: 10 },
    { id: 3, orden: 7003, precio_base: 200, utilidad_pct: 10, precio_unitario: 220, cotizacion_proveedor: "Aceros del Sur" },
    { id: 5, orden: 7005, precio_base: 40, utilidad_pct: -100, precio_unitario: 0 },
  ];
  const p = paraFijar(items);
  assert.deepEqual(p.seFijan.map(i => i.id), [1, 4]);
  assert.equal(p.conCosto, 1);
  assert.equal(p.sinPrecio, 1);
  assert.deepEqual(paraFijar([]), { seFijan: [], conCosto: 0, sinPrecio: 0 });
  assert.deepEqual(paraFijar(null).seFijan, []);
});

test("fijar no cambia el total del presupuesto", () => {
  const items = [lavamanos, inodoro];
  const antes = items.reduce((t, i) => t + i.total, 0);
  const despues = items.map(i => ({ ...i, ...alFijarElPrecio(i) })).reduce((t, i) => t + i.total, 0);
  assert.equal(despues, antes);
});

test("la pantalla usa la regla, y ya no anota la diferencia de precio como utilidad", () => {
  const armar = readFileSync(new URL("../src/modules/ModuloPresupuestos.jsx", import.meta.url), "utf8");
  const campos = readFileSync(new URL("../src/modules/presupuestos/camposRubro.jsx", import.meta.url), "utf8");
  const excel = readFileSync(new URL("../src/modules/presupuestos/versionesDelExcel.js", import.meta.url), "utf8");
  for (const [donde, codigo] of [["Armar", armar], ["Revisar", campos], ["el Excel", excel]]) {
    assert.match(codigo, /alCambiarElPrecio\(/, `${donde} usa la regla`);
    assert.doesNotMatch(codigo, /utilidad_pct:\s*Math\.round\(\(/, `${donde} no calcula una utilidad con la diferencia de precio`);
  }
  // Entrar a la casilla del precio ya no deja el precio viejo como base.
  assert.doesNotMatch(armar, /onFoco=\{[^}]*precio_base/);
  // La ventana está en la pantalla, y no pregunta con un cartel del navegador.
  assert.match(armar, /<FijarPrecios items=\{items\}/);
  assert.match(armar, /className="abrir-fijar-precios"/);
  const ventana = readFileSync(new URL("../src/modules/presupuestos/FijarPrecios.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(ventana, /window\.confirm|confirm\(/);
  // No viene ninguno marcado: cuál es ajuste lo sabe quien armó el presupuesto.
  assert.match(ventana, /useState\(\[\]\)/);
});

test("un rubro traído de otro presupuesto llega con el precio fijado (Hernán, 2/12/2026)", () => {
  // Los de su captura: el precio final viaja, el % del otro presupuesto no.
  assert.deepEqual(alCopiarElRubro(lavamanos), { precio_unitario: 35, precio_base: 35, utilidad_pct: 0 });
  assert.deepEqual(alCopiarElRubro(inodoro), { precio_unitario: 39.48, precio_base: 39.48, utilidad_pct: 0 });
  // Ya copiado, encerar no lo mueve y no hay nada que fijar.
  for (const r of [lavamanos, inodoro]) {
    const copia = { ...r, ...alCopiarElRubro(r) };
    assert.equal(alEncerar(copia), r.precio_unitario);
    assert.equal(alFijarElPrecio(copia), null);
  }
  // Uno sin base, y uno que ya estaba fijo: igual.
  assert.deepEqual(alCopiarElRubro({ precio_base: null, utilidad_pct: 0, precio_unitario: "12.5" }), { precio_unitario: 12.5, precio_base: 12.5, utilidad_pct: 0 });
  assert.deepEqual(alCopiarElRubro({ precio_base: 20, utilidad_pct: 0, precio_unitario: 20 }), { precio_unitario: 20, precio_base: 20, utilidad_pct: 0 });
  // Sin precio no hay qué fijar: llega como estaba.
  assert.deepEqual(alCopiarElRubro({ precio_base: 40, utilidad_pct: -100, precio_unitario: 0 }), { precio_unitario: 0, precio_base: 40, utilidad_pct: -100 });
  assert.deepEqual(alCopiarElRubro({}), { precio_unitario: 0, precio_base: 0, utilidad_pct: 0 });
  // La pantalla copia con esta regla, y no con la base y el % del otro presupuesto.
  const armar = readFileSync(new URL("../src/modules/ModuloPresupuestos.jsx", import.meta.url), "utf8");
  const copia = armar.slice(armar.indexOf("const filaCopiada"), armar.indexOf("async function traerRubros"));
  assert.match(copia, /\.\.\.alCopiarElRubro\(r\)/);
  assert.doesNotMatch(copia, /utilidad_pct:|precio_base:/);
});

test("actualizar desde Excel con el precio final: tampoco crea utilidad", () => {
  const fuenteId = 9;
  const linea = (precio, cantidad = 10) => ({ llave: "obra|contrapiso|1", capitulo: "Obra", descripcion: "Contrapiso", unidad: "m2", cantidad, precio, total: Math.round(cantidad * precio * 100) / 100 });
  const rubro = extra => ({ id: 1, orden: 1001, capitulo: "Obra", descripcion: "Contrapiso", unidad: "m2", cantidad: 10, precio_unitario: 20, total: 200,
    fuente_id: fuenteId, fuente_llave: "obra|contrapiso|1", fuente_valores: { capitulo: "Obra", descripcion: "Contrapiso", unidad: "m2", cantidad: 10, precio: 20 }, ...extra });
  const camposCon = (item, l) => {
    const c = compararConElPresupuesto({ items: [item], fuenteId, lineas: [l], trae: "final" });
    const plan = planDeLaVersion({ filas: c.filas, elecciones: eleccionesDeEntrada(c.filas), fuenteId, trae: "final", etiqueta: "Versión 2" });
    return plan.actualizar.find(x => x.id === 1)?.campos || {};
  };
  // Con base y sin utilidad: el precio del Excel pasa a ser la base.
  let c = camposCon(rubro({ precio_base: 20, utilidad_pct: 0 }), linea(26));
  assert.equal(c.precio_unitario, 26); assert.equal(c.precio_base, 26); assert.equal(c.utilidad_pct, 0); assert.equal(c.total, 260);
  // Con una utilidad puesta: se mantiene, y la base se acomoda.
  c = camposCon(rubro({ precio_base: 16, utilidad_pct: 25 }), linea(30));
  assert.equal(c.precio_unitario, 30); assert.equal(c.precio_base, 24); assert.equal(c.utilidad_pct, 25);
  // Si cambió solo la cantidad, ni la base ni la utilidad se tocan.
  c = camposCon(rubro({ precio_base: 16, utilidad_pct: 25 }), linea(20, 12));
  assert.equal(c.cantidad, 12); assert.equal(c.total, 240);
  assert.equal("precio_base" in c, false); assert.equal("utilidad_pct" in c, false);
  // Un rubro sin base sigue sin base: el Excel no dice cuánto cuesta.
  c = camposCon(rubro({ precio_base: null, utilidad_pct: 0 }), linea(26));
  assert.equal(c.precio_unitario, 26); assert.equal("precio_base" in c, false); assert.equal("utilidad_pct" in c, false);
});
