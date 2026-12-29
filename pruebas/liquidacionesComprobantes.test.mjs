// Liquidaciones: los comprobantes de los anticipos, que la planilla anexa sola.
//
// Hernán, 29/12/2026: «Los anticipos deben tener documento subido a la orden de
// compra o caja chica, que jale los comprobantes a liquidación como anexo».
//
//   node --test pruebas/
//
// Acá va la regla que elige el comprobante de cada anticipo y lo que la
// planilla hace con él. No toca la base: lo que se lee de cada lado va de
// ejemplo. Todos los nombres, números y rutas son inventados.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { comprobantesDelAnticipo, anexosDeLosAnticipos, conComprobantes, cualAnticipo, nombreDelPapel,
  cotizacionDeLaOrden, sobreLaCotizacion, esComprobante, rotuloDelPapel } from "../src/modules/liquidaciones/reglas.js";
import { hojaDeLiquidacion, paraQueEs } from "../src/modules/liquidaciones/hoja.js";
import { filasDeExcel } from "../src/modules/liquidaciones/excel.js";

const codigoDe = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");

// Lo que hay de cada lado, inventado: tres TR del control, dos órdenes de
// compra con sus papeles y un gasto de caja chica.
const fuentes = () => ({
  pagos: [
    { id: 10, factura_id: 100, archivo_url: null },                       // pago de una orden, sin comprobante propio
    { id: 11, factura_id: 101, archivo_url: "control/pagos/transferencia.pdf" }, // pago con su comprobante en el control
    { id: 12, factura_id: 102, archivo_url: null },                       // pago sin comprobante: queda el papel de la TR
    { id: 13, factura_id: 103, archivo_url: "" },                         // caja chica que ya entró al control, sin papel allá
    { id: 14, factura_id: 104, archivo_url: null },                       // nada de nada
    { id: 15, factura_id: 100, archivo_url: null },                       // el segundo pago de la misma orden
  ],
  facturas: [
    { id: 100, tr: 45, clase: "factura", numero_factura: "001-001-000045", razon_social: "PINTURAS INVENTADAS", archivo_url: "control/tr45.pdf" },
    { id: 101, tr: 46, clase: "anticipo", numero_factura: "", razon_social: "PINTURAS INVENTADAS", archivo_url: "control/tr46.pdf" },
    { id: 102, tr: 47, clase: "recibo", numero_factura: "R-9", razon_social: "PINTURAS INVENTADAS", archivo_url: "control/tr47.jpg" },
    { id: 103, tr: 48, clase: "recibo", numero_factura: "", razon_social: "Persona Inventada", archivo_url: null, caja_gasto_id: 7 },
    { id: 104, tr: 49, clase: "recibo", numero_factura: "", razon_social: "Persona Inventada", archivo_url: " " },
  ],
  ordenes: [{ id: 12, factura_id: 100 }],
  adjuntos: [
    { id: 1, solicitud_id: 12, tipo: "cotizacion", storage_path: "compras/12/cotizacion.pdf", monto: 2000 },
    { id: 2, solicitud_id: 12, tipo: "pago", storage_path: "compras/12/anticipo.jpg", monto: 800 },
    { id: 3, solicitud_id: 12, tipo: "pago", storage_path: "compras/12/saldo.jpg", monto: 1200 },
    { id: 4, solicitud_id: 30, tipo: "pago", storage_path: "compras/30/pago.pdf", monto: null },
    { id: 5, solicitud_id: 30, tipo: "pago", storage_path: "", monto: 50 },
  ],
  gastos: [{ id: 7, archivo_url: "caja/gasto7.jpg" }, { id: 8, archivo_url: "caja/gasto8.jpg" }],
});
const rutas = lista => lista.map(x => x.ruta);

