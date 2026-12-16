// Varios anticipos en una orden de compra (Hernán, 8/12/2026: «vamos a dar
// otro anticipo… se debería manejar como segundo anticipo y debe volver a
// aprobación, para que [compras] lo pueda ver y realizar el pago»).
//
//   node --test pruebas/
//
// Todos los nombres y los números son inventados.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { POR_APROBAR, APROBADO, NO_APROBADO, PROPUESTO, DIFERENCIA, anticiposDeLaOrden, nombreDe, enCorto, anticipoNuevo,
  notaAlPedir, notaAlResolver, tareasCumplidas, paraLaLista, topeParaPagar, esACuenta, claseAlCargar, paraElTitulo,
  asignacionesAlCambiarElTotal, diferenciaPorAprobar } from "../src/modules/compras/anticipos.js";
import { enQueEsta } from "../src/modules/compras/enQueEsta.js";
import { CATEGORIAS } from "../src/modules/compras/categorias.js";
import { ordenesPorPagarSinDocumento } from "../src/modules/controlObra/ordenesPorPagar.js";

const codigoDe = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const liso = t => String(t).replace(/ | /g, " ");

// La orden del pedido: se aprobó con un anticipo de 400, se pagó, y después
// llegó la factura por 1.300 y se da otro anticipo de 600.
const orden = { id: 9, estado: "comprada", anticipo_monto: 400, aprobador_nombre: "Dora", aprobado_at: "2026-12-03T15:00:00Z" };
const segundo = { id: 71, solicitud_id: 9, tipo: "anticipo", numero: 2, monto: 600, estado: APROBADO, resuelto_nombre: "Dora", tarea_id: 500 };

test("una orden que se paga entera no tiene anticipos", () => {
  const a = anticiposDeLaOrden({ orden: { estado: "aprobada" }, base: 1000 });
  assert.equal(a.hay, false);
  assert.deepEqual(a.lista, []);
  assert.equal(a.porPagar, null);
  assert.equal(a.siguiente, 1);
});

test("el anticipo que se aprobó con el visto es el N° 1", () => {
  const a = anticiposDeLaOrden({ orden, base: 1300, pagado: 400 });
  assert.equal(a.lista.length, 1);
  assert.deepEqual({ numero: a.lista[0].numero, monto: a.lista[0].monto, estado: a.lista[0].estado, pagado: a.lista[0].pagado, falta: a.lista[0].falta },
    { numero: 1, monto: 400, estado: APROBADO, pagado: 400, falta: 0 });
  assert.equal(a.aprobado, 400);
  assert.equal(a.porPagar, null, "pagado entero: no hay nada por pagar hoy");
  assert.equal(a.despues, 900);
  assert.equal(a.siguiente, 2);
});

test("antes del visto, el N° 1 es una propuesta: no se puede pagar", () => {
  const a = anticiposDeLaOrden({ orden: { estado: "pendiente_aprobacion", anticipo_monto: 400 }, base: 1300 });
  assert.equal(a.lista[0].estado, PROPUESTO);
  assert.equal(a.aprobado, 0);
  assert.equal(a.porPagar, null);
});

test("el caso del pedido: el segundo anticipo queda aparte, con lo que le falta", () => {
  const a = anticiposDeLaOrden({ orden, filas: [segundo], base: 1300, pagado: 400 });
  assert.deepEqual(a.lista.map(x => [x.numero, x.monto, x.pagado, x.falta]), [[1, 400, 400, 0], [2, 600, 0, 600]]);
  assert.equal(a.aprobado, 1000);
  assert.deepEqual(a.porPagar, { numero: 2, monto: 600 });
  assert.equal(a.despues, 300, "el saldo que se paga después");
  assert.equal(a.siguiente, 3);
});

test("lo pagado se reparte en orden: primero el N° 1", () => {
  const a = anticiposDeLaOrden({ orden, filas: [segundo], base: 1300, pagado: 650 });
  assert.deepEqual(a.lista.map(x => [x.pagado, x.falta]), [[400, 0], [250, 350]]);
  assert.deepEqual(a.porPagar, { numero: 2, monto: 350 });
  const todo = anticiposDeLaOrden({ orden, filas: [segundo], base: 1300, pagado: 1000 });
  assert.equal(todo.porPagar, null);
  assert.equal(todo.faltaPagar, 0);
});

