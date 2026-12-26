// Gastos en órdenes de cambio que todavía no se aprobaron (Hernán, 17/12/2026).
// Datos inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  esperaAprobacion, ivaDelControl, montoDeLaPartida, ordenesParaGastar, repartirEnLaOrden,
  bloqueDeOrdenesPorAprobar, frenoPorGastos, sinOrdenesEnteras, opcionesPorAprobar, laPartida, gastosDeLaPartida,
} from "../src/modules/controlObra/gastosPorAprobar.js";
import { calcularControl } from "../src/modules/controlObra/calculos.js";
import { repartoDeRenglones, destinosPorFactura } from "../src/modules/controlObra/repartoDeFactura.js";

const ordenes = [
  { id: 5, numero: 5, codigo: "OC-05", titulo: "Cielo falso del lobby", estado: "enviada", anulada: false, reemplazada_at: null },
  { id: 6, numero: 6, codigo: null, titulo: "Puertas nuevas", estado: "borrador", anulada: false, reemplazada_at: null },
  { id: 7, numero: 7, codigo: "OC-07", titulo: "Jardinera", estado: "rechazada", anulada: false, reemplazada_at: null },
  { id: 8, numero: 8, codigo: "OC-08", titulo: "Pintura", estado: "enviada", anulada: false, reemplazada_at: "2026-12-10T10:00:00Z" },
  { id: 9, numero: 8, codigo: "OC-08-A", titulo: "Pintura, revisada", estado: "enviada", anulada: false, reemplazada_at: null, revision_de: 8 },
  { id: 10, numero: 10, codigo: "OC-10", titulo: "Ya aprobada", estado: "aprobada", anulada: false, reemplazada_at: null },
  { id: 11, numero: 11, codigo: "OC-11", titulo: "Anulada", estado: "enviada", anulada: true, reemplazada_at: null },
];
const lineas = [
  { id: 51, orden_id: 5, tipo: "aumenta", item: "ADIC-01", descripcion: "Cielo de gypsum", unidad: "m2", cantidad: 40, precio_unitario: 25, orden: 0 },
  { id: 52, orden_id: 5, tipo: "aumenta", item: "ADIC-02", descripcion: "Lámparas empotradas", unidad: "u", cantidad: 10, precio_unitario: 50, orden: 1 },
  { id: 53, orden_id: 5, tipo: "quita", item: "RED-01", descripcion: "Cielo de fibra mineral", unidad: "m2", cantidad: 40, precio_unitario: 10, orden: 2 },
  { id: 61, orden_id: 6, tipo: "aumenta", item: "ADIC-01", descripcion: "Puerta de madera", unidad: "u", cantidad: 2, precio_unitario: 0, orden: 0 },
  { id: 62, orden_id: 6, tipo: "aumenta", item: "ADIC-02", descripcion: "Cerradura", unidad: "u", cantidad: 2, precio_unitario: 0, orden: 1 },
  { id: 71, orden_id: 7, tipo: "aumenta", item: "ADIC-01", descripcion: "Jardinera de hormigón", unidad: "m", cantidad: 3, precio_unitario: 100, orden: 0 },
  { id: 81, orden_id: 8, tipo: "aumenta", item: "ADIC-01", descripcion: "Pintura vieja", unidad: "m2", cantidad: 1, precio_unitario: 1, orden: 0 },
  { id: 91, orden_id: 9, tipo: "aumenta", item: "ADIC-01", descripcion: "Pintura nueva", unidad: "m2", cantidad: 1, precio_unitario: 1, orden: 0 },
  { id: 101, orden_id: 10, tipo: "aumenta", item: "ADIC-01", descripcion: "Aprobada", unidad: "u", cantidad: 1, precio_unitario: 1, orden: 0 },
  { id: 111, orden_id: 11, tipo: "aumenta", item: "ADIC-01", descripcion: "Anulada", unidad: "u", cantidad: 1, precio_unitario: 1, orden: 0 },
];

test("espera aprobación: borrador o enviada, sin anular y sin reemplazar", () => {
  assert.deepEqual(ordenes.filter(esperaAprobacion).map(o => o.id), [5, 6, 9]);
});