test("el comprobante de un anticipo que salió de una orden de compra es el comprobante de pago que se subió en la orden", () => {
  const r = comprobantesDelAnticipo({ id: 1, origen: "control", pago_id: 10, monto: 800 }, fuentes());
  // La orden tiene dos pagos: va el de este valor. Detrás, la cotización con la que se compró.
  assert.deepEqual(r, [
    { nombre: "Comprobante de pago · ODC12 · TR45", ruta: "compras/12/anticipo.jpg", que: "pago" },
    { nombre: "Cotización · ODC12", ruta: "compras/12/cotizacion.pdf", que: "cotizacion" },
  ]);
  assert.deepEqual(rutas(comprobantesDelAnticipo({ id: 2, origen: "control", pago_id: 15, monto: 1200 }, fuentes()).filter(esComprobante)), ["compras/12/saldo.jpg"]);
  // Si ningún comprobante dice ese valor, van todos los de la orden: no se adivina cuál es.
  assert.deepEqual(rutas(comprobantesDelAnticipo({ id: 1, origen: "control", pago_id: 10, monto: 999 }, fuentes()).filter(esComprobante)),
    ["compras/12/anticipo.jpg", "compras/12/saldo.jpg"]);
});

// Hernán, 29/12/2026: «también quiero ver la cotización en caso de existir, para verificar lo contratado».
test("la cotización de la orden: la elegida o la única; una factura no es cotización; con varias sin elegir, ninguna", () => {
  const orden = { id: 40, proveedor: "CARPINTERÍA INVENTADA", proforma_id: null, estado: "aprobada" };
  const una = { id: 1, solicitud_id: 40, tipo: "cotizacion", storage_path: "compras/40/proforma.pdf", proveedor: "Carpintería Inventada" };
  const factura = { id: 2, solicitud_id: 40, tipo: "cotizacion", storage_path: "compras/40/factura.pdf", es_factura: true };
  const nota = { id: 3, solicitud_id: 40, tipo: "cotizacion", storage_path: "compras/40/nota.pdf", papel_es: "nota_venta" };
  const otra = { id: 4, solicitud_id: 40, tipo: "cotizacion", storage_path: "compras/40/otra.pdf", proveedor: "OTRO TALLER INVENTADO" };
  const deOtraOrden = { id: 5, solicitud_id: 41, tipo: "cotizacion", storage_path: "compras/41/proforma.pdf" };
  const pago = { id: 6, solicitud_id: 40, tipo: "pago", storage_path: "compras/40/pago.jpg" };
  // Una sola: esa. La factura, la nota de venta, el comprobante y lo de otra orden no cuentan.
  assert.deepEqual(cotizacionDeLaOrden(orden, [factura, nota, una, deOtraOrden, pago]), { papel: una });
  // Solo la factura: no hay cotización que traer.
  assert.deepEqual(cotizacionDeLaOrden(orden, [factura, pago]), {});
  // Varias y ninguna elegida: ninguna, y se dice cuántas hay.
  assert.deepEqual(cotizacionDeLaOrden(orden, [una, otra]), { varias: 2 });
  // Varias y una elegida: la elegida, aunque diga otro nombre (la eligió el equipo).
  assert.deepEqual(cotizacionDeLaOrden({ ...orden, proforma_id: 4 }, [una, otra]), { papel: otra });
  // La elegida es la factura que reemplazó a la proforma: queda la cotización original.
  assert.deepEqual(cotizacionDeLaOrden({ ...orden, proforma_id: 2 }, [factura, una]), { papel: una });
  // La única dice otro nombre: se trae y se avisa.
  assert.deepEqual(cotizacionDeLaOrden(orden, [otra]), { papel: otra, otroNombre: "OTRO TALLER INVENTADO" });
  // Sin archivo no hay nada que abrir; una orden anulada no trae nada.
  assert.deepEqual(cotizacionDeLaOrden(orden, [{ ...una, storage_path: " " }]), {});
  assert.deepEqual(cotizacionDeLaOrden({ ...orden, estado: "anulada" }, [una]), {});
  assert.deepEqual(cotizacionDeLaOrden(null, [una]), {});
});

