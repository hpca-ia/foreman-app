// LOS RENGLONES DE LAS COTIZACIONES, AL CONTRATO DE LIQUIDACIONES (Hernán,
// 29/12/2026: «en liquidaciones los ítems de las cotizaciones deben llenarse
// como parte del contrato»). Todos los datos son inventados.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  nombreLimpio, rubrosDeLaLectura, ordenesDelContrato, papelesDeEsasOrdenes, cotizacionesDelContrato,
  sePuedeTraer, lasQueEntranSolas, filasDelContrato, dichoDeLoTraido, estadoDeLaCotizacion,
} from "../src/modules/liquidaciones/renglonesDesdeCotizaciones.js";

const leer = ruta => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");
const nucleo = t => String(t || "").toLowerCase().trim();

const CONTRATO = { id: 1, obra_id: 10, proveedor_nombre: "Pinturas Inventadas, Cía. Ltda." };
// 31: aprobada y a su nombre · 32: detrás de un anticipo, a otro nombre · 33: de otro proveedor
// 34: a su nombre y sin aprobar · 35: a su nombre, anulada · 36: a su nombre, en otro proyecto
// 37: a su nombre, con dos cotizaciones y ninguna elegida · 38: a su nombre, sin leer
const ORDENES = [
  { id: 31, obra_id: 10, descripcion: "Pintura interior", proveedor: "PINTURAS INVENTADAS CIA LTDA", estado: "aprobada", proforma_id: 301, factura_id: null },
  { id: 32, obra_id: 10, descripcion: "Pintura de fachada", proveedor: "Maestro Inventado", estado: "recibida", proforma_id: null, factura_id: 900 },
  { id: 33, obra_id: 10, descripcion: "Vidrios", proveedor: "Vidriería de Prueba", estado: "aprobada", proforma_id: null, factura_id: null },
  { id: 34, obra_id: 10, descripcion: "Sin el visto", proveedor: "Pinturas Inventadas Cía. Ltda.", estado: "pendiente_aprobacion", proforma_id: null, factura_id: null },
  { id: 35, obra_id: 10, descripcion: "Anulada", proveedor: "Pinturas Inventadas Cía. Ltda.", estado: "anulada", proforma_id: null, factura_id: null },
  { id: 36, obra_id: 11, descripcion: "Otro proyecto", proveedor: "Pinturas Inventadas Cía. Ltda.", estado: "aprobada", proforma_id: null, factura_id: null },
  { id: 37, obra_id: 10, descripcion: "Dos cotizaciones", proveedor: "Pinturas Inventadas Cía. Ltda.", estado: "comprada", proforma_id: null, factura_id: null },
  { id: 38, obra_id: 10, descripcion: "Sin leer", proveedor: "Pinturas Inventadas Cía. Ltda.", estado: "aprobada", proforma_id: null, factura_id: null },
];
const cot = (id, solicitud_id, mas = {}) => ({ id, solicitud_id, tipo: "cotizacion", storage_path: `compras/${solicitud_id}/c${id}.pdf`, nombre: `cotizacion-${id}.pdf`, monto: null, proveedor: null, es_factura: false, papel_es: null, lectura: null, ...mas });
const ADJUNTOS = [
  cot(300, 31, { nombre: "la-que-no-se-eligio.pdf" }),
  cot(301, 31, { lectura: { subtotal: 1000, iva: 150, total: 1150, renglones: 3 } }),
  cot(320, 32, { lectura: { subtotal: null, iva: null, total: 800, renglones: 1 } }),
  cot(330, 33), cot(340, 34), cot(360, 36), cot(370, 37), cot(371, 37), cot(380, 38),
  { id: 399, solicitud_id: 31, tipo: "pago", storage_path: "compras/31/pago.pdf", nombre: "pago.pdf" },
];
const ITEMS = [
  { id: 1, adjunto_id: 301, orden: 1, descripcion: "Pintura de caucho en paredes", cantidad: 120, unidad: "m2", unitario: 5, monto: 600, aprobado: true, obra_rubro_id: 70 },
  { id: 2, adjunto_id: 301, orden: 2, descripcion: "Empaste", cantidad: 100, unidad: "m2", unitario: null, monto: 300, aprobado: null, obra_rubro_id: 71 },
  { id: 3, adjunto_id: 301, orden: 3, descripcion: "Andamios", cantidad: 1, unidad: "gl", unitario: 100, monto: 100, aprobado: false, obra_rubro_id: null },
  { id: 4, adjunto_id: 320, orden: 1, descripcion: "Pintura de fachada, mano de obra", cantidad: null, unidad: null, unitario: null, monto: 800, aprobado: null, obra_rubro_id: null },
  { id: 5, adjunto_id: 300, orden: 1, descripcion: "De la cotización que no se eligió", cantidad: 1, unidad: "u", unitario: 999, monto: 999, aprobado: null, obra_rubro_id: null },
];
// Un anticipo del control (su pago es de la TR de la orden 32) y uno descartado que apuntaba a la 33.
const ANTICIPOS = [
  { id: 1, origen: "control", pago_id: 500, factura_id: null, solicitud_id: null, descartado_at: null },
  { id: 2, origen: "orden", pago_id: null, factura_id: null, solicitud_id: 33, descartado_at: "2026-12-20" },
  { id: 3, origen: "manual", pago_id: null, factura_id: null, solicitud_id: null, descartado_at: null },
];
const PAGOS = [{ id: 500, factura_id: 900 }];
const armar = (mas = {}) => cotizacionesDelContrato({ contrato: CONTRATO, anticipos: ANTICIPOS, pagos: PAGOS, ordenes: ORDENES, adjuntos: ADJUNTOS, items: ITEMS, rubros: [], nucleo, ...mas });