test("el que espera el visto no se puede pagar, y se dice que espera", () => {
  const a = anticiposDeLaOrden({ orden, filas: [{ ...segundo, estado: POR_APROBAR }], base: 1300, pagado: 400 });
  assert.equal(a.aprobado, 400);
  assert.equal(a.porPagar, null);
  assert.equal(a.esperan.length, 1);
  assert.equal(liso(paraLaLista(a).esperaVisto), "anticipo N° 2 · $600,00");
});

test("el que no se aprobó no cuenta, y su número no se vuelve a usar", () => {
  const a = anticiposDeLaOrden({ orden, filas: [{ ...segundo, estado: NO_APROBADO }], base: 1300, pagado: 400 });
  assert.equal(a.aprobado, 400);
  assert.equal(a.esperan.length, 0);
  assert.equal(a.siguiente, 3);
});

test("cómo se llaman", () => {
  assert.equal(nombreDe({ tipo: "anticipo", numero: 2 }), "Anticipo N° 2");
  assert.equal(nombreDe({ tipo: DIFERENCIA }), "Diferencia de la factura");
  assert.equal(liso(enCorto({ tipo: DIFERENCIA, monto: 120 })), "la factura llegó por $120,00 más");
});

test("un anticipo nuevo no puede pasarse de lo que vale la compra", () => {
  assert.deepEqual(anticipoNuevo({ escrito: "600", base: 1300, aprobado: 400 }), { monto: 600 });
  assert.match(anticipoNuevo({ escrito: "", base: 1300 }).error, /de cuánto/);
  assert.match(liso(anticipoNuevo({ escrito: "950", base: 1300, aprobado: 400 }).error), /quedan \$900,00 por anticipar/);
  // Lo que ya espera el visto también ocupa lugar.
  assert.match(liso(anticipoNuevo({ escrito: "500", base: 1300, aprobado: 400, esperan: 600 }).error), /quedan \$300,00/);
  assert.match(anticipoNuevo({ escrito: "10", base: 1000, aprobado: 1000 }).error, /no queda nada/);
  // Sin un monto cierto de la compra no hay contra qué medirlo.
  assert.deepEqual(anticipoNuevo({ escrito: "600", base: null, aprobado: 400 }), { monto: 600 });
});

test("lo que queda en el historial", () => {
  const a = { tipo: "anticipo", numero: 2, monto: 600, nota: "Para que termine el cielo raso." };
  assert.equal(liso(notaAlPedir(a, { aprobado: true, despues: 300 })),
    "Se aprueba otro pago. Anticipo N° 2: $600,00. El saldo, $300,00, se paga después. Para que termine el cielo raso.");
  assert.equal(liso(notaAlPedir(a, { aprobado: false })), "Se pide el visto para otro pago. Anticipo N° 2: $600,00. Para que termine el cielo raso.");
  assert.equal(liso(notaAlResolver(a, { aprobado: false, motivo: "Todavía no." })), "No se aprueba. Anticipo N° 2: $600,00. Todavía no.");
});

test("la tarea de pagar se cierra cuando el anticipo quedó pagado", () => {
  const falta = anticiposDeLaOrden({ orden, filas: [segundo], base: 1300, pagado: 700 });
  assert.deepEqual(tareasCumplidas(falta), []);
  const listo = anticiposDeLaOrden({ orden, filas: [segundo], base: 1300, pagado: 1000 });
  assert.deepEqual(tareasCumplidas(listo), [{ id: 71, tarea_id: 500 }]);
});

test("la tarea de pagar una diferencia se cierra cuando la compra quedó pagada entera", () => {
  const entera = { id: 12, estado: "comprada" };
  const dif = { id: 80, solicitud_id: 12, tipo: "diferencia", numero: null, monto: 45, estado: APROBADO, tarea_id: 600 };
  const a = anticiposDeLaOrden({ orden: entera, filas: [dif], base: 345, pagado: 300 });
  assert.deepEqual(tareasCumplidas(a, { total: 345, pagado: 300 }), []);
  assert.deepEqual(tareasCumplidas(a, { total: 345, pagado: 345 }), [{ id: 80, tarea_id: 600 }]);
  // Sin saber cuánto vale la compra no se cierra nada sola.
  assert.deepEqual(tareasCumplidas(a), []);
});

test("el título de la tarea dice de qué es", () => {
  assert.equal(liso(paraElTitulo({ tipo: "anticipo", numero: 2, monto: 600 })), "anticipo N° 2 · $600,00");
  assert.equal(liso(paraElTitulo({ tipo: "diferencia", monto: 45 })), "la diferencia de la factura · $45,00");
});

