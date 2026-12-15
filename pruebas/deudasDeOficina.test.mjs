// Cuentas por pagar de la oficina, y lo que cambia en el proyecto que las pasó
// (Hernán, 14/12/2026; migración 224). Todos los datos son inventados.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  comoQuedaLaDeuda, conceptoDelAbono, deudasConSaldo, documentosParaTraer, elProyectoDeForeman, juntarDeudas, loQueCompletaLaDeuda,
  problemaDelAbono, problemaParaAprobarElAbono, sumaDeLosElegidos, totalDeLasDeudas,
} from "../src/modules/oficina/deudasDeOficina.js";
import { conceptoDelGasto } from "../src/modules/oficina/gastosYSueldos.js";
import { cuentasPorProveedor, estadoDe, pasoEnteroAOficina, totalesPorPagar } from "../src/modules/controlObra/cuentasProveedor.js";
import { estadoDeCaja } from "../src/modules/controlObra/cajaDelProyecto.js";
import { proveedoresDeTodo } from "../src/modules/controlObra/proveedoresGlobal.js";
import { autorizadosDeLaFactura, comoVaElPago, enQueAnda, pagoSinOrden, tareasCumplidas } from "../src/modules/controlObra/pagosAutorizados.js";
import { ordenesPorPagarSinDocumento } from "../src/modules/controlObra/ordenesPorPagar.js";
import { enQueEsta, pagadoDeLasOrdenes } from "../src/modules/compras/enQueEsta.js";
import { abonoAlControl } from "../src/modules/compras/alControl.js";
import { plataDeLaCompra } from "../src/modules/compras/anticipo.js";
import { correoDeOficina } from "../api/_aviso-oficina.js";

const leer = ruta => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");
const enTexto = t => t.replace(/ /g, " ");

const deudas = [
  { id: 1, acreedor: "Maderas Inventadas", ruc: "0999999999001", proyecto: "Casa Vieja", concepto: "Puertas", monto: "2000.00", fecha: "2025-03-01" },
  { id: 2, acreedor: "MADERAS INVENTADAS S.A.", ruc: "0999999999001", lead_id: 28, proyecto: "Obra N", concepto: "Pisos", monto: "600.00", fecha: "2026-08-01", vence: "2026-11-30", factura_id: 70, traido: "600.00" },
  { id: 3, acreedor: "Luces de Prueba", proyecto: "casa  vieja", concepto: "Lámparas", monto: "300.00", fecha: "2025-05-01" },
  { id: 4, acreedor: "Sin monto", monto: null },
  { id: 5, acreedor: "Anulada", monto: "999.00", anulada_at: "2026-12-01T10:00:00Z" },
  { id: 6, acreedor: "maderas inventadas", proyecto: "Local 5", monto: "100.00", fecha: "2024-01-01" },
];
const gastos = [
  { id: 11, deuda_id: 1, monto: "500.00", estado: "pagado" },
  { id: 12, deuda_id: 1, monto: "300.00", estado: "aprobado" },
  { id: 13, deuda_id: 1, monto: "200.00", estado: "pedido" },
  { id: 14, deuda_id: 1, monto: "999.00", estado: "anulado" },
  { id: 15, deuda_id: 1, monto: "50.00", estado: "borrador" },
  { id: 16, deuda_id: 3, monto: "300.00", estado: "pagado" },
  { id: 17, deuda_id: null, monto: "450.00", estado: "pagado" },
];
const nombreDe = id => (Number(id) === 28 ? "Obra Norte" : "");
const vistas = deudasConSaldo({ deudas, gastos, nombreDe, hoy: "2026-12-14" });
const deuda = id => vistas.find(d => d.id === id);