test("el nombre se compara como en la base: mayúsculas, sin tildes ni signos, y la Ñ no es N", () => {
  assert.equal(nombreLimpio("  Pinturas Inventadas, Cía. Ltda. "), "PINTURAS INVENTADAS CIA LTDA");
  assert.equal(nombreLimpio("Peña & Hijos"), "PEÑA HIJOS");
  assert.notEqual(nombreLimpio("Peña"), nombreLimpio("Pena"));
  // La regla de la base está en la 242: si cambia una, cambia la otra.
  assert.match(leer("supabase/migrations/242_anticipos_entregados_y_anexos.sql"),
    /translate\(upper\(coalesce\(p_texto, ''\)\), 'ÁÉÍÓÚÜÀÈÌÒÙ', 'AEIOUUAEIOU'\), '\[\^A-Z0-9Ñ\]\+', ' ', 'g'\)/);
});

test("sus órdenes: las de sus anticipos y las aprobadas a su nombre en el proyecto", () => {
  const suyas = ordenesDelContrato({ contrato: CONTRATO, anticipos: ANTICIPOS, pagos: PAGOS, ordenes: ORDENES });
  assert.deepEqual(suyas.map(s => [s.orden.id, s.porAnticipo]), [[31, false], [32, true], [37, false], [38, false]]);
  // Sin proveedor escrito no se le atribuye ninguna por el nombre.
  assert.deepEqual(ordenesDelContrato({ contrato: { ...CONTRATO, proveedor_nombre: "" }, anticipos: ANTICIPOS, pagos: PAGOS, ordenes: ORDENES }).map(s => s.orden.id), [32]);
  // De esas, los papeles con los que se compró: la elegida de la 31, la única de la 32 y de la 38; la 37 no dice cuál.
  assert.deepEqual(papelesDeEsasOrdenes(suyas, ADJUNTOS, nucleo), [301, 320, 380]);
});

