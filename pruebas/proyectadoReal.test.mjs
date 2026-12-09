// EL PROYECTADO, CON LAS CANTIDADES REALES (Hernán, 9/12/2026: «cantidades
// reales»). En cuánto termina la obra si se aprueba lo pendiente: es la
// liquidación que saldría con las órdenes por aprobar y el ajuste a mano ya
// dentro del contrato. Nombres y montos inventados.
import test from "node:test";
import assert from "node:assert/strict";
import { presupuestoActualizado, renglonesDeLaMatriz } from "../src/modules/controlObra/presupuestoActualizado.js";
import { liquidacion, proyectadoReal, comoSiSeAprobara, subtotalesDeLiquidacion, costosDe } from "../src/modules/controlObra/liquidacion.js";
import { rubrosDeLasLiquidaciones } from "../src/modules/controlObra/liquidacionDeProveedor.js";

const c2 = v => Math.round(v * 100) / 100;
const rubro = (id, numero, cantidad, precio, extra = {}) => ({
  id, numero, descripcion: `Rubro ${numero}`, unidad: "m2", cantidad, precio_unitario: precio,
  total_base: c2(cantidad * precio * 1.15), iva_pct: 15,
  capitulo: "ACABADOS", capitulo_orden: 1, orden: numero, origen: "base", ...extra,
});
// Un contrato chico: piso, pintura y su honorario del 10 %.
const rubros = [
  rubro(1, 1, 100, 50, { costo_unitario: 40 }),
  rubro(2, 2, 200, 8),
  rubro(9, 9, 1, 660, { descripcion: "Honorarios de administración 10 %", unidad: "glb", capitulo: "HONORARIOS", capitulo_orden: 9 }),
];
const obra = { id: 77, honorarios_pct: 10 };
const APROBADA = { id: 1, numero: 1, codigo: "OC-01", titulo: "Cielo raso", estado: "aprobada" };
const ENVIADA = { id: 2, numero: 2, codigo: "OC-02", titulo: "Luminarias y más piso", estado: "enviada" };
const lineasDeOrdenes = {
  1: [{ id: 11, tipo: "aumenta", clase: "nuevo", item: "ADIC-01", descripcion: "Cielo raso de gypsum", unidad: "m2", cantidad: 30, precio_unitario: 20 }],
  2: [
    { id: 21, tipo: "aumenta", clase: "nuevo", item: "ADIC-02", descripcion: "Luminaria empotrable", unidad: "u", cantidad: 12, precio_unitario: 45 },
    // La orden por aprobar le suma 10 m² al piso del contrato.
    { id: 22, tipo: "aumenta", clase: "mas", obra_rubro_id: 1, rubro_codigo: "1", cantidad: 10, precio_unitario: 50 },
  ],
};
const costos = costosDe(rubros);
const armar = ({ ordenes = [APROBADA, ENVIADA], ajustes = {}, nuevos = [] } = {}) =>
  presupuestoActualizado({ rubros, ordenes, lineasDeOrdenes, obra, ajustes, nuevos });
const filasDe = m => [...m.capitulos.flatMap(c => c.filas), ...m.bloques.flatMap(b => b.filas), ...(m.proyectados?.filas || [])];

test("sin nada medido, el proyectado es el de siempre, al centavo", () => {
  const matriz = armar({ ajustes: { 2: 25 }, nuevos: [{ id: "n1", descripcion: "Letrero", unidad: "u", cantidad: 1, precio: 850 }] });
  const p = proyectadoReal({ matriz, ejecutado: {}, modalidad: "rubros", costos });
  assert.equal(p.totales.sinIva, matriz.totales.proyectado);
  assert.equal(p.totales.iva, matriz.ivas.proyectado);
  assert.equal(p.totales.conIva, matriz.totalesConIva.proyectado);
  for (const f of filasDe(matriz)) {
    assert.equal(p.porFila[String(f.id)].total, f.proyectado.total, `rubro ${f.numero}`);
    assert.equal(p.porFila[String(f.id)].cantidad, f.proyectado.cantidad, `rubro ${f.numero}`);
    assert.equal(p.porFila[String(f.id)].mandaLoMedido, false);
  }
});

test("con rubros medidos, es lo que se liquida más lo que está por aprobar", () => {
  // La pintura se midió en menos: 180 de 250 (200 del contrato; nada pendiente la toca).
  const matriz = armar();
  const ejecutado = { 2: 180 };
  const l = liquidacion({ matriz, ejecutado, modalidad: "rubros", costos });
  const p = proyectadoReal({ matriz, ejecutado, modalidad: "rubros", costos });
  assert.equal(p.totales.sinIva, c2(l.totales.liquidacion + matriz.totales.porAprobar));
  assert.equal(p.totales.conIva, c2(l.totales.conIva + matriz.totalesConIva.porAprobar));
  // El de antes no miraba lo medido: prometía los 20 m² de pintura que no se hicieron, y su honorario.
  assert.equal(c2(matriz.totales.proyectado - p.totales.sinIva), c2(20 * 8 * 1.10));
  // Renglón por renglón: lo que se liquida más lo pendiente de ese renglón.
  for (const f of [...matriz.capitulos.flatMap(c => c.filas), ...matriz.bloques.flatMap(b => b.filas)]) {
    const cobra = l.porFila[String(f.id)]?.cobra ?? 0;
    assert.equal(p.porFila[String(f.id)].total, c2(cobra + f.porAprobar.total + f.manual.total), `rubro ${f.numero}`);
  }
  // La pintura queda en lo medido; el piso, sin medir, en lo contratado más lo por aprobar.
  assert.deepEqual(p.porFila["2"], { cantidad: 180, total: 1440, mandaLoMedido: false });
  assert.deepEqual(p.porFila["1"], { cantidad: 110, total: 5500, mandaLoMedido: false });
});

