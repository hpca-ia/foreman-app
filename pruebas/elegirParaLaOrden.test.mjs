// Elegir un rubro del presupuesto para una orden de cambio, en el panel del
// costado (src/modules/controlObra/elegirParaLaOrden.js). Datos inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rubrosParaLaOrden, conElRubro, precioParaLaOrden, loQueYaSeMovio, cantidadSinEstaOrden, cambioDeCantidad,
  lasQueYaLoMueven, enCuantoQueda, conLaCantidad } from "../src/modules/controlObra/elegirParaLaOrden.js";
import { loQueFaltaEnLaPartida } from "../src/modules/controlObra/seguirLaOrden.js";

const piso = { id: 2, numero: "5.1", capitulo: "PISOS", descripcion: "Piso de prueba", unidad: "m2", cantidad: 100, precio_unitario: 30, iva_pct: 15, total_base: 3450 };

test("se ofrece lo que está: ni lo oculto, ni lo que una orden sacó, ni el renglón en negativo", () => {
  const r = [piso, { ...piso, id: 3, oculto: true }, { ...piso, id: 4, anulado_por_oc: 9 }, { ...piso, id: 5, origen: "orden_cambio", total_base: -345 }];
  assert.deepEqual(rubrosParaLaOrden(r).map(x => x.id), [2]);
  assert.deepEqual(rubrosParaLaOrden(null), []);
});

test("EL PRECIO QUE SE COPIA VA SIN IVA, aunque el rubro lo tenga guardado con el IVA adentro", () => {
  assert.equal(precioParaLaOrden(piso), 30);
  assert.equal(precioParaLaOrden({ ...piso, precio_unitario: 34.5 }), 30);
  // Sin cantidad no hay de dónde sacarlo: queda el escrito, o nada.
  assert.equal(precioParaLaOrden({ precio_unitario: 12 }), 12);
  assert.equal(precioParaLaOrden({}), "");
});

test("reducir queda atado al rubro, con su cantidad entera; adicionar copia y no lo toca", () => {
  assert.deepEqual(conElRubro({ tipo: "quita", cantidad: 1 }, piso), { tipo: "quita", cantidad: 100, obra_rubro_id: 2,
    rubro_codigo: "5.1", capitulo: "PISOS", descripcion: "Piso de prueba", unidad: "m2", precio_unitario: 30 });
  const mas = conElRubro({ tipo: "aumenta", cantidad: "8", costo_unitario: "21", id: 70 }, piso);
  assert.equal(mas.obra_rubro_id, "");
  assert.equal(mas.cantidad, "8", "la cantidad la pone quien arma la orden");
  assert.equal(mas.costo_unitario, "21");
  assert.equal(mas.id, 70, "sigue siendo la misma partida guardada");
});

test("una adición atada a otro rubro se suelta al tomar uno distinto, y sigue atada si es el mismo", () => {
  assert.equal(conElRubro({ tipo: "aumenta", obra_rubro_id: "9", rubro_codigo: "1.1" }, piso).obra_rubro_id, "");
  assert.equal(conElRubro({ tipo: "aumenta", obra_rubro_id: "2" }, piso).obra_rubro_id, "2");
});

test("debajo de cada rubro se lee lo que otras órdenes ya le movieron", () => {
  const quitas = {
    ordenes: [{ id: 1, codigo: "OC-01", estado: "aprobada" }, { id: 2, codigo: "OC-02", estado: "borrador" }, { id: 3, codigo: "OC-03", anulada: true }],
    lineas: { 1: [{ tipo: "quita", obra_rubro_id: 2, cantidad: 30 }], 2: [{ tipo: "quita", obra_rubro_id: 2, cantidad: 10 }], 3: [{ tipo: "quita", obra_rubro_id: 2, cantidad: 50 }] },
  };
  assert.deepEqual(loQueYaSeMovio([piso, { ...piso, id: 8 }], quitas), {
    2: { texto: "OC-01 le quita 30 · OC-02 le quita 10 (sin aprobar) · queda en 60 m2" },
  });
  assert.deepEqual(loQueYaSeMovio([piso]), {});
});