test("los renglones que vienen son los que se compran: sin el que no se aprobó, y con el rubro que ya tenían", () => {
  const [a, b, c, d] = armar();
  assert.deepEqual([a.ordenId, b.ordenId, c.ordenId, d.ordenId], [31, 32, 37, 38]);
  assert.equal(a.papel.id, 301, "la cotización elegida, no la otra");
  assert.deepEqual(a.renglones.map(f => [f.descripcion, f.unidad, f.cantidad, f.precio_unitario, f.obra_rubro_id]), [
    ["Pintura de caucho en paredes", "m2", 120, 5, 70],
    ["Empaste", "m2", 100, 3, 71], // sin unitario en el papel: su total ÷ la cantidad
  ]);
  assert.equal(a.noVan, 1);
  assert.equal(a.total, 900);
  assert.equal(a.leida, true);
  assert.equal(a.ivaAdentro, false);
  // El global: sin cantidad y con su valor, va 1 por ese valor.
  assert.deepEqual(b.renglones.map(f => [f.cantidad, f.precio_unitario, f.global]), [[1, 800, true]]);
  assert.equal(b.porAnticipo, true);
  assert.equal(b.total, 800);
  // Varias y ninguna elegida: no se trae ninguna. Sin leer: se ofrece que NOVA la lea.
  assert.equal(c.varias, 2);
  assert.equal(c.papel, undefined);
  assert.equal(d.leida, false);
  assert.equal(d.renglones.length, 0);
});

test("qué se puede traer con un toque y qué entra solo", () => {
  const lista = armar();
  assert.deepEqual(lista.filter(sePuedeTraer).map(c => c.ordenId), [31, 32]);
  assert.deepEqual(lasQueEntranSolas(lista).map(c => c.ordenId), [31, 32]);
  // La que ya está en el contrato no se ofrece de nuevo ni entra sola.
  const con = armar({ rubros: [{ id: 9, cotizacion_adjunto_id: 301 }, { id: 10, cotizacion_adjunto_id: 301 }, { id: 11, cotizacion_adjunto_id: null }] });
  assert.equal(con[0].yaEstan, 2);
  assert.deepEqual(lasQueEntranSolas(con).map(c => c.ordenId), [32]);
  // La única de su orden que dice otro nombre se puede traer a mano, pero sola no entra.
  const otro = armar({ adjuntos: ADJUNTOS.map(a => (a.id === 320 ? { ...a, proveedor: "Otro Que Cotizó" } : a)) });
  assert.equal(otro[1].otroNombre, "Otro Que Cotizó");
  assert.equal(sePuedeTraer(otro[1]), true);
  assert.deepEqual(lasQueEntranSolas(otro).map(c => c.ordenId), [31]);
});

test("las filas que se guardan llevan de qué cotización vinieron, y no arrastran un rubro que ya no está", () => {
  const [a] = armar();
  assert.deepEqual(filasDelContrato(a, 4), [
    { orden: 5, descripcion: "Pintura de caucho en paredes", unidad: "m2", cantidad: 120, precio_unitario: 5, obra_rubro_id: 70, cotizacion_adjunto_id: 301 },
    { orden: 6, descripcion: "Empaste", unidad: "m2", cantidad: 100, precio_unitario: 3, obra_rubro_id: 71, cotizacion_adjunto_id: 301 },
  ]);
  assert.deepEqual(filasDelContrato(a, 0, [{ id: 70 }]).map(f => f.obra_rubro_id), [70, null]);
});

