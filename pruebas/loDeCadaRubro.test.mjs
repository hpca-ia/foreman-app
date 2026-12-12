// El presupuesto al costado del pedido de Compras: debajo de cada rubro, la
// plata que le queda, con IVA como el control, y cuánto le sacaría este pedido
// (Hernán, 12/12/2026: «hablemos en dinero»).
import { test } from "node:test";
import assert from "node:assert/strict";
import { loDeCadaRubro, loDeCadaAgrupacion, plata } from "../src/modules/compras/presupuestoDelDestino.js";

const rubros = [
  { id: 1, numero: 1, descripcion: "Hormigón", total_base: 1000, actividad_id: 10, capitulo: "OBRA CIVIL" },
  { id: 2, numero: 2, descripcion: "Gypsum", total_base: 2000, actividad_id: 10, capitulo: "ACABADOS" },
  { id: 3, numero: 3, descripcion: "Pintura", total_base: 500, actividad_id: 11, capitulo: "ACABADOS" },
  { id: 4, numero: 4, descripcion: "Sin plata", total_base: 0, actividad_id: 11, capitulo: "ACABADOS" },
];
const actividades = [{ id: 10, nombre: "Estructura" }, { id: 11, nombre: "Acabados" }];
const facturas = [{ id: 100, obra_id: 1, clase: "factura", total: 600, fecha: "2026-11-01", planilla_id: 5, _planillaNumero: 1 }, { id: 101, obra_id: 1, clase: "factura", total: 50, fecha: "2026-11-01", planilla_id: 5, _planillaNumero: 1 }];
const asignaciones = [{ factura_id: 100, obra_rubro_id: 1, monto: 600 }, { factura_id: 101, obra_rubro_id: 4, monto: 50 }];
const solicitudes = [
  { id: 7, estado: "aprobada", obra_rubro_id: 1, monto_estimado: 500, factura_id: null },
  { id: 8, estado: "aprobada", obra_rubro_id: 2, monto_estimado: 400, factura_id: null },
  { id: 9, estado: "pendiente_aprobacion", obra_rubro_id: 3, monto_estimado: 100, factura_id: null },
];
const todo = { rubros, actividades, facturas, asignaciones, pagos: [], solicitudes, adjuntos: [] };

test("en plata: lo que queda, lo gastado y lo de otras órdenes; el que se pasa se marca", () => {
  const r = loDeCadaRubro({ ...todo, solicitud: { id: 99 } });
  assert.deepEqual(r[1], { texto: `Con IVA: quedan ${plata(-100)} · gastado ${plata(600)} · en otras órdenes ${plata(500)}`, alerta: true });
  assert.deepEqual(r[2], { texto: `Con IVA: quedan ${plata(1600)} · en otras órdenes ${plata(400)}`, alerta: false });
  assert.ok(plata(-100).startsWith("−$"));
});

test("lo que espera el visto no se resta; un rubro sin nada dice lo que tiene", () => {
  const r = loDeCadaRubro({ ...todo, solicitud: { id: 99 } });
  assert.deepEqual(r[3], { texto: `Con IVA: quedan ${plata(500)}`, alerta: false });
});

test("un rubro sin presupuesto con gasto se avisa", () => {
  const r = loDeCadaRubro({ ...todo, solicitud: { id: 99 } });
  assert.deepEqual(r[4], { texto: `Sin presupuesto: gastado ${plata(50)}`, alerta: true });
});

test("el pedido que se está mirando no se cuenta a sí mismo, y dice cuánto le sacaría a cada rubro", () => {
  const r = loDeCadaRubro({ ...todo, solicitud: { id: 8 }, partes: { 2: 300, 3: 600 } });
  assert.deepEqual(r[2], { texto: `Con IVA: quedan ${plata(2000)} · esta orden −${plata(300)} → quedarían ${plata(1700)}`, alerta: false });
  assert.equal(r[3].alerta, true, "600 contra 500 se pasa");
});

test("las agrupaciones enteras también en plata", () => {
  const r = loDeCadaAgrupacion({ ...todo, solicitud: { id: 99 }, partes: { 11: 100 } });
  // Acabados: 500 + 0 de presupuesto, 50 gastado en el rubro sin plata.
  assert.match(r[11].texto, /^Con IVA: quedan .* · esta orden −\$100,00 → quedarían /);
});