test("la partida vale lo que va a valer su rubro: con IVA, y la reducción en negativo", () => {
  assert.equal(montoDeLaPartida(lineas[0], 15), 1150);
  assert.equal(montoDeLaPartida(lineas[2], 15), -460);
  assert.equal(ivaDelControl([{ iva_pct: null }, { iva_pct: 15 }]), 15);
  assert.equal(ivaDelControl([]), 0);
});

test("al costado se ofrecen solo las órdenes que esperan, y solo sus adiciones", () => {
  const p = ordenesParaGastar(ordenes, lineas, 15);
  assert.deepEqual(p.map(o => o.codigo), ["OC-05", "OC-06", "OC-08-A"]);
  assert.deepEqual(p[0].adiciones.map(a => a.id), [51, 52]);
  assert.equal(p[0].adiciones[0].texto, "ADIC-01 Cielo de gypsum");
  assert.equal(p[0].valor, 1725);
  // También como mapa { orden_id: [partidas] }, que es como las tiene el control.
  const mapa = {};
  lineas.forEach(l => { (mapa[l.orden_id] = mapa[l.orden_id] || []).push(l); });
  assert.deepEqual(ordenesParaGastar(ordenes, mapa, 15), p);
});

test("toda la orden: a prorrata de lo que vale cada adición, al centavo; sin precios, en partes iguales", () => {
  const [oc5, oc6] = ordenesParaGastar(ordenes, lineas, 15);
  assert.deepEqual(repartirEnLaOrden(100, oc5), [{ tipo: "linea", id: 51, monto: 66.67 }, { tipo: "linea", id: 52, monto: 33.33 }]);
  assert.deepEqual(repartirEnLaOrden(10.01, oc6).map(x => x.monto).reduce((a, b) => a + b, 0).toFixed(2), "10.01");
});

test("en la factura: la orden entera pasa a sus adiciones y la misma partida suma en una", () => {
  const p = ordenesParaGastar(ordenes, lineas, 15);
  const r = sinOrdenesEnteras([
    { tipo: "rubro", id: 1, monto: 10 },
    { tipo: "linea", id: 51, monto: 5 },
    { tipo: "orden", id: 5, monto: 100 },
  ], p);
  assert.deepEqual(r, [
    { tipo: "rubro", id: 1, monto: 10 },
    { tipo: "linea", id: 51, monto: 71.67 },
    { tipo: "linea", id: 52, monto: 33.33 },
  ]);
});

test("los renglones leídos también van a una partida o a la orden entera", () => {
  const r = repartoDeRenglones([{ destino: "ocl:51", monto: 50 }, { destino: "oc:5", monto: 50 }, { destino: "rubro:3", monto: 100 }], 230);
  assert.deepEqual(r.map(x => [x.tipo, x.id]), [["linea", 51], ["orden", 5], ["rubro", 3]]);
  assert.equal(r.reduce((t, x) => t + x.monto, 0), 230);
});

test("el control: lo de una partida sin rubro va aparte y no suma a ningún rubro", () => {
  const rubros = [{ id: 1, total_base: 1000, capitulo: "A" }];
  const facturas = [
    { id: 1, total: 300, planilla_id: 1, _planillaNumero: 1 },
    { id: 2, total: 200, planilla_id: 2, _planillaNumero: 2 },
  ];
  const asignaciones = [
    { factura_id: 1, obra_rubro_id: 1, monto: 100 },
    { factura_id: 1, obra_rubro_id: null, obra_actividad_id: null, orden_cambio_linea_id: 51, monto: 200 },
    { factura_id: 2, obra_rubro_id: null, obra_actividad_id: null, orden_cambio_linea_id: 51, monto: 150 },
    { factura_id: 2, obra_rubro_id: null, obra_actividad_id: null, orden_cambio_linea_id: 52, monto: 50 },
  ];
  const c = calcularControl({ rubros, facturas, asignaciones, planillaNumero: 2 });
  assert.equal(c[1].acumulado, 100);
  assert.equal(c._sinRepartir, 0);
  assert.deepEqual(c._porLineaDeOrden, { 51: { anterior: 200, periodo: 150 }, 52: { anterior: 0, periodo: 50 } });
  // Ya aprobada: la base le puso su rubro, y suma como cualquier otro.
  const aprobada = calcularControl({ rubros, facturas,
    asignaciones: [{ factura_id: 1, obra_rubro_id: 1, obra_actividad_id: null, orden_cambio_linea_id: 51, monto: 200 }], planillaNumero: 2 });
  assert.equal(aprobada[1].acumulado, 200);
  assert.deepEqual(aprobada._porLineaDeOrden, {});
});

