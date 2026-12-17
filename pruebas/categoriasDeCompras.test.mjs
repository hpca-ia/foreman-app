// Las categorías de la lista de órdenes de compra (Hernán, 3/12/2026: «esta
// categorización… está confuso o algo anda mal en cómo está distribuido.
// 1. Por aprobar o pendientes de aprobación. 2. Devueltas. 3. Anuladas.
// 4. Aprobadas. 5. Todas. No creo que deba haber más categorización»).
//
//   node --test pruebas/

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CATEGORIAS, CATEGORIA_INICIAL, YA_APROBADAS } from "../src/modules/compras/categorias.js";

const codigoDe = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const de = id => CATEGORIAS.find(c => c.id === id);
const ESTADOS = ["borrador", "pendiente_aprobacion", "requiere_info", "aprobada", "comprada", "recibida", "anulada"];

// Eran las cinco que pidió el 3/12; el 16/12 pidió dónde ver las que se están
// armando: «Borradores», al lado de «Por aprobar».
test("son las que pidió, en su orden, y se entra por lo que espera el visto", () => {
  assert.deepEqual(CATEGORIAS.map(c => c.label), ["Por aprobar", "Borradores", "Devueltas", "Anuladas", "Aprobadas", "Todas"]);
  assert.equal(CATEGORIA_INICIAL, "por_aprobar");
});

test("cada pedido está en UNA de las primeras, también el borrador, y «Todas» es la suma", () => {
  const fichas = CATEGORIAS.filter(c => c.id !== "todas");
  for (const estado of ESTADOS) {
    const donde = fichas.filter(c => c.filtra({ estado })).map(c => c.id);
    assert.equal(donde.length, 1, `${estado} → ${donde.join(", ") || "ninguna"}`);
    assert.equal(de("todas").filtra({ estado }), true);
  }
  assert.deepEqual(ESTADOS.filter(estado => de("borradores").filtra({ estado })), ["borrador"]);
  // Una lista cualquiera: las fichas suman todas.
  const pedidos = ["aprobada", "comprada", "recibida", "recibida", "requiere_info", "pendiente_aprobacion", "anulada", "borrador"].map((estado, id) => ({ id, estado }));
  const suma = fichas.reduce((t, c) => t + pedidos.filter(c.filtra).length, 0);
  assert.equal(suma, pedidos.length);
});

test("«Aprobadas» es todo lo que ya tiene el visto: esperando compra, comprada o recibida", () => {
  assert.deepEqual(YA_APROBADAS, ["aprobada", "comprada", "recibida"]);
  assert.deepEqual(ESTADOS.filter(estado => de("aprobadas").filtra({ estado })), ["aprobada", "comprada", "recibida"]);
  assert.deepEqual(ESTADOS.filter(estado => de("por_aprobar").filtra({ estado })), ["pendiente_aprobacion"]);
  assert.deepEqual(ESTADOS.filter(estado => de("devueltas").filtra({ estado })), ["requiere_info"]);
  assert.deepEqual(ESTADOS.filter(estado => de("anuladas").filtra({ estado })), ["anulada"]);
});

test("la pantalla usa esas cinco y no tiene una segunda fila de fichas", () => {
  const p = codigoDe("../src/modules/compras/ModuloCompras.jsx");
  assert.match(p, /const CUADROS = CATEGORIAS;/);
  assert.match(p, /useState\(CATEGORIA_INICIAL\)/);
  for (const vieja of ["Me toca a mí", "Abiertas", "Pagadas", "Con pendientes", "estadoF", "YA_ARRIBA"]) {
    assert.equal(p.includes(vieja), false, `no tiene que quedar «${vieja}»`);
  }
  // Lo que antes era una ficha se sigue leyendo en la fila: pagado, con pendiente, a quién espera.
  assert.match(p, /· PAGADO/);
  assert.match(p, /className="compra-con-pendiente"/);
});
