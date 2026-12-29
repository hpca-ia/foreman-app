import { test } from "node:test";
import assert from "node:assert/strict";
import { queCambio, enUnaLinea, asignacionEnTexto, puedeAnularse, vivas, CAMPOS_DE_GASTO, CAMPOS_DEL_MONTO } from "../src/lib/queCambio.js";
import { resumenDeTR } from "../src/modules/controlObra/estadoDeLasTR.js";
import { armarExpediente } from "../src/lib/armarExpediente.js";

// ANULAR EN VEZ DE BORRAR, Y LA HUELLA DE CADA CAMBIO (migración 204).
// Hernán, 28/11/2026: «no veo por qué se debería borrar una carga... se puede
// editar, eso sí» y «¿se puede editar la TR?».

const factura = { id: 52, tr: 22, planilla_id: 1, clase: null, tipo: "material", total: 184.92, subtotal_15: 160.8, iva: 24.12, subtotal_0: 0, subtotal_5: 0,
  fecha: "2026-10-13", razon_social: "Tello Freire Grecia Irene", numero_factura: null, ruc: "1705190278001", archivo_url: null, origen: "manual" };

test("guardar sin tocar nada no anota ningún cambio", () => {
  // La base guarda la clase vacía y la pantalla escribe «factura»: no es un cambio.
  assert.deepEqual(queCambio(factura, { ...factura, clase: "factura", subtotal_0: "0", total: "184.92" }), []);
});

test("cada campo que cambia dice de qué a qué", () => {
  const c = queCambio(factura, { ...factura, total: 190, numero_factura: "001-002-000004518", archivo_url: "obra-13/camisas.pdf", razon_social: "MAQ STUDIO" });
  assert.deepEqual(c.map(x => x.campo), ["total", "numero_factura", "razon_social", "archivo_url"]);
  assert.equal(enUnaLinea(c), "total: de $184,92 a $190,00 · número: de vacío a 001-002-000004518 · proveedor: de Tello Freire Grecia Irene a MAQ STUDIO · papel: de sin papel a con papel");
  // Lo que mueve el número de la planilla, aparte: es lo que se bloquea en una cerrada.
  assert.deepEqual(c.filter(x => CAMPOS_DEL_MONTO.includes(x.campo)).map(x => x.campo), ["total"]);
});

test("solo se comparan los campos que se están guardando", () => {
  assert.deepEqual(queCambio({ monto: 10, proveedor: "Kywi", archivo_url: "a.jpg" }, { monto: 12, proveedor: "Kywi" }, CAMPOS_DE_GASTO).map(x => x.campo), ["monto"]);
});

test("la asignación se compara como texto, sin importar el orden", () => {
  const nombre = f => ({ 5: "3.2 Estructura", 7: "159 EPP" })[f.obra_rubro_id];
  const a = asignacionEnTexto([{ obra_rubro_id: 7, monto: 84.92 }, { obra_rubro_id: 5, monto: 100 }], nombre);
  const b = asignacionEnTexto([{ obra_rubro_id: 5, monto: 100 }, { obra_rubro_id: 7, monto: 84.92 }, { obra_rubro_id: 5, monto: 0 }], nombre);
  assert.equal(a, "159 EPP $84,92 + 3.2 Estructura $100,00");
  assert.equal(a, b);
  assert.equal(asignacionEnTexto([], nombre), "sin asignar");
});