test("en la orden de cambio ningún rubro ni capítulo se elige en una lista desplegable", () => {
  for (const f of ["PanelOrdenesCambio", "ModalOrdenCambio"]) {
    const codigo = readFileSync(new URL(`../src/modules/controlObra/${f}.jsx`, import.meta.url), "utf8");
    assert.doesNotMatch(codigo, /<optgroup/, f);
    assert.match(codigo, /conElRubro\(/, f);
  }
});

// ── SOLO CAMBIAR LA CANTIDAD («un rubro existente quiero solo cambiar la cantidad») ──

test("se escribe en cuánto queda, y la orden suma o quita la diferencia al precio firmado", () => {
  assert.deepEqual(cambioDeCantidad(8, "28"), { tipo: "aumenta", cantidad: 20, diferencia: 20 });
  assert.deepEqual(cambioDeCantidad(45.5, "40.2"), { tipo: "quita", cantidad: 5.3, diferencia: -5.3 });
  assert.deepEqual(cambioDeCantidad(8, "0"), { tipo: "quita", cantidad: 8, diferencia: -8 });
  for (const v of ["", null, "x", "-3"]) assert.equal(cambioDeCantidad(8, v), null);
  const sube = conLaCantidad({ nueva: "" }, piso, 100, "120");
  assert.equal(sube.tipo, "aumenta"); assert.equal(sube.cantidad, 20); assert.equal(sube.precio_unitario, 30);
  assert.equal(sube.obra_rubro_id, 2, "es más de ese rubro, no un trabajo nuevo");
  const baja = conLaCantidad(sube, piso, 100, "70");
  assert.deepEqual([baja.tipo, baja.cantidad, baja.obra_rubro_id], ["quita", 30, 2]);
  assert.equal(conLaCantidad({}, piso, 100, "").cantidad, "", "sin número todavía no hay partida");
});

test("«hoy» cuenta lo que ya movieron las otras órdenes, y no esta", () => {
  const q = { ordenes: [{ id: 1, estado: "aprobada" }, { id: 2, estado: "borrador" }, { id: 3, estado: "rechazada" }],
    lineas: { 1: [{ tipo: "quita", obra_rubro_id: 2, cantidad: 30 }], 2: [{ tipo: "aumenta", clase: "mas", obra_rubro_id: 2, cantidad: 5 }], 3: [{ tipo: "quita", obra_rubro_id: 2, cantidad: 60 }] } };
  assert.equal(cantidadSinEstaOrden(piso, q), 75);
  assert.equal(cantidadSinEstaOrden(piso, q, 2), 70);
  assert.equal(cantidadSinEstaOrden(piso), 100);
});

test("si la orden ya lo movía, se encuentra esa partida para corregirla; un trabajo nuevo que lo nombra, no", () => {
  const partidas = [{ id: 1, tipo: "aumenta", clase: "mas", obra_rubro_id: "2", cantidad: 20 }, { id: 2, tipo: "aumenta", rubro_codigo: "5.1", cantidad: 3 },
    { id: 3, tipo: "aumenta", clase: "nuevo", obra_rubro_id: 2, cantidad: 9 }, { id: 4, tipo: "quita", obra_rubro_id: 7, cantidad: 1 }];
  assert.deepEqual(lasQueYaLoMueven(partidas, piso).map(l => l.id), [1, 2]);
  assert.equal(enCuantoQueda(100, partidas[0]), "120");
  assert.equal(enCuantoQueda(100, { tipo: "quita", cantidad: 130 }), "0");
});

test("cambiar la cantidad dice qué falta", () => {
  const l = { nueva: "", hoy: 100, precio_unitario: 30 };
  assert.match(loQueFaltaEnLaPartida(l), /Elegí a qué rubro/);
  assert.match(loQueFaltaEnLaPartida({ ...l, obra_rubro_id: 2 }), /en cuánto queda/);
  assert.match(loQueFaltaEnLaPartida({ ...l, obra_rubro_id: 2, nueva: "100" }), /no hay nada que cambiar/);
  assert.match(loQueFaltaEnLaPartida({ ...l, obra_rubro_id: 2, nueva: "90", precio_unitario: "" }), /no tiene precio/);
  assert.equal(loQueFaltaEnLaPartida({ ...l, obra_rubro_id: 2, nueva: "0" }), "");
});