test("los precios con el IVA adentro y el descuento del papel se dicen, no se corrigen solos", () => {
  // Los renglones suman el total del papel (con IVA) y no su subtotal.
  const items = [{ id: 1, adjunto_id: 301, orden: 1, descripcion: "Pintura", cantidad: 10, unidad: "m2", unitario: 11.5, monto: 115, aprobado: null }];
  const adjuntos = [cot(301, 31, { lectura: { subtotal: 100, iva: 15, total: 115, descuento: 20 } })];
  const [c] = armar({ ordenes: [ORDENES[0]], anticipos: [], pagos: [], adjuntos, items });
  assert.equal(c.ivaAdentro, true);
  assert.equal(c.descuento, 20);
  assert.equal(c.renglones[0].precio_unitario, 11.5, "el precio viene como dice el papel");
  const dicho = dichoDeLoTraido([c]);
  assert.match(dicho, /^Traje el renglón de la cotización de la orden de compra 31\. Está en «Renglones del contrato»: revisalo, se corrige ahí\./);
  assert.match(dicho, /Los precios de la orden 31 ya traen el IVA y el contrato va sin IVA: corregilos\./);
  assert.match(dicho, /trae un descuento de \$20,00 que no entra en los renglones/);
  assert.match(estadoDeLaCotizacion(c), /^1 renglón · \$115,00 · sus precios ya traen el IVA$/);
});

test("lo que se dice al traer y al lado de cada orden", () => {
  const [a, b, c, d] = armar();
  assert.equal(dichoDeLoTraido([]), "");
  assert.equal(dichoDeLoTraido([a, b]),
    "Traje 3 renglones de las cotizaciones de las órdenes de compra 31 y 32. Están en «Renglones del contrato»: revisalos, se corrigen ahí. "
    + "De la orden 31 no vino un renglón que no se aprobó. Donde el papel no dice la cantidad, va 1 por el valor del renglón.");
  assert.equal(estadoDeLaCotizacion(a), "2 renglones · $900,00 · 1 sin aprobar no viene");
  assert.equal(estadoDeLaCotizacion(c), "Tiene 2 cotizaciones y no dice con cuál se compró: se elige en la orden.");
  assert.equal(estadoDeLaCotizacion(d), "Sus renglones todavía no se leyeron.");
  assert.equal(estadoDeLaCotizacion({ ...a, yaEstan: 2 }), "2 renglones de esta cotización ya están en el contrato.");
});

test("lo leído por NOVA sigue comprobando el rubro contra el presupuesto, y el global vale también ahí", () => {
  const f = rubrosDeLaLectura([
    { descripcion: " Enlucido ", unidad: "m2", cantidad: 10, unitario: 4, monto: 40, rubro_id: 7 },
    { descripcion: "Rubro que no existe", cantidad: 1, unitario: 5, monto: 5, rubro_id: 99 },
    { descripcion: "Mano de obra", monto: 250 },
    { descripcion: "", cantidad: 1, unitario: 1, monto: 1 },
  ], [{ id: 7 }]);
  assert.deepEqual(f.map(x => [x.descripcion, x.cantidad, x.precio_unitario, x.obra_rubro_id, x.global]), [
    ["Enlucido", 10, 4, 7, false], ["Rubro que no existe", 1, 5, null, false], ["Mano de obra", 1, 250, null, true],
  ]);
});

test("la migración 245 agrega solo una columna opcional, y nada de lo que ya había cambia", () => {
  const sql = leer("supabase/migrations/245_renglones_desde_la_cotizacion.sql");
  assert.match(sql, /alter table public\.liq_contrato_rubros\s+add column if not exists cotizacion_adjunto_id bigint references public\.compras_adjuntos\(id\) on delete set null;/);
  assert.doesNotMatch(sql, /create or replace function|drop /i);
});

