// El presupuesto con órdenes, claro (Hernán, 8/12/2026): «no está claro cuál
// es la liquidación total», «al hacer el PDF no sale la info completa» y «el
// formato es confuso». La pantalla y el papel muestran solo los grupos de
// mismos grupos de columnas, siempre, y el papel lleva lo que se liquida.
// Nombres y montos inventados.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { presupuestoActualizado, renglonesDeLaMatriz, columnasQueSeVen } from "../src/modules/controlObra/presupuestoActualizado.js";
import { liquidacion, proyectadoReal, subtotalesDeLiquidacion, costosDe } from "../src/modules/controlObra/liquidacion.js";
import { rubrosDeLasLiquidaciones, rubrosCambiados } from "../src/modules/controlObra/liquidacionDeProveedor.js";
import {
  hayLiquidacion, gruposDelPapel, renglonesDelPapel, totalesDelPapel, notasDelPapel, nuevosQueSeCobran, BLOQUE_DE_NUEVOS,
} from "../src/modules/controlObra/papelDelPresupuesto.js";

const c2 = v => Math.round(v * 100) / 100;
// El total de la base se guarda con IVA y redondeado, como en el control: por
// eso cantidad por precio no siempre da el total del renglón al centavo.
const rubro = (id, capitulo, orden, descripcion, unidad, cantidad, precio, extra = {}) => ({
  id, numero: id, descripcion, unidad, cantidad, precio_unitario: precio,
  total_base: c2(cantidad * precio * 1.15), iva_pct: 15, capitulo, capitulo_orden: orden, orden: id, origen: "base", ...extra,
});
const RUBROS = [
  rubro(1, "PRELIMINARES", 1, "Derrocamiento de paredes", "m2", 9.5, 11.22),
  rubro(2, "PRELIMINARES", 1, "Desmontaje de mamparas", "m2", 20.88, 5.04),
  rubro(3, "OBRA CIVIL", 2, "Pintura de paredes", "m2", 47.7, 3.84),
  rubro(4, "CABLEADO", 3, "Punto de iluminación", "u", 30, 3.43),
  rubro(5, "CABLEADO", 3, "Punto de video", "u", 4, 120),
];
const OBRA = { id: 77, honorarios_pct: null, modalidad: "rubros" };
const APROBADA = { id: 1, numero: 1, codigo: "OC-01", titulo: "Cielo raso", estado: "aprobada" };
const ENVIADA = { id: 2, numero: 2, codigo: "OC-02", titulo: "Luminarias", estado: "enviada" };
const LINEAS = {
  1: [{ id: 11, tipo: "aumenta", clase: "nuevo", item: "ADIC-01", descripcion: "Cielo raso de gypsum", unidad: "m2", cantidad: 30, precio_unitario: 24 }],
  2: [{ id: 21, tipo: "aumenta", clase: "nuevo", item: "ADIC-02", descripcion: "Luminaria empotrable", unidad: "u", cantidad: 12, precio_unitario: 45 }],
};
// La liquidación de un proveedor: actualiza una cantidad, trae un rubro que
// ya se cobra y otro que espera una decisión.
const DEL_PROVEEDOR = [{ id: 1, proveedor: "ELECTRICISTA INVENTADO", pct: 20, anulada: false, lineas: [
  { id: 1, clase: "igual", estado: "aplicada", cantidad: 28, costo_unitario: 2.86, clave: "4", descripcion: "Punto de iluminación", unidad: "u" },
  { id: 2, clase: "nuevo", estado: "se_cobra", cantidad: 9, costo_unitario: 100, clave: null, descripcion: "Punto de datos", unidad: "u" },
  { id: 3, clase: "nuevo", estado: "por_decidir", cantidad: 36, costo_unitario: 45, clave: null, descripcion: "Desmontaje de puntos viejos", unidad: "u" },
] }];

const armar = ({ ordenes = [], ajustes = {}, nuevos = [], ejecutado = {}, liquidaciones = [] } = {}) => {
  const matriz = presupuestoActualizado({ rubros: RUBROS, ordenes, lineasDeOrdenes: LINEAS, obra: OBRA, ajustes, nuevos });
  const deProveedor = rubrosDeLasLiquidaciones(liquidaciones);
  const liq = liquidacion({ matriz, ejecutado, modalidad: "rubros", costos: costosDe(RUBROS), deProveedor, cambiados: rubrosCambiados(liquidaciones) });
  return { matriz, liq, deProveedor };
};
const titulos = (matriz, conLiquidacion) => gruposDelPapel(matriz, { conLiquidacion }).map(g => g.titulo).filter(Boolean);