test("en el rubro ya medido manda lo medido: lo por aprobar no se cuenta dos veces", () => {
  // El piso se midió en 110: los 10 m² de la orden por aprobar ya están hechos y medidos.
  const matriz = armar();
  const ejecutado = { 1: 110 };
  const l = liquidacion({ matriz, ejecutado, modalidad: "rubros", costos });
  const p = proyectadoReal({ matriz, ejecutado, modalidad: "rubros", costos });
  assert.equal(l.porFila["1"].cobra, 5500);
  // Sumar la orden encima daría 6.000: los mismos 10 m² dos veces.
  assert.deepEqual(p.porFila["1"], { cantidad: 110, total: 5500, mandaLoMedido: true });
  // Al total le suma solo lo que la orden trae de nuevo —las luminarias, con su honorario—.
  assert.equal(p.totales.sinIva, c2(l.totales.liquidacion + 12 * 45 * 1.10));
  // Y es lo mismo que liquidar con la orden ya aprobada.
  const aprobada = presupuestoActualizado({ rubros, ordenes: [APROBADA, { ...ENVIADA, estado: "aprobada" }], lineasDeOrdenes, obra });
  const comoQuedaria = liquidacion({ matriz: aprobada, ejecutado, modalidad: "rubros", costos });
  assert.equal(p.totales.sinIva, comoQuedaria.totales.liquidacion);
});

test("el ajuste a mano entra; y lo que el ajuste saca entero queda en cero", () => {
  const sinAjuste = armar({ ordenes: [APROBADA] });
  const matriz = armar({ ordenes: [APROBADA], ajustes: { 2: -200 }, nuevos: [{ id: "n1", descripcion: "Letrero", unidad: "u", cantidad: 1, precio: 850 }] });
  const ejecutado = { 1: 90 };
  const l = liquidacion({ matriz: sinAjuste, ejecutado, modalidad: "rubros", costos });
  const p = proyectadoReal({ matriz, ejecutado, modalidad: "rubros", costos });
  assert.equal(p.porFila["2"].total, 0);
  assert.equal(p.porFila["2"].cantidad, 0);
  assert.equal(p.porFila["1"].total, 4500);
  assert.equal(p.porFila["nuevo-n1"].total, 850);
  assert.equal(p.totales.sinIva, c2(l.totales.liquidacion + matriz.totales.manual));
});

test("llave en mano: lo medido no cambia lo que se cobra, así que el proyectado es el del contrato", () => {
  const matriz = armar();
  const p = proyectadoReal({ matriz, ejecutado: { 1: 80, 2: 180 }, modalidad: "llave_en_mano", costos });
  assert.equal(p.totales.sinIva, matriz.totales.proyectado);
  assert.equal(p.porFila["1"].total, 5500);
  assert.equal(p.porFila["1"].cantidad, 110);
  assert.equal(p.porFila["1"].mandaLoMedido, false);
});

test("los adicionales de proveedores que ya se cobran entran al proyectado; los que esperan una decisión, no", () => {
  const matriz = armar();
  const deProveedor = rubrosDeLasLiquidaciones([{ id: 1, proveedor: "PROVEEDOR INVENTADO", pct: 20, anulada: false, lineas: [
    { id: 1, clase: "nuevo", estado: "se_cobra", cantidad: 5, costo_unitario: 100, clave: null, descripcion: "Punto de datos", unidad: "u" },
    { id: 2, clase: "nuevo", estado: "por_decidir", cantidad: 3, costo_unitario: 50, clave: null, descripcion: "Tapa ciega", unidad: "u" },
  ] }]);
  const sin = proyectadoReal({ matriz, ejecutado: {}, modalidad: "rubros", costos });
  const con = proyectadoReal({ matriz, ejecutado: {}, modalidad: "rubros", costos, deProveedor });
  // 5 × $120, más su 10 % de honorarios.
  assert.equal(c2(con.totales.sinIva - sin.totales.sinIva), c2(600 * 1.10));
});

test("los subtotales del proyectado suman su total", () => {
  const matriz = armar({ ajustes: { 2: 25 } });
  const ejecutado = { 1: 110, 2: 180 };
  const p = proyectadoReal({ matriz, ejecutado, modalidad: "rubros", costos });
  const de = renglonesDeLaMatriz(matriz);
  const subs = subtotalesDeLiquidacion(de, p.liq, "proyectado");
  const suma = c2(de.reduce((t, r, i) => t + (r.tipo === "capitulo" || r.tipo === "bloque" ? subs[i] : 0), 0));
  assert.ok(Math.abs(suma - p.totales.sinIva) <= 0.01, `${suma} contra ${p.totales.sinIva}`);
  // El capítulo en el que nada se midió queda como en la matriz.
  const sinMedir = proyectadoReal({ matriz, ejecutado: {}, modalidad: "rubros", costos });
  const s0 = subtotalesDeLiquidacion(de, sinMedir.liq, "proyectado");
  de.forEach((r, i) => { if (r.tipo === "capitulo" || r.tipo === "bloque") assert.equal(s0[i], c2(r.sub.proyectado), r.nombre); });
});

test("«como si se aprobara» no toca la matriz de verdad", () => {
  const matriz = armar();
  const antes = JSON.stringify(matriz);
  const como = comoSiSeAprobara(matriz);
  assert.equal(JSON.stringify(matriz), antes);
  assert.equal(como.totales.vigente, matriz.totales.proyectado);
  assert.equal(como.capitulos[0].filas[0].vigente.cantidad, 110);
  assert.equal(comoSiSeAprobara(null), null);
});
