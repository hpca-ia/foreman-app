// QUITAR DEL PRESUPUESTO LO QUE NO SE VA A INSTALAR, antes de armar la orden de
// cambio, y el resumen por lo que pasa (Hernán, 14/12/2026). Todo inventado.
import { test } from "node:test";
import assert from "node:assert/strict";
import { esBaja, bajaDe, abrirBaja } from "../src/modules/controlObra/bajasDelContrato.js";
import { laProximaOrden, porLoQuePasa, cambioDesdeQueSeLeyo } from "../src/modules/controlObra/opcionesDeLaOrden.js";
import { contratoVigente } from "../src/modules/controlObra/rubrosVigentes.js";
import { comoVa, vaALaOrden } from "../src/modules/controlObra/cuentaDiferencias.js";
import { insumosDeOrden, pedidoDeRedaccion } from "../src/modules/controlObra/redactarOrden.js";

// Precio firmado sin IVA: 40, 200 y 20.
const FIRMADOS = [
  { id: 41, numero: "79", descripcion: "Luminaria empotrable", unidad: "u", cantidad: 10, total_base: 460, iva_pct: 15 },
  { id: 42, numero: "88", descripcion: "Lámpara decorativa", unidad: "u", cantidad: 3, total_base: 690, iva_pct: 15 },
  { id: 43, numero: "90", descripcion: "Riel para luminarias", unidad: "m", cantidad: 20, total_base: 460, iva_pct: 15 },
];
const rubros = contratoVigente(FIRMADOS, { ordenes: [], lineas: {} });
const linea = (id, campos) => ({ id, orden_cambio_id: null, ...campos });

test("sale entero, o queda una parte: siempre al precio que firmó el cliente", () => {
  const entero = bajaDe(rubros[1]).campos;
  assert.deepEqual([entero.cantidad, entero.monto, entero.hallazgo, entero.decision, entero.cantidad_papel], [3, 600, "menos_cantidad", "cobrar", 0]);
  assert.deepEqual([bajaDe(rubros[1], 1).campos.cantidad, bajaDe(rubros[1], "1").campos.monto], [2, 400]);
  assert.match(bajaDe(rubros[1], 3).error, /menos de lo que hay hoy en el contrato \(3 u\)/);
  for (const mal of [-1, "", "x"]) assert.ok(bajaDe(rubros[1], mal).error);
  assert.match(bajaDe({ id: 9, descripcion: "Sin precio", cantidad: 2 }).error, /no tiene precio/);
});

test("se distingue de lo que trajo la cotización y de una lectura vieja", () => {
  assert.equal(esBaja(linea(1, bajaDe(rubros[0]).campos)), true);
  assert.equal(esBaja({ hallazgo: "menos_cantidad", texto_papel: "Riel", cantidad_papel: 12, monto_papel: 100 }), false);
  assert.equal(esBaja({ hallazgo: "menos_cantidad", texto_papel: null, cantidad_papel: null, monto_papel: null }), false);
  assert.equal(esBaja({ hallazgo: "nuevo", cantidad_papel: 0 }), false);
});

test("entra en la orden como reducción, junto con lo que trajo la cotización", () => {
  const lineas = [
    linea(1, { hallazgo: "mas_cantidad", decision: "cobrar", obra_rubro_id: 41, descripcion: "Luminaria", unidad: "u", cantidad: 20, monto: 500, texto_papel: "Luminaria", cantidad_papel: 30, monto_papel: 750 }),
    linea(2, bajaDe(rubros[1], 1).campos),
  ];
  const o = laProximaOrden(lineas, { rubros, pct: 20 });
  assert.deepEqual(o.partidas.map(p => [p.tipo, p.obra_rubro_id, p.cantidad, p.precio_unitario]), [["aumenta", 41, 20, 40], ["quita", 42, 2, 200]]);
  // Una reducción no lleva costo.
  assert.equal(o.partidas[1].costo_unitario, null);
  assert.deepEqual([o.suma, o.resta, o.neto], [800, 400, 400]);
  assert.deepEqual([o.filas[1].delPresupuesto, o.filas[1].deLinea, o.filas[1].queda.cantidad], [true, 2, 1]);
  assert.equal(vaALaOrden(lineas[1]), true);
  assert.ok(comoVa(lineas));
  // NOVA lo cuenta como lo que es, sin un costo del proveedor que nadie dio.
  const dice = pedidoDeRedaccion(insumosDeOrden({ lineas: o.van, rubros }));
  assert.match(dice, /no se va a instalar: se descuenta al precio contratado/);
  assert.doesNotMatch(dice.split("PARTIDA 2")[1], /costo del proveedor/);
});

test("si otra orden movió el rubro, no sale más de lo que queda", () => {
  const guardada = linea(5, bajaDe(rubros[2]).campos);
  assert.equal(guardada.cantidad, 20);
  const con = cantidad => contratoVigente(FIRMADOS, { ordenes: [{ id: 1, codigo: "OC-01", estado: "aprobada" }], lineas: { 1: [{ tipo: "quita", obra_rubro_id: 43, cantidad }] } });
  assert.equal(laProximaOrden([guardada], { rubros: con(8) }).partidas[0].cantidad, 12);
  assert.equal(abrirBaja(guardada, con(20)), null);
  const nada = laProximaOrden([guardada], { rubros: con(20) });
  assert.deepEqual([nada.partidas.length, nada.sinArmar.map(l => l.id)], [0, [5]]);
  // Y no avisa que «otra orden lo movió» como si fuera una lectura vieja.
  assert.equal(cambioDesdeQueSeLeyo(guardada, con(8).find(r => r.id === 43)), null);
});

test("la orden se lee por lo que pasa, y los grupos suman lo mismo que el total", () => {
  const lineas = [
    linea(1, { hallazgo: "nuevo", decision: "cobrar", descripcion: "Driver", unidad: "u", cantidad: 2, monto: 50, texto_papel: "Driver", cantidad_papel: 2, monto_papel: 50 }),
    linea(2, { hallazgo: "mas_cantidad", decision: "cobrar", obra_rubro_id: 41, descripcion: "Luminaria", unidad: "u", cantidad: 5, monto: 100, texto_papel: "Luminaria", cantidad_papel: 15, monto_papel: 300 }),
    linea(3, { hallazgo: "subio_precio", decision: "reemplaza", obra_rubro_id: 42, descripcion: "Lámpara", unidad: "u", cantidad: 3, monto: 90, texto_papel: "Lámpara nueva", cantidad_papel: 3, monto_papel: 690 }),
    linea(4, bajaDe(rubros[2], 5).campos),
  ];
  const o = laProximaOrden(lineas, { rubros, pct: 0 });
  const g = porLoQuePasa(o.filas);
  assert.deepEqual(g.map(x => [x.id, x.filas.length, x.total]), [["nuevo", 1, 50], ["sube", 1, 200], ["reemplaza", 2, 90], ["baja", 1, -300]]);
  assert.equal(Math.round(g.reduce((t, x) => t + x.total, 0) * 100) / 100, o.neto);
  assert.deepEqual(porLoQuePasa([]), []);
});
