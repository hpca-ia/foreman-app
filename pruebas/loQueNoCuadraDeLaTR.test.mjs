import { test } from "node:test";
import assert from "node:assert/strict";
import { loQueNoCuadraDeLaTR, filasDeLoQueNoCuadra } from "../src/lib/loQueNoCuadraDeLaTR.js";
import { armarExpediente } from "../src/lib/armarExpediente.js";

// LO QUE FALTA O NO CUADRA EN UNA TR (Hernán, 26/12/2026: «debería verse el
// expediente, qué errores trae»; y la ODC 6, que la orden decía «sin factura» y
// el expediente, «cargada en el control»). Datos inventados.

const pagoACuenta = { id: 52, tr: 22, obra_id: 13, planilla_id: 1, clase: "factura", total: 184.92, ruc: "1790000000001",
  razon_social: "PROVEEDOR DE PRUEBA", origen: "manual", created_at: "2026-10-13T15:00:00Z" };
const laOrden = { id: 6, tr: 22, lead_id: 15, estado: "recibida", factura_id: 52, descripcion: "Uniformes", monto: 184.92 };
const odc6 = {
  tr: 22, proyecto: { id: 15, nombre: "Proyecto de prueba" }, ordenes: [laOrden], facturas: [pagoACuenta],
  historial: [{ solicitud_id: 6, estado_anterior: "aprobada", estado_nuevo: "comprada", usuario_nombre: "Compras",
    comentario: "Factura por $184.92 cargada al control de obra", created_at: "2026-10-13T15:01:00Z" }],
  asignaciones: [{ factura_id: 52, obra_rubro_id: 3, monto: 184.92 }],
  rubros: [{ id: 3, numero: "1.1", descripcion: "Uniformes" }],
  planillas: [{ id: 1, numero: 1, nombre: "Planilla 1", estado: "abierta" }],
  pagos: [{ factura_id: 52, fecha: "2026-10-13", monto: 110.95 }, { factura_id: 52, fecha: "2026-10-23", monto: 73.97 }],
};
const claves = l => l.map(e => e.clave);

test("la ODC 6: el pago a cuenta dice «Falta la factura», no «Sin número» y «Sin papel»", () => {
  const l = loQueNoCuadraDeLaTR(odc6);
  assert.deepEqual(claves(l), ["a_cuenta"]);
  assert.equal(l[0].corto, "Falta la factura");
  assert.equal(l[0].dice, "ODC6: entró como factura, sin número ni autorización del SRI y sin papel");
  assert.match(l[0].hacer, /Subir un papel/);
});

test("con el papel que NOVA dice que es la factura: falta escribirle el número", () => {
  const l = loQueNoCuadraDeLaTR({ ...odc6, facturas: [{ ...pagoACuenta, archivo_url: "obra-13/f.pdf", papel_es: "factura_electronica", papel_revisado_at: "2026-12-01T10:00:00Z" }] });
  assert.deepEqual(claves(l), ["a_cuenta"]);
  assert.match(l[0].dice, /NOVA dice que el papel es la factura: falta escribirle el número$/);
});

test("con su número ya es la factura: no le falta nada", () => {
  const l = loQueNoCuadraDeLaTR({ ...odc6, facturas: [{ ...pagoACuenta, numero_factura: "001-001-000000052", archivo_url: "obra-13/f.pdf" }] });
  assert.deepEqual(l, []);
});

test("la repetida se ve aunque la otra sea de otra TR del proyecto", () => {
  const conNumero = { ...pagoACuenta, numero_factura: "001-001-000000052", archivo_url: "obra-13/f.pdf" };
  const otra = { ...conNumero, id: 90, tr: 40, created_at: "2026-11-01T10:00:00Z" };
  assert.deepEqual(claves(loQueNoCuadraDeLaTR({ ...odc6, facturas: [conNumero], parecidas: [otra] })), ["repetida"]);
  // Justificada, no.
  assert.deepEqual(loQueNoCuadraDeLaTR({ ...odc6, facturas: [conNumero], parecidas: [{ ...otra, duplicado_de: 52 }] }), []);
  // La anulada no cuenta.
  assert.deepEqual(loQueNoCuadraDeLaTR({ ...odc6, facturas: [conNumero], parecidas: [{ ...otra, anulada_at: "2026-11-02T10:00:00Z" }] }), []);
});

test("el pendiente abierto cuenta y el resuelto no", () => {
  const conNumero = { ...pagoACuenta, numero_factura: "1", archivo_url: "obra-13/f.pdf" };
  const p = { solicitud_id: 6, tipo: "devolucion", texto: "Devolver dos camisas", para_nombre: "Compras" };
  assert.deepEqual(claves(loQueNoCuadraDeLaTR({ ...odc6, facturas: [conNumero], pendientes: [p] })), ["pendiente"]);
  assert.deepEqual(loQueNoCuadraDeLaTR({ ...odc6, facturas: [conNumero], pendientes: [{ ...p, resuelto_at: "2026-12-01T10:00:00Z" }] }), []);
});

test("el expediente empieza por eso y llama al pago a cuenta por su nombre; la historia queda como se escribió", () => {
  const e = armarExpediente(odc6);
  assert.equal(e.bloques[0].titulo, "Lo que falta o no cuadra · 1");
  assert.deepEqual(e.bloques[0].filas, filasDeLoQueNoCuadra(e.noCuadra));
  assert.match(e.bloques[0].filas[0][0], /^Falta la factura · ODC6: entró como factura/);
  assert.deepEqual(e.resumen[0], { label: "Lo que falta o no cuadra", valor: "Falta la factura" });
  const enElControl = e.bloques.find(b => b.titulo === "En el control de obra");
  assert.equal(enElControl.filas[0][0], "Pago a cuenta · falta la factura");
  const historia = e.bloques.find(b => b.titulo === "La historia").filas;
  assert.ok(historia.some(f => f[1] === "Entró al control: pago a cuenta · falta la factura"));
  assert.ok(historia.some(f => f[3] === "Factura por $184.92 cargada al control de obra"), "lo anotado no se reescribe");
  // Con su número, el documento vuelve a llamarse factura y no falta nada.
  const lista = armarExpediente({ ...odc6, facturas: [{ ...pagoACuenta, numero_factura: "1", archivo_url: "obra-13/f.pdf" }] });
  assert.equal(lista.bloques[0].titulo, "Lo que falta o no cuadra · nada");
  assert.equal(lista.bloques.find(b => b.titulo === "En el control de obra").filas[0][0], "Factura");
});