test("el bloque: cada orden con sus partidas (+/−), su subtotal, lo gastado y el saldo de sus adiciones", () => {
  const b = bloqueDeOrdenesPorAprobar({
    ordenes, lineas, iva: 15,
    porLinea: { 51: { anterior: 200, periodo: 150 }, 52: { anterior: 0, periodo: 50 } },
  });
  assert.deepEqual(b.ordenes.map(o => o.codigo), ["OC-05", "OC-06", "OC-08-A"]);
  const oc5 = b.ordenes[0];
  assert.deepEqual(oc5.partidas.map(p => [p.item, p.monto, p.gastado, p.saldo]), [
    ["ADIC-01", 1150, 350, 800], ["ADIC-02", 575, 50, 525], ["RED-01", -460, 0, null],
  ]);
  assert.equal(oc5.adiciones, 1725);
  assert.equal(oc5.reducciones, -460);
  assert.equal(oc5.subtotal, 1265);
  assert.equal(oc5.gastado, 400);
  assert.equal(oc5.saldo, 1325);
  assert.equal(b.subtotal, 1265 + 0 + 1.15);
  assert.equal(b.gastado, 400);
});

test("lo que quedó en una orden que ya no se va a aprobar se pide reasignar, y dice por qué", () => {
  const facturas = [{ id: 1, razon_social: "PROVEEDOR INVENTADO", total: 90 }];
  const asignaciones = [
    { factura_id: 1, orden_cambio_linea_id: 71, obra_rubro_id: null, obra_actividad_id: null, monto: 10 },
    { factura_id: 1, orden_cambio_linea_id: 81, obra_rubro_id: null, obra_actividad_id: null, monto: 20 },
    { factura_id: 1, orden_cambio_linea_id: 111, obra_rubro_id: null, obra_actividad_id: null, monto: 30 },
    { factura_id: 1, orden_cambio_linea_id: 999, obra_rubro_id: null, obra_actividad_id: null, monto: 5 },
    // Esperando: no se reasigna. Aprobada y con rubro: tampoco.
    { factura_id: 1, orden_cambio_linea_id: 51, obra_rubro_id: null, obra_actividad_id: null, monto: 15 },
    { factura_id: 1, orden_cambio_linea_id: 101, obra_rubro_id: 7, obra_actividad_id: null, monto: 10 },
  ];
  const b = bloqueDeOrdenesPorAprobar({ ordenes, lineas, iva: 15, asignaciones, facturas });
  assert.deepEqual(b.paraReasignar.map(g => [g.monto, g.porque]), [
    [10, "La OC-07 se rechazó."],
    [20, "La OC-08 la reemplazó la OC-08-A."],
    [30, "La OC-11 se anuló."],
    [5, "La orden de cambio de este gasto ya no está."],
  ]);
  assert.equal(b.paraReasignar[0].partida, "Jardinera de hormigón");
});

test("en la factura se dice la partida: en ámbar si espera, en rojo con su porqué si no", () => {
  assert.deepEqual(laPartida(51, ordenes, lineas), { codigo: "OC-05", texto: "ADIC-01 Cielo de gypsum", espera: true, porque: "" });
  assert.equal(laPartida(71, ordenes, lineas).porque, "La OC-07 se rechazó.");
  assert.equal(laPartida(71, ordenes, lineas).espera, false);
});

test("el botón de cada renglón dice la partida elegida", () => {
  const o = opcionesPorAprobar(ordenesParaGastar(ordenes, lineas, 15));
  assert.deepEqual(o.slice(0, 3).map(x => [x.value, x.texto, x.grupo]), [
    ["oc:5", "Toda la OC-05, a prorrata (por aprobar)", "OC-05 por aprobar"],
    ["ocl:51", "ADIC-01 Cielo de gypsum", "OC-05 por aprobar"],
    ["ocl:52", "ADIC-02 Lámparas empotradas", "OC-05 por aprobar"],
  ]);
});