// ── EL FORMATO ES SIEMPRE EL MISMO ───────────────────────────────────────
// Hernán, 9/12/2026: «que se vea la columna de ODC… ese formato se usaría siempre».

const FIJO = ["PRESUPUESTO BASE", "ÓRDENES APROBADAS", "CONTRATO VIGENTE", "ÓRDENES POR APROBAR", "PROYECTADO"];
const CON_LIQUIDACION = ["PRESUPUESTO BASE", "ÓRDENES APROBADAS", "CONTRATO VIGENTE", "LIQUIDACIÓN", "ÓRDENES POR APROBAR", "PROYECTADO"];

test("una obra sin órdenes de cambio muestra igual las columnas de las órdenes", () => {
  const { matriz } = armar();
  assert.deepEqual(columnasQueSeVen(matriz), { aprobadas: true, vigente: true, porAprobar: true, ajuste: false, proyectado: true });
  assert.deepEqual(titulos(matriz, false), FIJO);
  assert.deepEqual(titulos(matriz, true), CON_LIQUIDACION);
});

test("con órdenes aprobadas o por aprobar el formato no cambia", () => {
  assert.deepEqual(titulos(armar({ ordenes: [APROBADA] }).matriz, true), CON_LIQUIDACION);
  assert.deepEqual(titulos(armar({ ordenes: [ENVIADA] }).matriz, true), CON_LIQUIDACION);
  assert.deepEqual(titulos(armar({ ordenes: [APROBADA, ENVIADA] }).matriz, false), FIJO);
});

test("lo único que aparece y desaparece es el ajuste a mano", () => {
  const limpio = armar().matriz;
  assert.equal(columnasQueSeVen(limpio).ajuste, false);
  assert.equal(columnasQueSeVen(limpio, { proyectando: true }).ajuste, true);
  assert.equal(columnasQueSeVen(armar({ ajustes: { 3: 10 } }).matriz).ajuste, true);
  assert.equal(columnasQueSeVen(armar({ nuevos: [{ id: "n1", descripcion: "Letrero", unidad: "u", cantidad: 1, precio: 850 }] }).matriz).ajuste, true);
  const { matriz } = armar({ ordenes: [APROBADA, ENVIADA], ajustes: { 3: 10 } });
  assert.deepEqual(titulos(matriz, true),
    ["PRESUPUESTO BASE", "ÓRDENES APROBADAS", "CONTRATO VIGENTE", "LIQUIDACIÓN", "ÓRDENES POR APROBAR", "AJUSTE A MANO", "PROYECTADO"]);
});

test("primero unidad, cantidad, precio unitario y precio total", () => {
  // Hernán, 9/12/2026: «debe ir primero unidad, cantidad, precio unitario y precio total».
  const g = gruposDelPapel(armar().matriz, { conLiquidacion: true });
  assert.deepEqual(g[0].columnas, ["N°", "DESCRIPCIÓN", "UND"]);
  assert.deepEqual(g[1].columnas, ["CANT", "P. UNIT", "TOTAL"]);
  // 3 + 3 + 3 + 2 + 2 + 3 + 2 = 18; con el ajuste a mano, 20.
  assert.equal(g.reduce((t, x) => t + x.columnas.length, 0), 18);
  const conAjuste = gruposDelPapel(armar({ ajustes: { 3: 10 } }).matriz, { conLiquidacion: true });
  assert.equal(conAjuste.reduce((t, x) => t + x.columnas.length, 0), 20);
});

// ── LA LIQUIDACIÓN EN EL PAPEL ───────────────────────────────────────────

test("sin nada medido ni rubros nuevos que se cobren, el papel no lleva liquidación", () => {
  const { liq, deProveedor } = armar();
  assert.equal(hayLiquidacion(liq, deProveedor), false);
  assert.equal(hayLiquidacion(null, []), false);
  // Un rubro nuevo que espera una decisión tampoco alcanza: todavía no se cobra.
  const soloPorDecidir = [{ ...DEL_PROVEEDOR[0], lineas: [DEL_PROVEEDOR[0].lineas[2]] }];
  const d = armar({ liquidaciones: soloPorDecidir });
  assert.equal(hayLiquidacion(d.liq, d.deProveedor), false);
});

