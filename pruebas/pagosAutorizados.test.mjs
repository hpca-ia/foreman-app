// Autorizar un pago de una factura con saldo, y anticipos sin papel en una
// orden de compra (Hernán, 10/12/2026: «hay anticipos que se pueden poner en
// orden de compra… sin documento, también quiero poder autorizar un anticipo a
// una cuenta por pagar facturada, de lo que se les debe a proveedores»).
//
//   node --test pruebas/
//
// Todos los nombres y los números son inventados.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { POR_APROBAR, APROBADO, NO_APROBADO, autorizadosDeLaFactura, autorizacionNueva, enQueAnda, tituloDeLaTarea,
  notaAlPedir, notaAlResolver, tareasCumplidas, porFactura, nombreDeLaFactura, paraLaListaDeOrdenes,
  pagoSinOrden, enLaFicha, esElPagoBuscado, esAvisoDePago, faltaHacerAlgo, comoVaElPago } from "../src/modules/controlObra/pagosAutorizados.js";
import { enQueEsta } from "../src/modules/compras/enQueEsta.js";

const codigoDe = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const liso = t => String(t).replace(/ | /g, " ");

// Una factura de 1.000: se pagaron 300 el 1/12. El 5/12 se autorizan 400 y el
// 6/12 compras paga 250; el 8/12, 150 más.
const autorizado = { id: 1, factura_id: 7, monto: 400, estado: APROBADO, resuelto_nombre: "Dora",
  created_at: "2026-12-05T14:00:00Z", resuelto_at: "2026-12-05T14:00:00Z", tarea_id: 90 };
const antes = { factura_id: 7, monto: 300, created_at: "2026-12-01T10:00:00Z" };

test("lo pagado ANTES del visto no cuenta: el visto es para plata que todavía no salió", () => {
  const r = autorizadosDeLaFactura({ filas: [autorizado], pagos: [antes] });
  assert.equal(r.lista[0].pagado, 0);
  assert.equal(r.lista[0].falta, 400);
  assert.equal(r.porPagar, 400);
  assert.equal(r.comprometido, 400);
  assert.equal(liso(enQueAnda(r.lista[0]).texto), "autorizado · falta pagarlo");
});

test("los pagos de después del visto se descuentan, de a uno y en orden", () => {
  const pagos = [antes, { monto: 250, created_at: "2026-12-06T09:00:00Z" }];
  let r = autorizadosDeLaFactura({ filas: [autorizado], pagos });
  assert.equal(r.lista[0].pagado, 250);
  assert.equal(r.lista[0].falta, 150);
  assert.equal(liso(enQueAnda(r.lista[0]).texto), "faltan pagar $150,00");
  assert.deepEqual(tareasCumplidas(r), []);

  r = autorizadosDeLaFactura({ filas: [autorizado], pagos: [...pagos, { monto: 150, created_at: "2026-12-08T09:00:00Z" }] });
  assert.equal(r.lista[0].falta, 0);
  assert.equal(enQueAnda(r.lista[0]).texto, "pagado");
  assert.equal(r.porPagar, 0);
  // Pagado entero: su tarea de «Pagar…» se cierra.
  assert.deepEqual(tareasCumplidas(r), [{ id: 1, tarea_id: 90 }]);
});

test("dos autorizados: un pago llena primero el más viejo y lo que sobra va al siguiente", () => {
  const otro = { ...autorizado, id: 2, monto: 200, created_at: "2026-12-07T10:00:00Z", resuelto_at: "2026-12-07T10:00:00Z", tarea_id: 91 };
  const r = autorizadosDeLaFactura({ filas: [otro, autorizado], pagos: [{ monto: 500, created_at: "2026-12-09T10:00:00Z" }] });
  assert.deepEqual(r.lista.map(a => [a.id, a.pagado, a.falta]), [[1, 400, 0], [2, 100, 100]]);
  // Un pago entre los dos vistos solo puede ir al primero.
  const r2 = autorizadosDeLaFactura({ filas: [autorizado, otro], pagos: [{ monto: 500, created_at: "2026-12-06T10:00:00Z" }] });
  assert.deepEqual(r2.lista.map(a => [a.id, a.pagado, a.falta]), [[1, 400, 0], [2, 0, 200]]);
});