test("el saldo es el monto menos los abonos pagados, y lo pedido no se puede volver a pedir", () => {
  const d = deuda(1);
  assert.deepEqual([d.monto, d.pagado, d.enCamino, d.saldo, d.libre, d.estado], [2000, 500, 500, 1500, 1000, "debe"]);
  assert.equal(deuda(3).estado, "saldada");
  assert.equal(deuda(4).estado, "incompleta");
  assert.equal(deuda(5).estado, "anulada");
  assert.equal(deuda(2).vencida, true);
  assert.equal(deuda(2).proyectoTexto, "Obra Norte", "el nombre que tiene hoy el proyecto, no el de cuando pasó");
  assert.deepEqual(totalDeLasDeudas(vistas), { cuantas: 3, saldo: 2200, enCamino: 500, vencido: 600, vencidas: 1 });
});

test("se juntan por a quién se le debe o por el proyecto del que quedaron", () => {
  const vivas = vistas.filter(d => d.estado === "debe");
  const porQuien = juntarDeudas(vivas, "acreedor");
  // Con el mismo RUC, o el mismo nombre sin RUC, es el mismo proveedor. La más vieja arriba.
  assert.deepEqual(porQuien.map(g => [g.saldo, g.deudas.map(d => d.id)]), [[2200, [6, 1, 2]]]);
  const porProyecto = juntarDeudas([...vivas, deuda(3)], "proyecto");
  assert.deepEqual(porProyecto.map(g => [g.nombre, g.deudas.map(d => d.id)]), [["Casa Vieja", [1, 3]], ["Obra Norte", [2]], ["Local 5", [6]]]);
});

test("un abono no pasa de lo que falta, y para aprobarlo hay que decir de dónde sale", () => {
  const d = deuda(1);
  assert.equal(problemaDelAbono(d, ""), "Falta cuánto se abona.");
  assert.equal(problemaDelAbono(d, 1000), null);
  assert.match(enTexto(problemaDelAbono(d, 1000.5)), /hasta \$1\.?000,00/);
  assert.equal(problemaDelAbono(d, 1200, 200), null, "lo suyo ya pedido no se cuenta dos veces");
  assert.match(problemaDelAbono({ ...d, libre: 0 }, 10), /ya está pedido o aprobado/);
  assert.ok(problemaParaAprobarElAbono(d, { monto: 100, origen: [] }));
  assert.equal(problemaParaAprobarElAbono(d, { monto: 100, origen: [{ cuenta_id: 1, monto: 100 }] }), null);
  assert.equal(conceptoDelAbono(d), "Abono a Maderas Inventadas · Casa Vieja");
  assert.equal(conceptoDelGasto({ deuda_id: 1, concepto: "Abono a Maderas Inventadas · Casa Vieja" }), "Abono a Maderas Inventadas · Casa Vieja");
  assert.equal(conceptoDelGasto({ concepto: "Arriendo" }), "Gasto de oficina: Arriendo");
});

test("a quien aprueba se le dice cómo queda la deuda", () => {
  assert.match(enTexto(comoQuedaLaDeuda(deuda(1), { monto: 300, estado: "pedido" })), /^Se deben \$1\.?500,00 de \$2\.?000,00; con este abono quedan \$1\.?200,00\.$/);
  assert.match(comoQuedaLaDeuda(deuda(2), { monto: 600, estado: "pedido" }), /queda saldada/);
  assert.equal(comoQuedaLaDeuda(deuda(1), { monto: 300, estado: "pagado" }), "");
});

test("NOVA llena lo que está en blanco, pero no cuánto se debe hoy", () => {
  const leido = { proveedor: "Otra S.A.", ruc: "0999999999001", detalle: "Vidrios", numero: "001-001-9", fecha: "2025-01-02", monto: 800 };
  assert.deepEqual(loQueCompletaLaDeuda({ acreedor: "Escrito a mano" }, leido), { ruc: "0999999999001", concepto: "Vidrios", numero: "001-001-9", fecha: "2025-01-02" });
  assert.equal(loQueCompletaLaDeuda({}, { ...leido, clase: "proforma" }).numero, undefined);
  assert.equal(elProyectoDeForeman(" óbra norte ", [{ id: 28, nombre: "Obra Norte" }]), 28);
  assert.equal(elProyectoDeForeman("Casa Vieja", [{ id: 28, nombre: "Obra Norte" }]), null);
});

// ── EL PROYECTO QUE LA PASÓ ─────────────────────────────────────────────────