test("con algo medido, el papel lleva lo ejecutado, lo que se liquida y el total", () => {
  const d = armar({ ejecutado: { 4: 28, 5: 0 }, liquidaciones: DEL_PROVEEDOR });
  assert.equal(hayLiquidacion(d.liq, d.deProveedor), true);
  const papel = renglonesDelPapel({ matriz: d.matriz, liq: d.liq, deProveedor: d.deProveedor });
  const fila = numero => papel.find(r => r.tipo === "fila" && String(r.numero) === String(numero));
  // El medido lleva su cantidad; el que no, solo lo que se liquida, que es lo contratado.
  assert.deepEqual(fila(4).liquidacion, { cantidad: 28, total: c2(d.liq.porFila["4"].cobra), delta: c2(-2 * 3.43) });
  assert.equal(fila(1).liquidacion.cantidad, null);
  assert.equal(fila(1).liquidacion.total, d.liq.porFila["1"].cobra);
  assert.equal(fila(1).liquidacion.delta, 0);
  // El que quedó en cero se escribe: un cero es un dato, no un blanco.
  assert.deepEqual(fila(5).liquidacion, { cantidad: 0, total: 0, delta: -480 });
  // El pie: sin IVA, el IVA y el total de la liquidación.
  const pies = papel.filter(r => r.tipo === "pie");
  assert.deepEqual(pies.map(p => p.liquidacion), [d.liq.totales.liquidacion, d.liq.totales.iva, d.liq.totales.conIva]);
});

test("los rubros nuevos que ya se cobran van en su bloque, al precio del cliente y sin el proveedor", () => {
  const d = armar({ ejecutado: { 4: 28 }, liquidaciones: DEL_PROVEEDOR });
  const papel = renglonesDelPapel({ matriz: d.matriz, liq: d.liq, deProveedor: d.deProveedor });
  const i = papel.findIndex(r => r.deNuevos && r.tipo === "bloque");
  assert.ok(i > 0);
  assert.equal(papel[i].nombre, BLOQUE_DE_NUEVOS);
  assert.equal(papel[i].liquidacion, 1080);            // 9 × (100 + 20 %)
  const nuevos = papel.filter(r => r.deNuevos && r.tipo === "fila");
  // Hernán, 9/12/2026: los adicionales no se numeran L-01: van como ADC.01.
  assert.deepEqual(nuevos.map(r => [r.numero, r.descripcion, r.precio, r.liquidacion]),
    [["ADC.01", "Punto de datos", 120, { cantidad: 9, total: 1080, delta: 1080 }]]);
  // Lo que ya se cobra está también en el proyectado.
  assert.deepEqual(nuevos[0].proyectado, { cantidad: 9, total: 1080 });
  assert.equal(papel[i].sub.proyectado, 1080);
  // Van antes del pie.
  assert.ok(i < papel.findIndex(r => r.tipo === "pie"));
  // Nada del proveedor, ni su costo, ni el que espera una decisión.
  const todo = JSON.stringify(papel) + notasDelPapel({ matriz: d.matriz, liq: d.liq, conLiquidacion: true, hayNuevos: true }).join(" ");
  assert.doesNotMatch(todo, /ELECTRICISTA INVENTADO/);
  assert.doesNotMatch(todo, /Desmontaje de puntos viejos/);
  assert.doesNotMatch(todo, /"costo"/);
  assert.equal(nuevosQueSeCobran(d.deProveedor).length, 1);
});

test("los subtotales de la liquidación más los rubros nuevos dan el total que se cobra", () => {
  const d = armar({ ordenes: [APROBADA, ENVIADA], ejecutado: { 4: 28, 5: 0, 3: 52 }, liquidaciones: DEL_PROVEEDOR });
  const papel = renglonesDelPapel({ matriz: d.matriz, liq: d.liq, deProveedor: d.deProveedor });
  const suma = c2(papel.filter(r => r.tipo === "capitulo" || r.tipo === "bloque").reduce((t, r) => t + r.liquidacion, 0));
  assert.ok(Math.abs(suma - d.liq.totales.liquidacion) <= 0.01, `${suma} contra ${d.liq.totales.liquidacion}`);
  // La orden por aprobar no se liquida: todavía no es contrato.
  const porAprobar = papel.find(r => r.tipo === "bloque" && /OC-02/.test(r.nombre));
  assert.equal(porAprobar.liquidacion, 0);
});

