import test from "node:test";
import assert from "node:assert/strict";
import {
  estadoDelReparto, enPartesIguales, aProrrata, porcentajeDe, montoDelPorcentaje, marcar, marcarTodos,
  desdeLosRenglones, repartosParaElControl, partesDeLaOrden,
} from "../src/modules/compras/repartoDeLaCompra.js";

// Rubros inventados de una agrupación: uno grande, uno chico, y lo que quita una orden.
const rubros = [
  { id: 1, numero: "1", descripcion: "Mampostería", actividad_id: 7, total_base: 10000 },
  { id: 2, numero: "2", descripcion: "Enlucido", actividad_id: 7, total_base: 500 },
  { id: 3, numero: "3", descripcion: "Pintura", actividad_id: 7, total_base: 1500 },
  { id: 4, numero: "4", descripcion: "(–) lo que quita la orden", actividad_id: 7, total_base: -800 },
];
const linea = (id, monto = 0) => ({ tipo: "rubro", id, monto });

test("EN PARTES IGUALES: el último se queda con el resto y la suma da exacta", () => {
  const r = enPartesIguales([linea(1), linea(2), linea(3)], 100);
  assert.deepEqual(r.map(x => x.monto), [33.33, 33.33, 33.34]);
  assert.equal(estadoDelReparto(r, 100).cuadrado, true);
});

test("A PRORRATA de lo que pesa cada uno: la misma cuenta del control", () => {
  const r = aProrrata([linea(1), linea(2)], rubros, 1050);
  assert.deepEqual(r.map(x => x.monto), [1000, 50]);
  // Lo que quita una orden no pesa.
  const conElQuitado = aProrrata([linea(1), linea(4)], rubros, 500);
  assert.deepEqual(conElQuitado.map(x => x.monto), [500, 0]);
});

test("EL PORCENTAJE calcula el monto, y el monto dice su porcentaje", () => {
  assert.equal(montoDelPorcentaje("60", 1234.5), 740.7);
  assert.equal(porcentajeDe({ monto: 740.7 }, 1234.5), 60);
  assert.equal(porcentajeDe({ monto: 10 }, 0), "");
});

test("MARCAR no reparte: arranca en cero; marcar de nuevo lo saca; marcar todos no repite", () => {
  let r = marcar([], 1);
  assert.deepEqual(r, [linea(1, 0)]);
  r = marcarTodos(r, [1, 2, 3]);
  assert.deepEqual(r.map(x => x.id), [1, 2, 3]);
  r = marcar(r, 2);
  assert.deepEqual(r.map(x => x.id), [1, 3]);
});

test("CUÁNTO FALTA Y CUÁNTO SOBRA, al centavo", () => {
  assert.deepEqual(estadoDelReparto([linea(1, 60), linea(2, 30)], 100), { repartido: 90, falta: 10, sobra: 0, cuadrado: false });
  assert.deepEqual(estadoDelReparto([linea(1, 80), linea(2, 30)], 100), { repartido: 110, falta: 0, sobra: 10, cuadrado: false });
  assert.equal(estadoDelReparto([linea(1, 99.995)], 100).cuadrado, true);
});

test("LO QUE VIAJA AL CONTROL: cada rubro con lo suyo, y lo que falta al destino de la orden", () => {
  const { repartos, sinAsignar } = repartosParaElControl([linea(1, 600), linea(3, 300), linea(2, 0)], 1000, { obra_actividad_id: 7 });
  assert.deepEqual(repartos, [
    { obra_rubro_id: 1, monto: 600 }, { obra_rubro_id: 3, monto: 300 }, { obra_actividad_id: 7, monto: 100 },
  ]);
  assert.equal(sinAsignar, 0);
  // Una orden contra un rubro: lo que falta, a ese rubro.
  assert.deepEqual(repartosParaElControl([linea(1, 600)], 1000, { obra_rubro_id: 2 }).repartos.at(-1), { obra_rubro_id: 2, monto: 400 });
  // Sin destino, lo que falta queda por asignar y se dice cuánto.
  assert.deepEqual(repartosParaElControl([linea(1, 600)], 1000, null), { repartos: [{ obra_rubro_id: 1, monto: 600 }], sinAsignar: 400 });
  // Cuadrado: nada al destino.
  assert.equal(repartosParaElControl([linea(1, 1000)], 1000, { obra_actividad_id: 7 }).repartos.length, 1);
  // Sin reparto: nada, y el documento va entero al destino como siempre.
  assert.deepEqual(repartosParaElControl([], 1000, { obra_actividad_id: 7 }), { repartos: [], sinAsignar: 0 });
});