const facturas = [
  { id: 70, obra_id: 1, clase: "factura", razon_social: "Maderas Inventadas", ruc: "0999999999001", total: 1000, a_oficina: 600, detalle: "Pisos" },
  { id: 71, obra_id: 1, clase: "factura", razon_social: "Luces de Prueba", total: 500, a_oficina: 0, numero_factura: "A-1", fecha: "2026-10-01" },
  { id: 72, obra_id: 1, clase: "proforma", razon_social: "Luces de Prueba", total: 900 },
  { id: 73, obra_id: 1, clase: "nota_credito", razon_social: "Luces de Prueba", total: 80 },
  { id: 74, obra_id: 1, clase: "factura", razon_social: "Anulado", total: 80, anulada_at: "2026-11-01" },
  { id: 75, obra_id: 1, clase: "anticipo", razon_social: "Vidrios de Prueba", total: 700 },
];
const pagos = [{ factura_id: 70, monto: 400, created_at: "2026-10-02T10:00:00Z" }, { factura_id: 71, monto: 100, created_at: "2026-10-02T10:00:00Z" }];

test("el proyecto deja de deberla y no figura como pagada", () => {
  const e = estadoDe(facturas[0], 400);
  assert.deepEqual([e.total, e.pagado, e.saldo, e.aOficina, e.estado], [1000, 400, 0, 600, "a_oficina"]);
  assert.equal(pasoEnteroAOficina(facturas[0], 400), true);
  assert.equal(pasoEnteroAOficina(facturas[1], 100), false);
  const vivas = facturas.filter(f => !f.anulada_at);
  const t = totalesPorPagar(cuentasPorProveedor(vivas, pagos));
  assert.deepEqual([t.facturado, t.pagado, t.saldo, t.aOficina], [2200, 500, 1100, 600]);
  const caja = estadoDeCaja({ fondos: [{ monto: 3000 }], facturas: vivas, pagos });
  // El costo de la obra sigue entero; de la caja salió solo lo pagado.
  assert.deepEqual([caja.facturado, caja.gastado, caja.saldo, caja.porPagar, caja.aOficina, caja.libre], [2200, 500, 2500, 1100, 600, 1400]);
  const todo = proveedoresDeTodo(vivas, pagos).find(c => c.ruc);
  assert.deepEqual([todo.comprado, todo.pagado, todo.saldo, todo.aOficina], [1000, 400, 0, 600]);
});

test("lo autorizado en la obra queda sin efecto, y sus tareas se cierran", () => {
  const filas = [
    { id: 1, monto: 300, estado: "aprobado", tarea_id: 9, created_at: "2026-11-01T10:00:00Z", resuelto_at: "2026-11-01T10:00:00Z" },
    { id: 2, monto: 100, estado: "por_aprobar", tarea_id: 10, created_at: "2026-11-02T10:00:00Z" },
  ];
  const res = autorizadosDeLaFactura({ filas, pagos: [pagos[0]], enOficina: true });
  assert.deepEqual([res.porPagar, res.esperan.length, res.comprometido], [0, 0, 0]);
  assert.match(enQueAnda(res.lista[0]).texto, /pasó a Oficina/);
  assert.deepEqual(tareasCumplidas(res), [{ id: 1, tarea_id: 9 }, { id: 2, tarea_id: 10 }]);
  assert.equal(pagoSinOrden({ factura: facturas[0], filas, pagos: [pagos[0]] }), null, "en la lista de órdenes no le toca a nadie");
  const despues = [pagos[0], { factura_id: 70, monto: 100, fecha: "2026-11-03", created_at: "2026-11-03T10:00:00Z" }];
  const p = pagoSinOrden({ factura: { ...facturas[0], a_oficina: 500 }, filas, pagos: despues });
  assert.match(comoVaElPago(p).detalle, /pasó a Oficina/);
  // Si vuelve al proyecto, sigue como estaba.
  assert.equal(autorizadosDeLaFactura({ filas, pagos: [pagos[0]] }).porPagar, 300);
});