test("el capítulo en el que no se midió nada se liquida en el mismo centavo que el contrato", () => {
  // PRELIMINARES: 106,59 + 105,23 redondeados suman 211,82, y el contrato dice 211,83.
  const d = armar({ ejecutado: { 4: 28 } });
  const de = renglonesDeLaMatriz(d.matriz);
  const subs = subtotalesDeLiquidacion(de, d.liq);
  const i = de.findIndex(r => r.tipo === "capitulo" && r.nombre === "PRELIMINARES");
  assert.equal(subs[i], c2(de[i].sub.vigente));
  assert.equal(subs[i], 211.83);
  // Y el que sí se midió se mueve solo por la diferencia.
  const j = de.findIndex(r => r.tipo === "capitulo" && r.nombre === "CABLEADO");
  assert.equal(subs[j], c2(de[j].sub.vigente - 2 * 3.43));
});

// ── LOS TOTALES DE ARRIBA ────────────────────────────────────────────────

test("los totales de arriba: solo los que dicen algo, y la liquidación resaltada", () => {
  const simple = armar({ ejecutado: { 4: 28 }, liquidaciones: DEL_PROVEEDOR });
  const t = totalesDelPapel({ matriz: simple.matriz, liq: simple.liq, conLiquidacion: true });
  assert.deepEqual(t.map(x => x.k), ["base", "aprobado", "vigente", "liquidacion", "porAprobar", "proyectado"]);
  const deLiquidar = t.find(x => x.k === "liquidacion");
  assert.equal(deLiquidar.etiqueta, "A LIQUIDAR HOY");
  assert.equal(deLiquidar.fuerte, true);
  assert.equal(deLiquidar.sinIva, simple.liq.totales.liquidacion);
  assert.equal(deLiquidar.conIva, simple.liq.totales.conIva);

  const todo = armar({ ordenes: [APROBADA, ENVIADA], ajustes: { 3: 10 }, ejecutado: { 4: 28 } });
  const u = totalesDelPapel({ matriz: todo.matriz, liq: todo.liq, conLiquidacion: true });
  assert.deepEqual(u.map(x => x.k), ["base", "aprobado", "vigente", "liquidacion", "porAprobar", "manual", "proyectado"]);
  assert.equal(u.find(x => x.k === "vigente").sinIva, todo.matriz.totales.vigente);
  assert.equal(u.find(x => x.k === "proyectado").nota, "lo que se liquida + por aprobar + ajuste a mano");

  const sinMedir = armar();
  const v = totalesDelPapel({ matriz: sinMedir.matriz, liq: sinMedir.liq, conLiquidacion: false });
  assert.deepEqual(v.map(x => x.k), ["base", "aprobado", "vigente", "porAprobar", "proyectado"]);
  assert.equal(v.find(x => x.k === "proyectado").nota, "contrato vigente + por aprobar");
});

test("las notas explican lo que el papel lleva", () => {
  const simple = armar({ ejecutado: { 4: 28 } });
  const n = notasDelPapel({ matriz: simple.matriz, liq: simple.liq, conLiquidacion: true }).join(" ");
  assert.match(n, /LIQUIDACIÓN es lo que se cobra con las cantidades ejecutadas/);
  assert.match(n, /CONTRATO VIGENTE es la base más las aprobadas/);
  assert.match(n, /PROYECTADO es en cuánto termina la obra si se aprueba lo que está por aprobar, con las cantidades ejecutadas/);
  assert.doesNotMatch(n, /AJUSTE A MANO|ADICIONALES/);
  const llave = notasDelPapel({ matriz: simple.matriz, liq: { ...simple.liq, modalidad: "llave_en_mano" }, conLiquidacion: true }).join(" ");
  assert.match(llave, /llave en mano/);
  const conNuevos = notasDelPapel({ matriz: simple.matriz, liq: simple.liq, conLiquidacion: true, hayNuevos: true }).join(" ");
  assert.match(conNuevos, /ADICIONALES \(ADC\) son trabajos que se hicieron y no estaban en el presupuesto/);
  const todo = armar({ ordenes: [APROBADA, ENVIADA], ajustes: { 3: 10 } });
  const m = notasDelPapel({ matriz: todo.matriz, liq: todo.liq, conLiquidacion: false }).join(" ");
  assert.match(m, /POR APROBAR/);
  assert.match(m, /AJUSTE A MANO es una proyección/);
  assert.match(m, /PROYECTADO es el contrato vigente más lo que está por aprobar y el ajuste a mano/);
  assert.doesNotMatch(m, /LIQUIDACIÓN es/);
});