test("el motivo del no queda a la vista", () => {
  const no = { id: 72, solicitud_id: 9, tipo: "anticipo", numero: 2, monto: 600, estado: NO_APROBADO, resuelto_nombre: "Dora", resuelto_nota: "Ya se le adelantó bastante." };
  const a = anticiposDeLaOrden({ orden, filas: [no], base: 1300, pagado: 400 });
  assert.equal(a.lista[1].motivo, "Ya se le adelantó bastante.");
  // El que no se aprobó no cuenta como aprobado ni queda por pagar.
  assert.equal(a.aprobado, 400);
  assert.equal(a.porPagar, null);
});

test("hasta cuánto se puede pagar hoy", () => {
  const a = anticiposDeLaOrden({ orden, filas: [segundo], base: 1300, pagado: 400 });
  assert.equal(topeParaPagar({ estado: "comprada", base: 1300, pagado: 400, anticipos: a }), 600);
  // Recibida la compra, el saldo ya se puede pagar.
  assert.equal(topeParaPagar({ estado: "recibida", base: 1300, pagado: 400, anticipos: a }), null);
  // Sin anticipos, la compra entera…
  const entera = anticiposDeLaOrden({ orden: { estado: "comprada" }, base: 1000 });
  assert.equal(topeParaPagar({ estado: "comprada", base: 1000, anticipos: entera }), null);
  // …menos la diferencia de la factura que todavía espera un visto.
  const conDiferencia = anticiposDeLaOrden({ orden: { estado: "comprada" }, base: 1120,
    filas: [{ id: 3, tipo: DIFERENCIA, monto: 120, estado: POR_APROBAR }] });
  assert.equal(conDiferencia.retenido, 120);
  assert.equal(topeParaPagar({ estado: "comprada", base: 1120, pagado: 0, anticipos: conDiferencia }), 1000);
});

test("la factura que llega por más pide un visto por la diferencia, solo si la orden se paga entera", () => {
  assert.equal(diferenciaPorAprobar({ antes: 1000, total: 1120 }), 120);
  assert.equal(diferenciaPorAprobar({ antes: 1000, total: 1000 }), 0);
  assert.equal(diferenciaPorAprobar({ antes: 1000, total: 900 }), 0);
  assert.equal(diferenciaPorAprobar({ antes: 1000, total: 1120, hayAnticipos: true }), 0, "con anticipos el saldo se paga después");
  assert.equal(diferenciaPorAprobar({ antes: null, total: 1120 }), 0, "sin un monto aprobado no hay diferencia que medir");
});

test("qué documento del control es «a cuenta» y lo reemplaza la factura", () => {
  assert.equal(esACuenta({ clase: "anticipo", total: 400 }), true);
  assert.equal(esACuenta({ clase: "proforma", total: 400 }), true);
  // El anticipo que entró como «factura», sin número: no es una factura.
  assert.equal(esACuenta({ clase: "factura", total: 400, numero_factura: null, ruc: "" }), true);
  assert.equal(esACuenta({ clase: "factura", total: 400, numero_factura: "001-001-000000123" }), false);
  assert.equal(esACuenta({ clase: "factura", total: 400, clave_acceso: "0812202601179000000000120010010000001231234567813" }), false);
  // Con el RUC del proveedor y sin número sigue siendo la proforma pagada (Hernán, 16/12/2026):
  // la factura de verdad que llega la reemplaza.
  assert.equal(esACuenta({ clase: "factura", total: 400, ruc: "1790000000001" }), true);
  assert.equal(esACuenta({ clase: "anticipo", total: 400, facturada_con_id: 8 }), false, "ya tiene su factura");
  assert.equal(esACuenta(null), false);
});

test("lo que se paga como anticipo entra al control como anticipo", () => {
  // Así entró el primero: «factura» de 400, pagada entera, y Proveedores dijo «al día».
  assert.equal(claseAlCargar({ clase: "factura", total: 400, anticipo: 400, base: null }), "anticipo");
  assert.equal(claseAlCargar({ clase: "factura", total: 400, anticipo: 400, base: 1300 }), "anticipo");
  // Con el número de una factura, es una factura.
  assert.equal(claseAlCargar({ clase: "factura", total: 400, numero: "001-001-000000123", anticipo: 400 }), "factura");
  // Se carga la compra entera aunque se pague el anticipo: es la factura.
  assert.equal(claseAlCargar({ clase: "factura", total: 1300, anticipo: 400, base: 1300 }), "factura");
  // Sin anticipo aprobado, lo de siempre.
  assert.equal(claseAlCargar({ clase: "factura", total: 400, anticipo: null }), "factura");
  // Lo que alguien eligió a mano se respeta.
  assert.equal(claseAlCargar({ clase: "recibo", total: 400, anticipo: 400 }), "recibo");
});