test("lo que espera el visto no se paga, pero ya no se puede volver a pedir", () => {
  const espera = { id: 3, factura_id: 7, monto: 250, estado: POR_APROBAR, pedido_nombre: "Iván", created_at: "2026-12-09T10:00:00Z", tarea_id: 92 };
  const r = autorizadosDeLaFactura({ filas: [autorizado, espera], pagos: [] });
  assert.equal(r.esperan.length, 1);
  assert.equal(r.porPagar, 400);
  assert.equal(r.comprometido, 650);
  assert.equal(enQueAnda(r.lista[1]).texto, "espera el visto");
  // El que no se aprobó no compromete nada.
  const no = autorizadosDeLaFactura({ filas: [{ ...espera, estado: NO_APROBADO, resuelto_nota: "todavía no entregan" }] });
  assert.equal(no.comprometido, 0);
  assert.equal(no.lista[0].motivo, "todavía no entregan");
});

test("no se autoriza más de lo que la factura todavía debe, descontando lo ya autorizado", () => {
  assert.deepEqual(autorizacionNueva({ escrito: "400", saldo: 700, comprometido: 0 }), { monto: 400 });
  assert.match(autorizacionNueva({ escrito: "", saldo: 700 }).error, /Escribí cuánto/);
  assert.match(liso(autorizacionNueva({ escrito: 800, saldo: 700 }).error), /le faltan \$700,00/);
  assert.match(liso(autorizacionNueva({ escrito: 400, saldo: 700, comprometido: 400 }).error), /quedan \$300,00 sin autorizar/);
  assert.match(autorizacionNueva({ escrito: 10, saldo: 700, comprometido: 700 }).error, /ya está todo autorizado/);
  assert.match(autorizacionNueva({ escrito: 10, saldo: 0 }).error, /ya está pagada/);
});

test("la tarea dice a quién, qué factura y su TR; la historia dice cuánto", () => {
  const f = { razon_social: "Aceros del Valle", numero_factura: "001-002-000345", tr: 52 };
  assert.equal(liso(tituloDeLaTarea("Pagar", { monto: 400 }, f)), "Pagar $400,00 a Aceros del Valle · factura 001-002-000345 · TR52");
  assert.equal(liso(tituloDeLaTarea("Aprobar el pago de", { monto: 400 }, { detalle: "Anticipo vidrios" })), "Aprobar el pago de $400,00 · «Anticipo vidrios»");
  assert.equal(nombreDeLaFactura({}), "documento sin número");
  assert.equal(liso(notaAlPedir({ monto: 400, nota: "para que arranquen" }, { aprobado: true })), "Se autoriza pagar $400,00 de esta factura. para que arranquen");
  assert.equal(liso(notaAlPedir({ monto: 400 })), "Se pide el visto para pagar $400,00 de esta factura.");
  assert.equal(liso(notaAlResolver({ monto: 400 }, { aprobado: false, motivo: "falta la entrega" })), "No se aprueba pagar $400,00 de esta factura. falta la entrega");
  assert.deepEqual(Object.keys(porFactura([{ factura_id: 7 }, { factura_id: 8 }, { factura_id: 7 }])), ["7", "8"]);
});

test("la migración 216 es una tabla nueva y no toca nada de lo que ya existe", () => {
  const sql = codigoDe("../supabase/migrations/216_pagos_autorizados.sql");
  assert.match(sql, /create table if not exists public\.obra_pagos_autorizados/);
  assert.match(sql, /enable row level security/);
  assert.doesNotMatch(sql, /\b(update|delete from|drop table|alter table public\.(obra_facturas|obra_pagos)\b)/i);
});

