// En qué está una orden de compra que ya tiene el visto (Hernán, 3/12/2026:
// «en los aprobados esta diferenciación está confusa… Recibido ¿qué es? y el
// resto de textos confunde en qué está cada una»).
//
//   node --test pruebas/
//
// Todos los números son inventados.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CON_VISTO, pagoDe, enQueEsta, pagadoDeLasOrdenes } from "../src/modules/compras/enQueEsta.js";
import { YA_APROBADAS } from "../src/modules/compras/categorias.js";

const dice = x => { const q = enQueEsta(x); return q && `${q.titulo} | ${q.hecho}${q.toca ? ` | ${q.toca}` : ""}`; };

test("las órdenes con visto son las de la ficha «Aprobadas», y ninguna otra", () => {
  assert.deepEqual([...CON_VISTO].sort(), [...YA_APROBADAS].sort());
  for (const estado of ["borrador", "pendiente_aprobacion", "requiere_info", "anulada", undefined]) {
    assert.equal(enQueEsta({ estado }), null, `${estado} no tiene el visto: la fila sigue diciendo su estado`);
  }
});

test("recién aprobada: falta comprar, y le toca a compras", () => {
  assert.equal(dice({ estado: "aprobada", base: 500 }), "Por comprar | aprobada | compras");
  // Pagada antes de comprar (un anticipo, por ejemplo): sigue faltando comprar, y se dice que ya salió plata.
  assert.equal(dice({ estado: "aprobada", base: 500, pagado: 500, marcada: true }), "Por comprar | aprobada y pagada | compras");
  assert.equal(dice({ estado: "aprobada", base: 500, pagado: 200, marcada: true }), "Por comprar | aprobada · pagó una parte | compras");
});

test("comprada: dice si falta pagar, recibir o las dos cosas", () => {
  assert.equal(dice({ estado: "comprada", base: 500, pagado: 500, segun: "control" }), "Por recibir | comprada y pagada | quien la pidió");
  assert.equal(dice({ estado: "comprada", base: 500, pagado: 0, segun: "control" }), "Por pagar y recibir | comprada");
  assert.equal(dice({ estado: "comprada", base: 500, pagado: 150, segun: "control" }), "Por pagar el saldo y recibir | comprada · pagó una parte");
});

test("recibida sin pagar NO parece terminada: dice que falta pagar", () => {
  assert.equal(dice({ estado: "recibida", base: 500, pagado: 0, segun: "control" }), "Por pagar | comprada y recibida");
  assert.equal(dice({ estado: "recibida", base: 500 }), "Por pagar | comprada y recibida");
  assert.equal(enQueEsta({ estado: "recibida", base: 500 }).completa, false);
});

test("recibida con una parte pagada: falta el saldo, aunque el pedido tenga la marca de pagado", () => {
  assert.equal(dice({ estado: "recibida", base: 2000, pagado: 600, marcada: true, segun: "control" }),
    "Por pagar el saldo | comprada y recibida · pagó una parte");
});

test("comprada, pagada entera y recibida: completa", () => {
  const q = enQueEsta({ estado: "recibida", base: 500, pagado: 500, marcada: true, segun: "control" });
  assert.equal(q.titulo, "Completa");
  assert.equal(q.hecho, "comprada, pagada y recibida");
  assert.equal(q.completa, true);
  assert.equal(q.toca, null);
});

test("con todo hecho pero con un pendiente —o la factura sin papel— no dice «Completa»", () => {
  const q = enQueEsta({ estado: "recibida", base: 500, pagado: 500, segun: "control", conPendiente: true });
  assert.equal(q.titulo, "Con pendiente");
  assert.equal(q.completa, false);
  // Si además falta algo, el título es lo que falta: el pendiente va en su línea, abajo.
  assert.equal(enQueEsta({ estado: "recibida", base: 500, pagado: 0, segun: "control", conPendiente: true }).titulo, "Por pagar");
});

test("lo pagado: entero, una parte o nada", () => {
  assert.equal(pagoDe({ base: 500, pagado: 500 }), "entero");
  assert.equal(pagoDe({ base: 500, pagado: 499.999 }), "entero", "un centavo de redondeo no es un saldo");
  assert.equal(pagoDe({ base: 500, pagado: 650 }), "entero", "pagar de más no deja saldo");
  assert.equal(pagoDe({ base: 500, pagado: 499 }), "parte");
  assert.equal(pagoDe({ base: 500, pagado: 0 }), "nada");
  assert.equal(pagoDe({}), "nada");
});

test("sin un monto cierto de la compra no se dice «una parte»: no hay contra qué comparar", () => {
  assert.equal(pagoDe({ base: null, pagado: 300, marcada: true }), "entero");
  assert.equal(pagoDe({ base: 0, pagado: 300 }), "entero");
});

test("«se pagó» sin monto: vale la palabra del pedido, salvo que el control diga que no hay pagos", () => {
  assert.equal(pagoDe({ base: 500, pagado: 0, marcada: true, segun: "pedido" }), "entero");
  assert.equal(pagoDe({ base: 500, pagado: 0, marcada: true, segun: "control" }), "nada");
  assert.equal(pagoDe({ base: 500, pagado: 0, marcada: false, segun: "pedido" }), "nada");
});