test("al cambiar el total del documento, la diferencia va al destino de la orden", () => {
  const una = [{ id: 1, obra_rubro_id: 50, monto: 400 }];
  assert.deepEqual(asignacionesAlCambiarElTotal(una, 1300, { obra_rubro_id: 50 }),
    { agregar: [], cambiar: [{ id: 1, monto: 1300 }], sinDestino: false });
  assert.deepEqual(asignacionesAlCambiarElTotal(una, 1300, { obra_actividad_id: 7 }),
    { agregar: [{ obra_actividad_id: 7, monto: 900 }], cambiar: [], sinDestino: false });
  assert.equal(asignacionesAlCambiarElTotal(una, 1300, null).sinDestino, true);
  assert.deepEqual(asignacionesAlCambiarElTotal(una, 400, { obra_rubro_id: 50 }), { agregar: [], cambiar: [], sinDestino: false });
  // Si baja, todo en proporción y sin perder un centavo.
  const dos = [{ id: 1, obra_rubro_id: 50, monto: 300 }, { id: 2, obra_rubro_id: 51, monto: 100 }];
  const r = asignacionesAlCambiarElTotal(dos, 100, null);
  assert.deepEqual(r.cambiar, [{ id: 1, monto: 75 }, { id: 2, monto: 25 }]);
  const tercios = asignacionesAlCambiarElTotal([{ id: 1, monto: 100 }, { id: 2, monto: 100 }, { id: 3, monto: 100 }], 100, null);
  assert.equal(Math.round(tercios.cambiar.reduce((t, x) => t + x.monto, 0) * 100) / 100, 100);
});

test("la fila de la lista dice el anticipo que falta pagar, y a quién le toca", () => {
  const e = enQueEsta({ estado: "comprada", base: 1300, pagado: 400, segun: "control", anticipoPorPagar: { numero: 2, monto: 600 } });
  assert.equal(e.titulo, "Por pagar el anticipo N° 2 y recibir");
  const recibida = enQueEsta({ estado: "recibida", base: 1300, pagado: 400, segun: "control", anticipoPorPagar: { numero: 2, monto: 600 } });
  assert.equal(recibida.titulo, "Por pagar el anticipo N° 2");
  assert.equal(recibida.toca, "compras");
  // Sin anticipo pendiente, lo de siempre.
  assert.equal(enQueEsta({ estado: "comprada", base: 1300, pagado: 400, segun: "control" }).titulo, "Por pagar el saldo y recibir");
});

test("la que tiene un anticipo esperando el visto vuelve a «Por aprobar», y sale de «Aprobadas»", () => {
  const porAprobar = CATEGORIAS.find(c => c.id === "por_aprobar"), aprobadas = CATEGORIAS.find(c => c.id === "aprobadas");
  const quieta = { estado: "comprada" }, espera = { estado: "comprada", espera_visto: "anticipo N° 2 · $600,00" };
  assert.equal(porAprobar.filtra(quieta), false);
  assert.equal(aprobadas.filtra(quieta), true);
  assert.equal(porAprobar.filtra(espera), true);
  assert.equal(aprobadas.filtra(espera), false);
  assert.equal(CATEGORIAS.find(c => c.id === "todas").filtra(espera), true);
});

test("el saldo de una orden con solo el anticipo en el control suma a lo por pagar del proveedor", () => {
  // «También hay anticipos que queda un saldo por pagar así sea en cotización
  // y no factura: debería registrarse por cuenta por pagar».
  const s = { id: 9, estado: "comprada", lead_id: 4, monto: 1300, proveedor: "Taller Los Arupos", factura_id: 30, anticipo_monto: 400 };
  const anticipo = { id: 30, clase: "anticipo", total: 400, razon_social: "Taller Los Arupos", obra_id: 2 };
  const lista = ordenesPorPagarSinDocumento({ solicitudes: [s], facturas: [anticipo], pagos: [{ factura_id: 30, monto: 400 }] });
  assert.equal(lista.length, 1);
  assert.equal(lista[0].monto, 900);
  assert.equal(lista[0].motivo, "anticipo");
  // Cuando el anticipo pasa a ser la factura, la deuda la cuenta la factura: no se suma dos veces.
  const factura = { ...anticipo, clase: "factura", total: 1300, numero_factura: "001-001-000000123" };
  assert.deepEqual(ordenesPorPagarSinDocumento({ solicitudes: [s], facturas: [factura], pagos: [{ factura_id: 30, monto: 400 }] }), []);
});