test("los papeles de un anticipo: su comprobante y, detrás, la cotización de su orden de compra", () => {
  const f = fuentes();
  f.ordenes.push({ id: 30, factura_id: null, proveedor: "PINTURAS INVENTADAS", proforma_id: null, estado: "comprada" },
    { id: 31, factura_id: 102, proveedor: "PINTURAS INVENTADAS", proforma_id: null, estado: "comprada" },
    { id: 32, factura_id: 104, proveedor: "PINTURAS INVENTADAS", proforma_id: null, estado: "comprada" });
  f.adjuntos.push(
    { id: 20, solicitud_id: 30, tipo: "cotizacion", storage_path: "compras/30/proforma.pdf" },
    { id: 21, solicitud_id: 31, tipo: "cotizacion", storage_path: "compras/31/a.pdf", proveedor: "PINTURAS INVENTADAS" },
    { id: 22, solicitud_id: 31, tipo: "cotizacion", storage_path: "compras/31/b.pdf", proveedor: "OTRA PINTURERÍA INVENTADA" },
    { id: 23, solicitud_id: 32, tipo: "cotizacion", storage_path: "compras/32/proforma.pdf", proveedor: "TALLER DE OTRO NOMBRE" });
  // Una orden pagada sin papel en el control: su comprobante y su cotización.
  assert.deepEqual(comprobantesDelAnticipo({ id: 8, origen: "orden", solicitud_id: 30, monto: 500 }, f), [
    { nombre: "Comprobante de pago · ODC30", ruta: "compras/30/pago.pdf", que: "pago" },
    { nombre: "Cotización · ODC30", ruta: "compras/30/proforma.pdf", que: "cotizacion" },
  ]);
  assert.equal(sobreLaCotizacion({ id: 8, origen: "orden", solicitud_id: 30, monto: 500 }, f), "");
  // La orden tiene dos cotizaciones y no dice con cuál se compró: va solo el papel de la TR, y se dice por qué.
  const sinElegir = { id: 4, origen: "control", pago_id: 12, monto: 60 };
  assert.deepEqual(rutas(comprobantesDelAnticipo(sinElegir, f)), ["control/tr47.jpg"]);
  assert.equal(sobreLaCotizacion(sinElegir, f), "La orden de compra 31 tiene 2 cotizaciones y no dice con cuál se compró: no se trae ninguna. Se elige en la orden.");
  // Sin comprobante pero con cotización: la cotización va igual, y sigue faltando el comprobante.
  const soloCotizacion = comprobantesDelAnticipo({ id: 6, origen: "control", pago_id: 14, monto: 25 }, f);
  assert.deepEqual(soloCotizacion, [{ nombre: "Cotización · ODC32", ruta: "compras/32/proforma.pdf", que: "cotizacion" }]);
  assert.equal(soloCotizacion.some(esComprobante), false);
  assert.equal(sobreLaCotizacion({ id: 6, origen: "control", pago_id: 14, monto: 25 }, f), "La cotización de la orden de compra 32 dice otro nombre: «TALLER DE OTRO NOMBRE».");
  // La comparación de nombres es la que se le pasa: con una que los da por iguales, no avisa.
  assert.equal(sobreLaCotizacion({ id: 6, origen: "control", pago_id: 14, monto: 25 }, { ...f, nucleo: () => "igual" }), "");
  // Uno de caja chica o uno a mano no tienen orden de compra: no hay cotización ni nada que decir.
  assert.equal(sobreLaCotizacion({ id: 7, origen: "caja", caja_gasto_id: 8, monto: 40 }, f), "");
  assert.equal(sobreLaCotizacion({ id: 9, origen: "manual" }, f), "");
  assert.equal(sobreLaCotizacion(undefined, f), "");
  assert.equal(rotuloDelPapel({ que: "pago" }), "Comprobante de pago");
  assert.equal(rotuloDelPapel({ que: "cotizacion" }), "Cotización");
  assert.equal(rotuloDelPapel({ que: "papel" }), "Su papel");
});

test("la cotización va entre los anexos una sola vez, aunque la orden tenga dos anticipos nuevos", () => {
  const dos = [
    { id: 1, de_donde: "ODC12", tr: 45, fecha: "2026-11-03", monto: 800, nuevo: true, planilla: null },
    { id: 2, de_donde: "ODC12", tr: 45, fecha: "2026-12-04", monto: 1200, nuevo: true, planilla: null },
  ];
  const f = fuentes();
  const susPapeles = { 1: comprobantesDelAnticipo({ id: 1, origen: "control", pago_id: 10, monto: 800 }, f), 2: comprobantesDelAnticipo({ id: 2, origen: "control", pago_id: 15, monto: 1200 }, f) };
  const a = anexosDeLosAnticipos(dos, susPapeles);
  assert.deepEqual(a.map(x => [x.nombre, x.que]), [
    ["Comprobante de pago · ODC12 · TR45", "pago"], ["Cotización · ODC12", "cotizacion"], ["Comprobante de pago · ODC12 · TR45", "pago"],
  ]);
  assert.equal(a[1].para, "Anticipo: ODC12 · TR45 · 03/11/2026 · $800,00");
  // Cada anticipo de la planilla lleva lo que hay que saber de su cotización.
  const d = conComprobantes({ anticipos: dos, archivos: [] }, susPapeles, { 2: "La orden de compra 12 tiene 2 cotizaciones." });
  assert.equal(d.anticipos[0].sobre_la_cotizacion, "");
  assert.equal(d.anticipos[1].sobre_la_cotizacion, "La orden de compra 12 tiene 2 cotizaciones.");
  assert.equal(d.archivos.length, 3);
});