test("la orden de compra no pide pagar lo que pasó", () => {
  const orden = { id: 5, estado: "recibida", factura_id: 70, lead_id: 28, monto: 1000 };
  const r = pagadoDeLasOrdenes([orden], [facturas[0]], pagos)[5];
  assert.deepEqual(r, { pagado: 400, segun: "control", aOficina: 600 });
  const e = enQueEsta({ estado: "recibida", base: 1000, ...r, autorizadoPorPagar: 300 });
  assert.equal(e.titulo, "Completa");
  assert.match(e.hecho, /lo que faltaba pagar pasó a Oficina/);
  assert.doesNotMatch(e.hecho, /pagada/);
  assert.equal(enQueEsta({ estado: "recibida", base: 1000, pagado: 400, segun: "control" }).titulo, "Por pagar el saldo");
  assert.match(abonoAlControl({ total: 1000, pagado: 400, aOficina: 600 }).error, /pasó a Oficina/);
  assert.equal(abonoAlControl({ total: 1000, pagado: 100, aOficina: 600 }).monto, 300);
  const { filas } = plataDeLaCompra({ estado: "recibida", base: 1000, pagado: 400, segun: "control", documento: { clase: "factura", total: 1000, aOficina: 600 } });
  assert.deepEqual(filas.filter(f => ["oficina", "debe"].includes(f.k)).map(f => [f.k, f.valor]), [["oficina", 600]]);
});

test("una orden con solo el anticipo no vuelve a sumar la parte que pasó", () => {
  const orden = { id: 6, estado: "comprada", factura_id: 75, lead_id: 28, monto: 2000, proveedor: "Vidrios de Prueba" };
  const antes = ordenesPorPagarSinDocumento({ solicitudes: [orden], facturas, pagos })[0].monto;
  const conPase = facturas.map(f => (f.id === 75 ? { ...f, a_oficina: 700 } : f));
  assert.equal(ordenesPorPagarSinDocumento({ solicitudes: [orden], facturas: conPase, pagos })[0].monto, antes);
});

test("para traer salen los documentos que se deben, con su saldo y lo que tenían autorizado", () => {
  const autorizados = [{ id: 1, factura_id: 71, monto: 150, estado: "aprobado", created_at: "2026-11-01T10:00:00Z", resuelto_at: "2026-11-01T10:00:00Z" }];
  const docs = documentosParaTraer({ facturas, pagos, autorizados });
  assert.deepEqual(docs.map(d => [d.factura_id, d.monto, d.autorizado]), [[75, 700, 0], [71, 400, 150]]);
  assert.deepEqual([docs[1].acreedor, docs[1].numero, docs[1].total, docs[1].pagado], ["Luces de Prueba", "A-1", 500, 100]);
  assert.equal(sumaDeLosElegidos(docs, new Set([71])), 400);
});

// ── LO QUE SE CUIDA ─────────────────────────────────────────────────────────

test("el correo de un abono dice dónde buscarlo", () => {
  const { asunto, html } = correoDeOficina({ que: "gasto", momento: "pedido", fila: { deuda_id: 1, concepto: "Abono a Maderas Inventadas", monto: 200, estado: "pedido" } });
  assert.match(asunto, /Abono a Maderas Inventadas/);
  assert.match(html, /Oficina · Cuentas por pagar/);
});

test("la 224 no inventa pagos, y lo que pasó solo lo mueven sus funciones", () => {
  const sql = leer("supabase/migrations/224_cuentas_por_pagar.sql");
  assert.doesNotMatch(sql, /insert into (public\.)?obra_pagos/i);
  assert.doesNotMatch(sql, /insert into (public\.)?prestamos/i);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /oficina_traer_deudas\(jsonb\)[\s\S]*from public, anon/);
  // Al unir dos proyectos, la deuda se muda con él.
  assert.match(leer("src/lib/fusionarLead.js"), /\["oficina_deudas", "lead_id"\]/);
  // Los abonos no se mezclan con los gastos generales.
  assert.match(leer("src/modules/oficina/ModuloOficina.jsx"), /datos\.gastos\.filter\(g => g\.deuda_id == null\)/);
});