test("Proveedores: al lado de cada factura con saldo, autorizar un pago; y el pago cierra la tarea", () => {
  const panel = codigoDe("../src/modules/controlObra/PanelProveedores.jsx");
  assert.match(panel, /<PagosAutorizados res=\{res\} saldo=\{d\.saldo\}/);
  assert.match(panel, /await cerrarAutorizadosPagados\(d\.id\)/);
  assert.match(panel, /puede\?\.\("compras\.aprobar"\)/);
  const base = codigoDe("../src/modules/controlObra/pagosAutorizadosEnLaBase.js");
  // El equipo se pide por columnas: nunca la fila entera de usuarios.
  assert.match(base, /from\("usuarios"\)\.select\("id,nombre,rol"\)/);
  assert.doesNotMatch(base, /from\("usuarios"\)\.select\("\*"\)/);
  // No crea ninguna orden de compra: solo busca la de la factura.
  assert.doesNotMatch(base, /from\("compras_solicitudes"\)\s*\.(insert|update|upsert|delete)/);
});

test("orden de compra: el primer anticipo también en una aprobada para pagar todo, sin papel", () => {
  const modal = codigoDe("../src/modules/compras/ModalSolicitud.jsx");
  assert.match(modal, /const primerAnticipo = !!susAnticipos && !susAnticipos\.lista\.length && \["aprobada", "comprada"\]\.includes\(estado\)\s+&& loPagado != null && !\(loPagado\.pagado > 0\.005\) && !facturaDeLaOrden;/);
  assert.match(modal, /puedePedir=\{\(susAnticipos\.hay \|\| primerAnticipo\)/);
  // Con la factura ya en el control, el pago autorizado de esa factura.
  assert.match(modal, /className="pago-de-la-factura"/);
  // La orden que es solo un anticipo dice a quién, sin dar de alta un proveedor.
  assert.match(modal, /className="anticipo-sin-cotizacion"[\s\S]{0,300}registrar=\{false\}/);
  const anticipos = codigoDe("../src/modules/compras/AnticiposDeLaOrden.jsx");
  assert.match(anticipos, /lista\.length \? "Otro anticipo" : "Pedir un anticipo"/);
  const compras = codigoDe("../src/modules/compras/compras.js");
  // El proveedor escrito a mano se guarda; el de la cotización no se pisa.
  assert.match(compras, /datos\.proveedor_a_mano !== undefined \? \{ proveedor:/);
});

// Hernán, 10/12/2026: «el anticipo pasado a compras, ¿dónde se lo ve?… ¿no va a ODC?»
test("en la lista de órdenes: lo que espera el visto va a «Por aprobar» y lo autorizado sin pagar le toca a compras", () => {
  const espera = { id: 3, factura_id: 7, monto: 250, estado: POR_APROBAR, created_at: "2026-12-09T10:00:00Z" };
  const r = autorizadosDeLaFactura({ filas: [autorizado, espera], pagos: [] });
  assert.deepEqual(Object.fromEntries(Object.entries(paraLaListaDeOrdenes(r)).map(([k, v]) => [k, liso(v)])),
    { esperaVisto: "pago de la factura · $250,00", porPagar: "400" });
  assert.deepEqual(paraLaListaDeOrdenes(null), { esperaVisto: "", porPagar: 0 });

  const dice = o => { const e = enQueEsta(o); return liso(`${e.titulo} | ${e.toca}`); };
  assert.equal(dice({ estado: "comprada", base: 1000, pagado: 300, segun: "control", autorizadoPorPagar: 400 }), "Por pagar los $400,00 autorizados y recibir | null");
  assert.equal(dice({ estado: "recibida", base: 1000, pagado: 300, segun: "control", autorizadoPorPagar: 400 }), "Por pagar los $400,00 autorizados | compras");
  // Pagada entera, ya no hay nada que pagar.
  assert.equal(dice({ estado: "recibida", base: 1000, pagado: 1000, segun: "control", autorizadoPorPagar: 400 }), "Completa | null");
  // Sin nada autorizado, como siempre.
  assert.equal(dice({ estado: "recibida", base: 1000, pagado: 300, segun: "control" }), "Por pagar el saldo | null");
  // En una orden sin comprar, el anticipo se nombra: pagarlo es comprarla.
  assert.equal(dice({ estado: "aprobada", base: 2000, anticipoPorPagar: { numero: 1, monto: 500 } }), "Por comprar y pagar el anticipo N° 1 | compras");
  assert.equal(dice({ estado: "aprobada", base: 2000 }), "Por comprar | compras");
});

test("si la factura vino de una orden, el aviso va a esa orden: abre la orden y queda en su historial", () => {
  const f = { razon_social: "Aceros del Valle", numero_factura: "001-002-000345", tr: 52 };
  assert.equal(liso(tituloDeLaTarea("Pagar", { monto: 400 }, f, { id: 62 })), "Pagar $400,00 a Aceros del Valle · factura 001-002-000345 · TR52 · ODC62");
  const base = codigoDe("../src/modules/controlObra/pagosAutorizadosEnLaBase.js");
  assert.match(base, /type: "Compra", compra_id: odc\?\.id \?\? null, compra_estado: paso/);
  assert.match(base, /if \(odc\) await anotar\(odc\.id/);
  const lista = codigoDe("../src/modules/compras/ModuloCompras.jsx");
  assert.match(lista, /autorizadoPorPagar: autorizadoEnLista\(s\)\.porPagar/);
  assert.match(lista, /autorizados\.porOrden\[s\.id\]/);
  assert.match(lista, /\[anticiposEnLista\(s\)\.esperaVisto, autorizadoEnLista\(s\)\.esperaVisto\]/);
  assert.match(lista, /anticiposEnLista\(s\)\.porPagar \|\| anticiposEnLista\(s\)\.alcancePorPagar > 0\.005 \|\| autorizadoEnLista\(s\)\.porPagar\)\) return comproYo/);
});

// Hernán, 10/12/2026: eligió «fila en Órdenes de compra» para las facturas sin orden.
test("factura sin orden: su pago es una fila de la lista de órdenes, en «Por aprobar» o en «Aprobadas»", () => {
  const factura = { id: 7, obra_id: 3, tr: 50, razon_social: "Ferretería del Barrio", numero_factura: "001-001-000123", total: 1000 };
  const obra = { id: 3, nombre: "Casa de prueba", lead_id: 9 };
  const espera = { id: 3, factura_id: 7, monto: 250, estado: POR_APROBAR, tarea_id: 41, created_at: "2026-12-09T10:00:00Z" };

  // Autorizado y sin pagar: en «Aprobadas», le toca a compras.
  const p = pagoSinOrden({ factura, obra, filas: [{ ...autorizado, tarea_id: 40 }], pagos: [] });
  assert.equal(p.clave, "pago-7");
  assert.equal(p.leadId, 9);
  assert.equal(p.proveedor, "Ferretería del Barrio");
  assert.equal(liso(p.porPagar), "400");
  assert.equal(p.monto, 400);
  assert.deepEqual(p.tareas, [40]);
  assert.equal(enLaFicha(p, "aprobadas"), true);
  assert.equal(enLaFicha(p, "por_aprobar"), false);
  assert.equal(enLaFicha(p, "todas"), true);
  assert.equal(enLaFicha(p, "devueltas"), false);

  // Esperando el visto: en «Por aprobar», con lo que espera.
  const q = pagoSinOrden({ factura, obra, filas: [espera], pagos: [] });
  assert.equal(liso(q.esperaVisto), "pago de la factura · $250,00");
  assert.equal(q.monto, 250);
  assert.equal(enLaFicha(q, "por_aprobar"), true);
  assert.equal(enLaFicha(q, "aprobadas"), false);

  // PAGADO ENTERO, SE QUEDA (Hernán, 11/12/2026: «el rato de ejecutarla ya
  // desapareció»): en «Aprobadas», con lo pagado y lo que le queda a la
  // factura, y sin pedirle nada a nadie.
  const pagada = pagoSinOrden({ factura, obra, filas: [autorizado],
    pagos: [{ monto: 400, fecha: "2026-12-11", created_at: "2026-12-11T16:05:00Z" }] });
  assert.ok(pagada, "no desaparece");
  assert.equal(pagada.porPagar, 0);
  assert.equal(pagada.pagado, 400);
  assert.equal(pagada.pagadoEl, "2026-12-11");
  assert.equal(pagada.saldo, 600);
  assert.equal(pagada.monto, 400);
  assert.equal(enLaFicha(pagada, "aprobadas"), true);
  assert.equal(enLaFicha(pagada, "por_aprobar"), false);
  assert.equal(faltaHacerAlgo(pagada), false);
  assert.equal(faltaHacerAlgo(p), true);
  assert.deepEqual(Object.fromEntries(Object.entries(comoVaElPago(pagada)).map(([k, v]) => [k, liso(v)])),
    { titulo: "Pagado $400,00 el 11/12", detalle: "a la factura le quedan $600,00" });
  assert.equal(liso(comoVaElPago(p).titulo), "Por pagar los $400,00 autorizados");
  // La factura pagada entera lo dice.
  const entera = pagoSinOrden({ factura, obra, filas: [autorizado],
    pagos: [{ monto: 600, created_at: "2026-11-01T10:00:00Z" }, { monto: 400, fecha: "2026-12-11", created_at: "2026-12-11T16:05:00Z" }] });
  assert.equal(entera.saldo, 0);
  assert.equal(comoVaElPago(entera).detalle, "la factura está pagada entera");
  // Lo que no se aprobó, y nada más: no hay fila.
  assert.equal(pagoSinOrden({ factura, obra, filas: [{ ...espera, estado: "no_aprobado" }], pagos: [] }), null);
  // Anulada o sin factura: no hay fila.
  assert.equal(pagoSinOrden({ factura: { ...factura, anulada_at: "2026-12-10" }, obra, filas: [autorizado], pagos: [] }), null);
  assert.equal(pagoSinOrden({ factura: null, filas: [autorizado] }), null);

  // El buscador: por la TR, por el proveedor sin tildes, por la obra; otro código no.
  assert.equal(esElPagoBuscado(p, "ferreteria"), true);
  assert.equal(esElPagoBuscado(p, "casa prueba"), true);
  assert.equal(esElPagoBuscado(p, "vidrios"), false);
  assert.equal(esElPagoBuscado(p, "TR50", { tr: 50, resto: "" }), true);
  assert.equal(esElPagoBuscado(p, "TR51", { tr: 51, resto: "" }), false);
  assert.equal(esElPagoBuscado(p, "ODC3", { odc: 3, resto: "" }), false);
});

test("el aviso de un pago que espera a alguien es de compras, y el menú lo cuenta", () => {
  const aviso = { type: "Compra", status: "en-progreso", title: "Pagar $400,00 a X · factura 1 · TR50", notes: "Gestión de compras · pago de una factura" };
  assert.equal(esAvisoDePago(aviso), true);
  assert.equal(esAvisoDePago({ ...aviso, title: "Aprobar el pago de $400,00 a X" }), true);
  assert.equal(esAvisoDePago({ ...aviso, status: "listo" }), false);
  // El «no se aprobó» es una tarea de las de siempre, y no espera a nadie.
  assert.equal(esAvisoDePago({ ...aviso, title: "No se aprobó el pago de $400,00 a X" }), false);
  assert.equal(esAvisoDePago({ type: "Gestión", status: "en-progreso", title: "Pagar $400,00", notes: "Proveedores · pago de una factura" }), false);
  // Sin la 069, la nota basta.
  assert.equal(esAvisoDePago({ ...aviso, type: "Gestión" }), true);

  const app = codigoDe("../src/App.jsx");
  assert.match(app, /tareas\.filter\(t => esAvisoDePago\(t\) && String\(t\.assignee_id\) === String\(usuario\.id\)/);
  const lista = codigoDe("../src/modules/compras/ModuloCompras.jsx");
  assert.match(lista, /autorizados\.sinOrden\.map\(pagoSinOrden\)/);
  assert.match(lista, /<ModalPagoDeFactura pago=\{pagoAbierto\}/);
  assert.match(lista, /delElegido\.filter\(c\.filtra\)\.length \+ pagosDelElegido\.filter\(p => enLaFicha\(p, c\.id\)\)\.length/);
  // Desde la lista no se paga más de lo que falta: no hay un window.confirm nuevo.
  const ventana = codigoDe("../src/modules/compras/ModalPagoDeFactura.jsx");
  assert.doesNotMatch(ventana, /window\.confirm/);
  assert.match(ventana, /disabled=\{ocupado \|\| !\(monto > 0\) \|\| deMas\}/);
  // Lo que espera el visto no se paga desde la lista.
  assert.match(ventana, /pagoYo && saldo > 0\.005 && res\?\.porPagar > 0\.005/);
});