test("el comprobante que se subió con el pago en el control va primero", () => {
  const r = comprobantesDelAnticipo({ id: 3, origen: "control", pago_id: 11, monto: 300 }, fuentes());
  assert.deepEqual(r, [{ nombre: "Comprobante de pago · TR46", ruta: "control/pagos/transferencia.pdf", que: "pago" }]);
});

test("sin comprobante de pago, va el papel de su TR; y si la TR no tiene, el de su gasto de caja chica", () => {
  assert.deepEqual(comprobantesDelAnticipo({ id: 4, origen: "control", pago_id: 12, monto: 60 }, fuentes()),
    [{ nombre: "TR47 · Recibo R-9 · PINTURAS INVENTADAS", ruta: "control/tr47.jpg", que: "papel" }]);
  assert.deepEqual(comprobantesDelAnticipo({ id: 5, origen: "control", pago_id: 13, monto: 25 }, fuentes()),
    [{ nombre: "Papel de la caja chica · TR48", ruta: "caja/gasto7.jpg", que: "papel" }]);
  // El que no tiene ningún papel en ningún lado queda sin comprobante: la pantalla lo dice.
  assert.deepEqual(comprobantesDelAnticipo({ id: 6, origen: "control", pago_id: 14, monto: 25 }, fuentes()), []);
});

test("un gasto de caja chica que todavía no entró al control, una orden pagada sin papel allá, y uno escrito a mano", () => {
  assert.deepEqual(comprobantesDelAnticipo({ id: 7, origen: "caja", caja_gasto_id: 8, monto: 40 }, fuentes()),
    [{ nombre: "Papel de la caja chica", ruta: "caja/gasto8.jpg", que: "papel" }]);
  // La orden 30 tiene un comprobante sin valor y otro sin archivo: va el que tiene archivo.
  assert.deepEqual(comprobantesDelAnticipo({ id: 8, origen: "orden", solicitud_id: 30, monto: 500 }, fuentes()),
    [{ nombre: "Comprobante de pago · ODC30", ruta: "compras/30/pago.pdf", que: "pago" }]);
  assert.deepEqual(comprobantesDelAnticipo({ id: 9, origen: "manual", archivo_path: "liquidaciones/1/recibo.jpg", archivo_nombre: "recibo.jpg" }, fuentes()),
    [{ nombre: "recibo.jpg", ruta: "liquidaciones/1/recibo.jpg", que: "papel" }]);
  assert.deepEqual(comprobantesDelAnticipo({ id: 9, origen: "manual", archivo_path: null }, fuentes()), []);
  // Un anticipo que ya no está, o sin nada leído: nada, sin romperse.
  assert.deepEqual(comprobantesDelAnticipo(undefined, fuentes()), []);
  assert.deepEqual(comprobantesDelAnticipo({ id: 1, origen: "control", pago_id: 10, monto: 800 }), []);
});

test("el nombre de un papel del control: su TR, qué es y de quién", () => {
  assert.equal(nombreDelPapel({ tr: 52, clase: "factura", numero_factura: " 001-001-000123 ", razon_social: "FERRETERÍA INVENTADA" }), "TR52 · Factura 001-001-000123 · FERRETERÍA INVENTADA");
  assert.equal(nombreDelPapel({ clase: "otra" }), "Papel");
});