test("LOS RENGLONES DE NOVA, cada uno a su rubro, llevados al total con el IVA", () => {
  // El papel trae 800 + 200 sin IVA; el documento es por 1.150.
  const items = [{ obra_rubro_id: 1, monto: 800 }, { obra_rubro_id: 3, monto: 200 }];
  assert.deepEqual(desdeLosRenglones(items, 1150, rubros).map(x => [x.id, x.monto]), [[1, 920], [3, 230]]);
  // Uno sin rubro: los asignados se llevan su parte, no el total.
  const unoSolo = desdeLosRenglones([{ obra_rubro_id: 1, monto: 800 }, { obra_rubro_id: null, monto: 200 }], 1150, rubros);
  assert.deepEqual(unoSolo.map(x => [x.id, x.monto]), [[1, 920]]);
  // Dos renglones al mismo rubro se suman.
  assert.deepEqual(desdeLosRenglones([{ obra_rubro_id: 1, monto: 100 }, { obra_rubro_id: 1, monto: 100 }], 230, rubros).map(x => [x.id, x.monto]), [[1, 230]]);
  assert.deepEqual(desdeLosRenglones([{ obra_rubro_id: null, monto: 10 }], 11.5, rubros), []);
});

test("UN RENGLÓN A LA ADICIÓN DE UNA ORDEN DE CAMBIO POR APROBAR: viaja como su partida, no como un rubro", () => {
  // Una factura inventada de 1.150: 600 al rubro 1 y 400 a la adición 3 de
  // una orden de cambio que todavía no se aprueba (el mismo número que el
  // rubro 3, a propósito: no son lo mismo).
  const items = [{ obra_rubro_id: 1, monto: 600 }, { destino: "ocl:3", monto: 400 }];
  const reparto = desdeLosRenglones(items, 1150, rubros);
  assert.deepEqual(reparto.map(x => [x.tipo, x.id, x.monto]), [["rubro", 1, 690], ["linea", 3, 460]]);
  const { repartos, sinAsignar } = repartosParaElControl(reparto, 1150, { obra_actividad_id: 7 });
  assert.deepEqual(repartos, [{ obra_rubro_id: 1, monto: 690 }, { orden_cambio_linea_id: 3, monto: 460 }]);
  assert.equal(sinAsignar, 0);
  // Tocar el rubro 3 en el panel lo suma: no saca la partida que se llama igual.
  const conRubro = marcar(reparto, 3);
  assert.deepEqual(conRubro.map(x => [x.tipo, x.id]), [["rubro", 1], ["linea", 3], ["rubro", 3]]);
  assert.deepEqual(marcar(conRubro, 3).map(x => [x.tipo, x.id]), [["rubro", 1], ["linea", 3]]);
  assert.deepEqual(marcarTodos(reparto, [1, 3]).map(x => [x.tipo, x.id]), [["rubro", 1], ["linea", 3], ["rubro", 3]]);
  // A prorrata se reparte entre los rubros lo que no fue a la partida.
  const prorrata = aProrrata([...reparto, linea(3)], rubros, 1150);
  assert.deepEqual(prorrata.find(x => x.tipo === "linea"), { tipo: "linea", id: 3, monto: 460 });
  // Una orden viva contada en sus rubros: lo de la partida no es de ningún rubro todavía.
  assert.deepEqual(partesDeLaOrden(1150, items, rubros), [{ obra_rubro_id: 1, monto: 690 }, { resto: true, monto: 460 }]);
});