test("el anticipo que entró al control como «factura», sin número ni RUC, no deja la compra «al día»", () => {
  // Hernán, 8/12/2026, con Proveedores abierto: «no está al día, se agregó el
  // documento y se puso nuevo anticipo, información errónea». El anticipo
  // estaba cargado con la clase «factura»: pagado entero, y del resto nada.
  const s = { id: 9, estado: "comprada", lead_id: 4, monto: 1300, proveedor: "Taller Los Arupos", factura_id: 30, anticipo_monto: 1000 };
  const pagos = [{ factura_id: 30, monto: 400 }];
  const malCargado = { id: 30, clase: "factura", total: 400, razon_social: "Taller Los Arupos", ruc: null, numero_factura: null, obra_id: 2 };
  const lista = ordenesPorPagarSinDocumento({ solicitudes: [s], facturas: [malCargado], pagos });
  assert.equal(lista.length, 1);
  assert.equal(lista[0].monto, 900);
  assert.equal(lista[0].motivo, "a_cuenta");
  assert.match(lista[0].falta, /falta la factura/);
  // Si a ese documento le falta pagar algo, Proveedores ya lo cuenta: no se suma dos veces.
  assert.equal(ordenesPorPagarSinDocumento({ solicitudes: [s], facturas: [{ ...malCargado, total: 500 }], pagos })[0].monto, 800);
  // Una factura de verdad —con número o con la clave del SRI— cierra la compra…
  for (const dato of [{ numero_factura: "001-001-000000123" }, { clave_acceso: "0812202601179000000000120010010000001231234567813" }]) {
    assert.deepEqual(ordenesPorPagarSinDocumento({ solicitudes: [s], facturas: [{ ...malCargado, ...dato }], pagos }), [], JSON.stringify(dato));
  }
  // El RUC solo no (16/12/2026): sigue faltando la factura.
  assert.equal(ordenesPorPagarSinDocumento({ solicitudes: [s], facturas: [{ ...malCargado, ruc: "1790000000001" }], pagos })[0].motivo, "a_cuenta");
  // …y también el recibo de un maestro, que no tiene ni número ni RUC y es el papel final.
  assert.deepEqual(ordenesPorPagarSinDocumento({ solicitudes: [s], facturas: [{ ...malCargado, clase: "recibo" }], pagos }), []);
  assert.equal(esACuenta(malCargado), true);
  assert.equal(esACuenta({ ...malCargado, clase: "recibo" }), false);
  assert.equal(esACuenta({ ...malCargado, clase: "nota_venta" }), false);
});

test("la pantalla usa las cuentas de acá, y la migración crea lo que el código pide", () => {
  const sql = codigoDe("../supabase/migrations/212_anticipos_de_la_orden.sql");
  assert.match(sql, /create table if not exists public\.compras_anticipos/);
  assert.match(sql, /add column if not exists es_factura/);
  for (const estado of [POR_APROBAR, APROBADO, NO_APROBADO]) assert.ok(sql.includes(`'${estado}'`), estado);
  const base = codigoDe("../src/modules/compras/compras.js");
  assert.match(base, /from\("compras_anticipos"\)/);
  assert.match(base, /asignacionesAlCambiarElTotal/);
  assert.match(base, /esACuenta/);
  // El «no» le llega a quien lo pidió: la orden no cambia de estado.
  assert.match(base, /tituloDe\("No se aprobó el", fila, solicitud, \{ conFactura \}\), paraQuien: fila\.pedido_por/);
});

test("en una orden comprada no se pisa el primer anticipo: se pide otro", () => {
  const modal = codigoDe("../src/modules/compras/ModalSolicitud.jsx");
  assert.match(modal, /const elAnticipoYaPaso = estado === "comprada"/);
  assert.match(modal, /const puedeEditarAnticipo = conAnticipo && !congelada && !elAnticipoYaPaso/);
  // Después de cargar la factura se vuelve a leer lo pagado: el total del documento cambió.
  assert.match(modal, /pagadoDeLaCompra\(\{ \.\.\.viva, factura_id: r\.factura\.id \}\)\.then\(setLoPagado/);
});