test("cuándo se puede anular un documento, y cuándo no y por qué", () => {
  assert.deepEqual(puedeAnularse(factura, { planilla: { numero: 2, estado: "abierta" }, pagos: [] }), { ok: true });
  assert.match(puedeAnularse(factura, { planilla: { numero: 1, estado: "cerrada" } }).motivo, /planilla N° 1, que está cerrada.*reabrir/);
  assert.match(puedeAnularse({ ...factura, origen: "caja_chica", caja_gasto_id: 73 }).motivo, /caja chica.*desde su gasto/);
  assert.match(puedeAnularse({ ...factura, origen: "rol" }).motivo, /rol de mano de obra/);
  assert.match(puedeAnularse(factura, { pagos: [{ factura_id: 52, monto: 110.95 }, { factura_id: 52, monto: 73.97 }, { factura_id: 9, monto: 5 }] }).motivo, /2 pagos registrados por \$184,92/);
  assert.equal(puedeAnularse({ ...factura, anulada_at: "2026-11-28T10:00:00Z" }).ok, false);
});

test("las anuladas no cuentan", () => {
  assert.deepEqual(vivas([{ id: 1 }, { id: 2, anulada_at: "2026-11-28T10:00:00Z" }, { id: 3, anulada_at: null }]).map(f => f.id), [1, 3]);
});

test("en el resumen, la TR anulada figura como anulada y no como error; con su orden viva, manda la orden", () => {
  const anulada = { id: 60, tr: 88, total: 50, razon_social: "KYWI", detalle: "tornillos", anulada_at: "2026-11-28T10:00:00Z", anulada_motivo: "repetida de la TR52" };
  const r = resumenDeTR({ leadId: 15, facturas: [], anuladas: [anulada, { id: 61, tr: 22, total: 184.92, anulada_at: "2026-11-28T10:00:00Z", anulada_motivo: "no era el papel" }],
    solicitudes: [{ id: 6, tr: 22, estado: "recibida", factura_id: null, descripcion: "CAMISAS", capitulo: "EPP" }] });
  const t88 = r.trs.find(t => t.tr === 88);
  assert.equal(t88.estado, "anulada");
  assert.equal(t88.que, "KYWI · tornillos — anulada: repetida de la TR52");
  assert.equal(t88.anulada, true);
  // La TR22 sigue viva por su orden, que vuelve a esperar su factura.
  const t22 = r.trs.find(t => t.tr === 22);
  assert.deepEqual(t22.errores.map(e => e.clave), ["sin_factura"]);
  assert.equal(r.trs.length, 2);
  assert.equal(r.cuenta.anuladas, 1);
});

test("el expediente cuenta los cambios en la historia y dice que está anulada", () => {
  const e = armarExpediente({ tr: 88, proyecto: { id: 15, nombre: "Diners Aeropuerto" },
    facturas: [{ id: 60, tr: 88, planilla_id: 2, clase: "factura", numero_factura: "001", total: 50, razon_social: "KYWI", fecha: "2026-11-20", created_at: "2026-11-20T15:00:00Z",
      anulada_at: "2026-11-28T15:00:00Z", anulada_motivo: "repetida de la TR52" }],
    planillas: [{ id: 2, numero: 2, estado: "abierta" }],
    cambios: [
      { created_at: "2026-11-22T15:00:00Z", que: "Se cambió la asignación a rubros", nota: "de sin asignar a 3.2 Estructura $50,00", usuario_nombre: "Johanna" },
      { created_at: "2026-11-28T15:00:00Z", que: "Se anuló el documento", nota: "repetida de la TR52", usuario_nombre: "Hernan" },
    ] });
  // Primero va lo que falta o no cuadra (26/12/2026); después, la historia.
  assert.deepEqual(e.bloques.find(b => b.titulo === "La historia").filas.map(f => [f[1], f[2], f[3]]), [
    ["Entró al control: factura", "—", "KYWI · N° 001 · $50,00"],
    ["Se cambió la asignación a rubros", "Johanna", "de sin asignar a 3.2 Estructura $50,00"],
    ["Se anuló el documento", "Hernan", "repetida de la TR52"],
  ]);
  assert.equal(e.resumen.find(r => r.label.startsWith("Monto")).label, "Monto · ANULADA, no suma");
  assert.equal(e.bloques.find(b => b.titulo === "En el control de obra").filas[0][0], "Factura · ANULADA");
});