// Los anticipos de una planilla N° 2, como los devuelve liq_planilla.
const anticipos = () => [
  { id: 1, de_donde: "ODC12", tr: 45, fecha: "2026-11-03", monto: 800, nuevo: false, planilla: 1 },
  { id: 2, de_donde: "ODC12", tr: 45, fecha: "2026-12-04", monto: 1200, nuevo: true, planilla: null },
  { id: 3, de_donde: "Control", tr: 47, fecha: "2026-12-06", monto: 60, nuevo: true, planilla: null },
  { id: 4, de_donde: null, tr: null, fecha: null, monto: 25, nuevo: true, planilla: null },
];
const papeles = () => ({
  1: [{ nombre: "Comprobante de pago · ODC12 · TR45", ruta: "compras/12/anticipo.jpg", que: "pago" }],
  2: [{ nombre: "Comprobante de pago · ODC12 · TR45", ruta: "compras/12/saldo.jpg", que: "pago" }],
  3: [{ nombre: "TR47 · Recibo R-9 · PINTURAS INVENTADAS", ruta: "control/tr47.jpg", que: "papel" }],
  4: [],
});

test("la planilla anexa sola el comprobante de cada anticipo que ve por primera vez", () => {
  const a = anexosDeLosAnticipos(anticipos(), papeles());
  // El anticipo 1 ya fue en la planilla 1: no se repite. El 4 no tiene comprobante.
  assert.deepEqual(a.map(x => x.storage_path), ["compras/12/saldo.jpg", "control/tr47.jpg"]);
  assert.equal(a[0].de_anticipo, true);
  assert.equal(a[0].para, "Anticipo: ODC12 · TR45 · 04/12/2026 · $1.200,00");
  assert.equal(paraQueEs(a[1]), "Anticipo: Control · TR47 · 06/12/2026 · $60,00");
  assert.equal(cualAnticipo(anticipos()[3]), "A mano · $25,00");
  // Si ese papel ya está anexado a mano en la planilla, no va dos veces.
  assert.deepEqual(anexosDeLosAnticipos(anticipos(), papeles(), ["control/tr47.jpg"]).map(x => x.storage_path), ["compras/12/saldo.jpg"]);
  // Dos anticipos con el mismo comprobante: una sola vez.
  const p = papeles(); p[3] = p[2];
  assert.equal(anexosDeLosAnticipos(anticipos(), p).length, 1);
  assert.deepEqual(anexosDeLosAnticipos([], papeles()), []);
});

const planilla = () => ({
  planilla: { id: 32, numero: 2, es_final: false, estado: "borrador", desde: "2026-12-01", hasta: "2026-12-15", actividades: "", observaciones: "" },
  contrato: { codigo: "CT-07", objeto: "Pintura de prueba", fecha: "2026-11-01", proveedor_nombre: "PINTURAS INVENTADAS", proveedor_ruc: "1791234560001",
    iva_pct: 15, garantia_pct: null, anticipo_pct: null },
  anticipo_total: 2085, anticipos_antes: 800, anticipos: anticipos(),
  cuentas: [
    { planilla_id: 31, numero: 1, estado: "pagada", base: 900, iva: 135, valor: 1035, garantia: 0, anticipo: 800, total: 235, total_a_pagar: 235, pagado: 235 },
    { planilla_id: 32, numero: 2, estado: "borrador", base: 2000, iva: 300, valor: 2300, garantia: 0, anticipo: 1285, total: 1015,
      adicionales: 0, adicionales_iva: 0, descuentos: 0, devolucion: 0, saldo_anterior: 0, total_a_pagar: 1015 },
  ],
  rubros: [{ descripcion: "Pintura inventada", unidad: "m2", contratado: 100, precio_unitario: 29, esta: 68.97, acumulado: 100, saldo: 0,
    valor_esta: 2000, valor_acumulado: 2900, por_planilla: [{ numero: 1, cantidad: 31.03, valor: 900 }] }],
  otras: [],
  archivos: [{ id: 1, nombre: "medicion.pdf", nota: "Medición firmada", factura_id: null, tr: null, storage_path: "liquidaciones/x/medicion.pdf", linea_id: null }],
});

test("la planilla con sus comprobantes: cada anticipo con los suyos y los nuevos al final de los anexos", () => {
  const d = planilla();
  // Mientras se buscan (o si no se pudieron leer), la planilla queda como estaba.
  assert.equal(conComprobantes(d, null), d);
  const c = conComprobantes(d, papeles());
  assert.deepEqual(c.archivos.map(a => a.nombre), ["medicion.pdf", "Comprobante de pago · ODC12 · TR45", "TR47 · Recibo R-9 · PINTURAS INVENTADAS"]);
  assert.deepEqual(c.anticipos.map(a => a.papeles.length), [1, 1, 1, 0]);
  // No cambia la planilla que recibió, y pasarla dos veces no repite nada.
  assert.equal(d.archivos.length, 1);
  assert.equal(conComprobantes(c, papeles()).archivos.length, 3);
});