test("en la pantalla: la lista sale de sus órdenes, se trae con un toque, y lo que NOVA lee ahí no escribe en la orden", () => {
  const datos = leer("src/modules/liquidaciones/datos.js");
  assert.match(datos, /export async function cotizacionesDelContrato\(contrato\)/);
  assert.match(datos, /export async function traerCotizaciones\(contratoId, cotizaciones = \[\], rubrosObra = null\)/);
  // No trae dos veces la misma: mira lo que ya hay antes de guardar.
  assert.match(datos, /const faltan = pedidas\.filter\(c => !ya\.has\(Number\(c\.papel\.id\)\)\);\s+if \(!faltan\.length\) return \{ traidas: \[\], yaEstaban: true \};/);
  // Sin la 245 no se rompe nada: no hay lista, y lo demás sigue igual.
  assert.match(datos, /if \(e0\) return falta\(e0\) \? \{ cotizaciones: \[\], sin245: true \}/);
  // Liquidaciones solo LEE las órdenes de compra: nunca escribe en ellas.
  for (const tabla of ["compras_solicitudes", "compras_adjuntos", "compras_items"]) {
    assert.doesNotMatch(datos, new RegExp(`from\\("${tabla}"\\)\\s*\\.(insert|update|delete|upsert)`));
  }
  const cuadro = leer("src/modules/liquidaciones/CotizacionesDelContrato.jsx");
  assert.match(cuadro, /if \(!lista\.length\) return null;/);
  assert.match(cuadro, /Traer sus \$\{n\} renglones al contrato/);
  assert.match(cuadro, /Que NOVA la lea/);
  assert.match(cuadro, /Ver el papel/);
  const ficha = leer("src/modules/liquidaciones/FichaContrato.jsx");
  assert.match(ficha, /traidas\.current = await traerSusCotizaciones\(nid, b\.proveedor_nombre, obraNueva\);/);
  // Entran solas solo mientras el contrato no tiene renglones.
  assert.match(ficha, /const cots = r\.otro && !rubros\.length \? await traerSusCotizaciones\(/);
  assert.match(ficha, /<CotizacionesDelContrato contrato=\{k\}/);
  const lector = leer("src/modules/liquidaciones/LeerOferta.jsx");
  assert.match(lector, /cotizacion_adjunto_id: papel\?\.adjuntoId \|\| null/);
  assert.doesNotMatch(lector, /leerYGuardar|compras_items/);
});

// En los datos reales hay cotizaciones que listan lo que se hace y ponen un solo valor al pie.
test("una cotización con un solo valor al pie: sus renglones vienen sin precio, y se dice con el total del papel", () => {
  const items = [
    { id: 1, adjunto_id: 301, orden: 1, descripcion: "Derrocamiento", cantidad: 12, unidad: "m2", unitario: null, monto: null, aprobado: null },
    { id: 2, adjunto_id: 301, orden: 2, descripcion: "Desalojo", cantidad: 3, unidad: "viajes", unitario: null, monto: null, aprobado: null },
  ];
  const [c] = armar({ ordenes: [ORDENES[0]], anticipos: [], pagos: [], adjuntos: [cot(301, 31, { monto: 950, lectura: { subtotal: null, iva: null, total: 950 } })], items });
  assert.deepEqual(c.renglones.map(f => [f.cantidad, f.precio_unitario, f.global]), [[12, 0, false], [3, 0, false]]);
  assert.equal(c.sinPrecio, 2);
  assert.equal(c.totalDelPapel, 950);
  assert.equal(sePuedeTraer(c), true, "vienen igual: lo que se hace y cuánto ya está escrito");
  assert.equal(estadoDeLaCotizacion(c), "2 renglones sin precio: su papel solo dice el total, $950,00");
  assert.match(dichoDeLoTraido([c]), /De la orden 31 2 renglones vinieron sin precio: su cotización no lo dice por renglón, solo un total de \$950,00\. Escribilo en la tabla\./);
  // Con algunos sin precio y otros con: se dice cuántos.
  const [d] = armar({ ordenes: [ORDENES[0]], anticipos: [], pagos: [], adjuntos: [cot(301, 31)], items: [...items, { id: 3, adjunto_id: 301, orden: 3, descripcion: "Pintura", cantidad: 2, unidad: "u", unitario: 10, monto: 20, aprobado: null }] });
  assert.equal(estadoDeLaCotizacion(d), "3 renglones · $20,00 · 2 sin precio");
});

