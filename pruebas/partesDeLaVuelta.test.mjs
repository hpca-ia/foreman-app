// «Los gastos por rendir que dicen 12 no coinciden con los gastos de la caja
// abierta» (Hernán, 28/11/2026). Caja 9, Lizeth: 15 abiertos = 12 + 3 devueltos.
import test from "node:test";
import assert from "node:assert/strict";
import { partesDeLaVuelta, dondeEsta } from "../src/modules/cajaChica/lista.js";
import { proponerCierre } from "../src/modules/cajaChica/vuelta.js";

const gastos = [
  ...Array.from({ length: 12 }, (_, i) => ({ id: i + 1, fecha: `2026-11-${String(21 + (i % 7)).padStart(2, "0")}`, monto: 10, estado: i < 2 ? "aprobado" : "pendiente" })),
  { id: 182, fecha: "2026-10-30", monto: 2.96, estado: "devuelto" },
  { id: 118, fecha: "2026-11-07", monto: 3.25, estado: "devuelto" },
  { id: 98, fecha: "2026-11-12", monto: 13.5, estado: "devuelto" },
  { id: 50, fecha: "2026-11-15", monto: 99, estado: "aprobado", cierre_id: 28 },
];

test("15 abiertos = 12 por rendir + 3 devueltos; lo rendido no está", () => {
  const p = partesDeLaVuelta(gastos);
  assert.equal(p.abiertos.length, 15);
  assert.equal(p.porRendir.length, 12);
  assert.deepEqual(p.devueltos.map(g => g.id), [182, 118, 98]);
  assert.equal(p.sinAprobar.length, 10);
});

test("entran y quedan son los del corte, y suman los por rendir", () => {
  const prop = proponerCierre({ gastos, cierres: [{ numero: 5, hasta: "2026-11-20" }], hasta: "2026-11-24", hoy: "2026-11-28" });
  const p = partesDeLaVuelta(gastos, prop);
  assert.equal(p.entran.length + p.quedan.length, p.porRendir.length);
  assert.ok(p.entran.every(g => g.fecha <= "2026-11-24"));
});

// «Desaparecieron los que estaban devueltos» (Hernán, 30/12/2026): el que se
// devuelve después de cerrada su vuelta sigue marcado con ese cierre.
test("los devueltos son todos los de la caja: también el que quedó en un cierre", () => {
  const conUnoCerrado = [...gastos, { id: 620, fecha: "2026-12-20", monto: 7.5, estado: "devuelto", cierre_id: 56 }];
  const p = partesDeLaVuelta(conUnoCerrado);
  assert.deepEqual(p.devueltos.map(g => g.id), [182, 118, 98, 620]);
  assert.deepEqual(p.devueltosAbiertos.map(g => g.id), [182, 118, 98]);
  assert.deepEqual(p.devueltosDeCierres.map(g => g.id), [620]);
  // Lo abierto y lo que se rinde no cambian: el del cierre no vuelve a la vuelta abierta.
  assert.equal(p.abiertos.length, 15);
  assert.equal(p.porRendir.length, 12);
  assert.equal(p.sinAprobar.length, 10);
});

test("una caja sin nada abierto igual muestra sus devueltos", () => {
  const p = partesDeLaVuelta([
    { id: 1, fecha: "2026-12-01", monto: 10, estado: "aprobado", cierre_id: 55 },
    { id: 601, fecha: "2026-12-02", monto: 4, estado: "devuelto", cierre_id: 55 },
  ]);
  assert.equal(p.abiertos.length, 0);
  assert.deepEqual(p.devueltos.map(g => g.id), [601]);
});

test("cada gasto dice dónde está: en la vuelta abierta o en qué cierre", () => {
  const cierres = [{ id: 55, numero: 7 }, { id: 56, numero: 13 }];
  assert.equal(dondeEsta({ id: 1 }, cierres), "Vuelta abierta");
  assert.equal(dondeEsta({ id: 2, cierre_id: "56" }, cierres), "Cierre N° 13");
  assert.equal(dondeEsta({ id: 3, cierre_id: 99 }, cierres), "Un cierre");
});