test("la hoja impresa y el Excel listan esos comprobantes entre los anexos, con el anticipo al que respaldan", () => {
  const h = hojaDeLiquidacion(conComprobantes(planilla(), papeles()), { proyecto: "Proyecto inventado" });
  assert.deepEqual(h.anexos.map(a => [a.numero, a.nombre, a.para, a.ruta]), [
    [1, "medicion.pdf", "Toda la planilla", "liquidaciones/x/medicion.pdf"],
    [2, "Comprobante de pago · ODC12 · TR45", "Anticipo: ODC12 · TR45 · 04/12/2026 · $1.200,00", "compras/12/saldo.jpg"],
    [3, "TR47 · Recibo R-9 · PINTURAS INVENTADAS", "Anticipo: Control · TR47 · 06/12/2026 · $60,00", "control/tr47.jpg"],
  ]);
  const filas = filasDeExcel(conComprobantes(planilla(), papeles())).filas.map(f => f.join(" | "));
  assert.ok(filas.some(f => f.includes("Comprobante de pago · ODC12 · TR45") && f.includes("Anticipo: ODC12 · TR45")));
  // Sin los comprobantes, la hoja queda como antes.
  assert.equal(hojaDeLiquidacion(planilla()).anexos.length, 1);
});

test("las pantallas: el comprobante se abre desde su anticipo, va solo entre los anexos y no se quita desde ahí", () => {
  const planillaJsx = codigoDe("../src/modules/liquidaciones/FichaPlanilla.jsx");
  // El PDF, el PDF con anexos y el Excel llevan la planilla con sus comprobantes, aunque todavía se estén buscando.
  assert.equal((planillaJsx.match(/await completa\(\)/g) || []).length, 3);
  assert.doesNotMatch(planillaJsx, /bajar(Pdf|Excel)DeLiquidacion\(d,/);
  assert.match(planillaJsx, /<th style=\{th\}>QUÉ ES · COMPROBANTE<\/th>/);
  assert.match(planillaJsx, /sin comprobante/);
  // Sigue ahí el botón del enlace del Externo, que es del CDE.
  assert.match(planillaJsx, /EnlaceDelExterno/);
  const anexos = codigoDe("../src/modules/liquidaciones/AnexosDeLaPlanilla.jsx");
  assert.match(anexos, /editar && !a\.de_anticipo && \(/);
  assert.match(anexos, /se anexa solo/);
  assert.match(anexos, /Se sube en su orden de compra, en la caja chica o en el control, y acá aparece solo\./);
  const contrato = codigoDe("../src/modules/liquidaciones/AnticiposEntregados.jsx");
  assert.match(contrato, /papelesDeLosAnticipos/);
  assert.match(contrato, /sin comprobante/);
  // Los comprobantes se leen de donde están: no se copian ni se escribe nada.
  const datos = codigoDe("../src/modules/liquidaciones/datos.js");
  const lectura = datos.slice(datos.indexOf("export async function papelesDeLosAnticipos"), datos.indexOf("// ── Los anticipos entregados ──"));
  assert.doesNotMatch(lectura, /\.(insert|update|delete|upsert|rpc)\(/);
  // De cada orden se leen solo sus comprobantes de pago y sus cotizaciones.
  assert.match(lectura, /\.in\("tipo", \["pago", "cotizacion"\]\)/);
  // La pantalla dice cuál es cada papel y avisa lo que hay que saber de la cotización.
  assert.match(planillaJsx, /rotuloDelPapel\(x\)/);
  assert.match(planillaJsx, /a\.sobre_la_cotizacion/);
  assert.match(contrato, /rotuloDelPapel\(x\)/);
  assert.match(contrato, /notas\[a\.id\]/);
  assert.match(anexos, /Es la cotización de la orden de compra de ese anticipo/);
});

test("el contrato dice qué falta para abrir la primera planilla, sin tener que tocar el botón apagado", () => {
  const contrato = codigoDe("../src/modules/liquidaciones/FichaContrato.jsx");
  assert.match(contrato, /Para abrir la primera faltan los renglones del contrato/);
  assert.match(contrato, /La primera se abre con «\+ Nueva planilla de liquidación»/);
});