test("una partida con gastos no se borra: se dice cuántos y por cuánto", () => {
  const asignaciones = [{ orden_cambio_linea_id: 51, monto: 100 }, { orden_cambio_linea_id: 51, monto: 23.5 }, { orden_cambio_linea_id: 52, monto: 1 }];
  assert.equal(frenoPorGastos([53], asignaciones), "");
  assert.match(frenoPorGastos([51], asignaciones), /^No se puede borrar esta partida: tiene 2 gastos asignados por \$123,50\. Reasignalos antes/);
  assert.match(frenoPorGastos([51, 52], asignaciones, "esta orden"), /^No se puede borrar esta orden: tiene 3 gastos asignados por \$124,50\./);
  assert.match(frenoPorGastos([52], asignaciones), /tiene un gasto asignado por \$1,00/);
});

test("la lista de facturas dice que va a una orden por aprobar, y el control lista sus gastos", () => {
  const asignaciones = [{ factura_id: 3, orden_cambio_linea_id: 51, obra_rubro_id: null, obra_actividad_id: null, monto: 40 }];
  assert.deepEqual(destinosPorFactura(asignaciones, [], []), { 3: ["una orden de cambio por aprobar"] });
  const g = gastosDeLaPartida(51, { facturas: [{ id: 3, fecha: "2026-12-01", razon_social: "PROVEEDOR INVENTADO", total: 40 }], asignaciones });
  assert.deepEqual(g.map(x => [x.proveedor, x.monto]), [["PROVEEDOR INVENTADO", 40]]);
});

test("LAS FACTURAS DE CADA ADICIÓN, para verlas en la orden de cambio: con su papel, de qué orden de compra vinieron, sin las anuladas", async () => {
  const { facturasDeLasPartidas } = await import("../src/modules/controlObra/gastosPorAprobar.js");
  // Datos inventados: la adición 501 recibió una factura de una orden de compra
  // y un gasto de caja chica; la 502, una factura anulada; la 503, un rubro.
  const asignaciones = [
    { factura_id: 1, orden_cambio_linea_id: 501, obra_rubro_id: null, obra_actividad_id: null, monto: 460 },
    { factura_id: 2, orden_cambio_linea_id: 501, obra_rubro_id: null, obra_actividad_id: null, monto: 9.8 },
    { factura_id: 3, orden_cambio_linea_id: 502, obra_rubro_id: null, obra_actividad_id: null, monto: 50 },
    { factura_id: 4, orden_cambio_linea_id: 503, obra_rubro_id: 9, obra_actividad_id: null, monto: 70 },
  ];
  const facturas = [
    { id: 1, fecha: "2026-12-20T00:00:00", razon_social: "PROVEEDOR DE PRUEBA", numero_factura: "001-001-000000001", clase: "factura", tr: 12,
      archivo_url: "compra-7/factura.pdf", archivo_nombre: "factura.pdf" },
    { id: 2, fecha: "2026-12-22", razon_social: "FERRETERÍA DE PRUEBA", numero_factura: null, clase: "nota_venta", caja_gasto_id: 33 },
    { id: 3, fecha: "2026-12-21", razon_social: "OTRO DE PRUEBA", numero_factura: "9", clase: "factura", anulada_at: "2026-12-23" },
    { id: 4, fecha: "2026-12-21", razon_social: "UNO MÁS DE PRUEBA", numero_factura: "8", clase: "factura" },
  ];
  const r = facturasDeLasPartidas({ lineaIds: [501, 502, 503], asignaciones, facturas, ordenesDeCompra: [{ id: 7, factura_id: 1 }] });
  assert.deepEqual(Object.keys(r), ["501"]);
  assert.deepEqual(r[501], [
    { id: 2, fecha: "2026-12-22", proveedor: "FERRETERÍA DE PRUEBA", numero: "sin número", de: "caja chica", monto: 9.8, archivo: null, nombre: "" },
    { id: 1, fecha: "2026-12-20", proveedor: "PROVEEDOR DE PRUEBA", numero: "001-001-000000001", de: "ODC N° 7 · TR12", monto: 460,
      archivo: "compra-7/factura.pdf", nombre: "factura.pdf" },
  ]);
  assert.deepEqual(facturasDeLasPartidas(), {});
});