// ── lo pagado de toda la lista ──────────────────────────────────────────────

const PEDIDOS = [
  { id: 1, estado: "aprobada", factura_id: null, pagado_at: null },
  { id: 2, estado: "aprobada", factura_id: null, pagado_at: "2026-11-20", pagado_monto: 300 },
  { id: 3, estado: "recibida", factura_id: 70, pagado_at: null },                              // pagada en el control, sin la marca en el pedido
  { id: 4, estado: "recibida", factura_id: 71, pagado_at: "2026-11-21", pagado_monto: 900 },   // el control dice otra cosa que el pedido
  { id: 5, estado: "recibida", factura_id: 72, pagado_at: null },                              // un anticipo que después se liquidó con su factura
  { id: 6, estado: "recibida", factura_id: 99, pagado_at: "2026-11-22", pagado_monto: 120 },   // su documento ya no está en el control
  { id: 7, estado: "comprada", factura_id: 73, pagado_at: null },                              // en el control, sin pagos
  { id: 8, estado: "pendiente_aprobacion", factura_id: null, pagado_at: null },
  { id: 9, estado: "anulada", factura_id: 70, pagado_at: "2026-11-01", pagado_monto: 50 },
];
const DOCUMENTOS = [
  { id: 70, facturada_con_id: null }, { id: 71, facturada_con_id: null },
  { id: 72, facturada_con_id: 80 }, { id: 73, facturada_con_id: null },
];
const PAGOS = [
  { factura_id: 70, monto: 250 }, { factura_id: 70, monto: "250.50" },
  { factura_id: 71, monto: 400 },
  { factura_id: 72, monto: 100 }, { factura_id: 80, monto: 350 },
  { factura_id: 555, monto: 9999 },
];

test("con el documento en el control mandan los pagos del control; sin él, lo que dice el pedido", () => {
  const r = pagadoDeLasOrdenes(PEDIDOS, DOCUMENTOS, PAGOS);
  assert.deepEqual(r[1], { pagado: 0, segun: "pedido" });
  assert.deepEqual(r[2], { pagado: 300, segun: "pedido" });
  assert.deepEqual(r[3], { pagado: 500.5, segun: "control" });
  assert.deepEqual(r[4], { pagado: 400, segun: "control" }, "no los 900 del pedido");
  assert.deepEqual(r[5], { pagado: 450, segun: "control" }, "el anticipo y la factura que lo liquidó");
  assert.deepEqual(r[6], { pagado: 120, segun: "pedido" }, "el documento ya no está: queda lo del pedido");
  assert.deepEqual(r[7], { pagado: 0, segun: "control" });
});

test("solo las órdenes con visto: las demás no entran", () => {
  const r = pagadoDeLasOrdenes(PEDIDOS, DOCUMENTOS, PAGOS);
  assert.deepEqual(Object.keys(r).map(Number).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7]);
});

test("si el control no contestó, cada orden queda con lo que dice su pedido", () => {
  const r = pagadoDeLasOrdenes(PEDIDOS);
  assert.deepEqual(r[4], { pagado: 900, segun: "pedido" });
  assert.deepEqual(r[3], { pagado: 0, segun: "pedido" });
  assert.deepEqual(pagadoDeLasOrdenes(null), {});
});

test("es la misma cuenta que hace el pedido por dentro, de a una", () => {
  // pagadoDeLaCompra: pagos del documento y de la factura que lo liquidó; sin documento, el pedido.
  const compras = readFileSync(new URL("../src/modules/compras/compras.js", import.meta.url), "utf8");
  assert.match(compras, /\.in\("factura_id", \[f\.id, f\.facturada_con_id\]\.filter\(Boolean\)\)/);
  assert.match(compras, /pagado: solicitud\?\.pagado_at \? Number\(solicitud\.pagado_monto\) \|\| 0 : 0, segun: "pedido"/);
  // Y la lista la pide una vez para todas, no una consulta por fila.
  assert.match(compras, /export async function pagadoDeLasCompras/);
  const lista = readFileSync(new URL("../src/modules/compras/ModuloCompras.jsx", import.meta.url), "utf8");
  assert.match(lista, /pagadoDeLasCompras\(s \|\| \[\]\)\.then\(setPagos/);
});

test("la fila ya no dice «PAGADO» ni «compras» a secas en una orden con visto", () => {
  const lista = readFileSync(new URL("../src/modules/compras/ModuloCompras.jsx", import.meta.url), "utf8");
  assert.match(lista, /className="en-que-esta">\{q\.titulo\}/);
  // Mientras lo pagado no llegó, de una orden con visto se dice solo su estado: no se adivina el pago.
  assert.match(lista, /\) : conVisto \? e\.label : \(/);
  assert.match(lista, /const estaEn = s => \(pagos \? enQueEsta\(/);
});