test("el proyectado del papel es el de las cantidades reales", () => {
  // El punto de video (rubro 5) se midió en 0: antes el proyectado igual lo prometía entero.
  const d = armar({ ordenes: [ENVIADA], ejecutado: { 5: 0 } });
  const proyectado = proyectadoReal({ matriz: d.matriz, ejecutado: { 5: 0 }, modalidad: "rubros", costos: costosDe(RUBROS) });
  const papel = renglonesDelPapel({ matriz: d.matriz, liq: d.liq, deProveedor: [], proyectado });
  const fila = papel.find(r => r.tipo === "fila" && String(r.numero) === "5");
  assert.deepEqual(fila.proyectado, { cantidad: 0, total: 0 });
  const pies = papel.filter(r => r.tipo === "pie");
  assert.deepEqual(pies.map(x => x.valores.proyectado), [proyectado.totales.sinIva, proyectado.totales.iva, proyectado.totales.conIva]);
  assert.equal(proyectado.totales.sinIva, c2(d.liq.totales.liquidacion + d.matriz.totales.porAprobar));
  assert.equal(c2(d.matriz.totales.proyectado - proyectado.totales.sinIva), 480);
  // Los subtotales del proyectado suman su total.
  const suma = c2(papel.filter(r => r.tipo === "capitulo" || r.tipo === "bloque").reduce((t, r) => t + r.sub.proyectado, 0));
  assert.ok(Math.abs(suma - proyectado.totales.sinIva) <= 0.01, `${suma} contra ${proyectado.totales.sinIva}`);
  // Y arriba, lo mismo.
  const arriba = totalesDelPapel({ matriz: d.matriz, liq: d.liq, conLiquidacion: true, proyectado }).find(x => x.k === "proyectado");
  assert.equal(arriba.sinIva, proyectado.totales.sinIva);
  assert.equal(arriba.conIva, proyectado.totales.conIva);
  // Sin pasarlo, vale el de la matriz.
  const sin = renglonesDelPapel({ matriz: d.matriz, liq: d.liq, deProveedor: [] });
  assert.equal(sin.filter(r => r.tipo === "pie")[0].valores.proyectado, d.matriz.totales.proyectado);
});

// ── LA PANTALLA Y EL PAPEL USAN LO MISMO ─────────────────────────────────

test("la pantalla muestra el total de la liquidación en su tarjeta y le pasa la liquidación al papel", () => {
  const panel = readFileSync(new URL("../src/modules/controlObra/PanelPresupuestoActualizado.jsx", import.meta.url), "utf8");
  assert.match(panel, /className="tarjeta-de-liquidacion"/);
  assert.match(panel, /A LIQUIDAR HOY · TOTAL DE LA LIQUIDACIÓN/);
  assert.match(panel, /columnasQueSeVen\(matriz, \{ proyectando: proyecta \}\)/);
  assert.match(panel, /liq: sinEjecutado \? null : liq, deProveedor: nuevosDeProveedor, proyectado: proy/);
  // El proyectado de la pantalla es el de las cantidades reales, no el de la matriz.
  assert.match(panel, /proyectadoReal\(\{ matriz, ejecutado, modalidad/);
  assert.doesNotMatch(panel, /r\.proyectado\.total|t\.proyectado/);
  const papel = readFileSync(new URL("../src/modules/controlObra/exportarPresupuestoActualizado.js", import.meta.url), "utf8");
  // El PDF y el Excel salen de los mismos renglones y de los mismos grupos.
  assert.equal((papel.match(/renglonesDelPapel\(/g) || []).length, 2);
  assert.equal((papel.match(/gruposDelPapel\(/g) || []).length, 2);
  assert.equal((papel.match(/totalesDelPapel\(/g) || []).length, 2);
});
