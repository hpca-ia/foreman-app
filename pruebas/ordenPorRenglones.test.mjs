// Una orden cuyos renglones van a varios rubros le resta a cada uno su parte,
// con su IVA, en el control y al aprobar (Hernán, 12/12/2026: «no está
// descontando el valor de la proforma… del rubro»).
import { test } from "node:test";
import assert from "node:assert/strict";
import { ordenesPorRenglones, partesDeLaOrden, papelDelMonto } from "../src/modules/compras/repartoDeLaCompra.js";
import { comprometidoPorGrupo } from "../src/modules/controlObra/calculos.js";
import { presupuestoPorPartes, presupuestoDelDestino } from "../src/modules/compras/presupuestoDelDestino.js";

const rubros = [
  { id: 1, numero: 1, descripcion: "Microcemento", total_base: 2000, actividad_id: 10, capitulo: "ACABADOS" },
  { id: 2, numero: 2, descripcion: "Porcelanato", total_base: 1000, actividad_id: 10, capitulo: "ACABADOS" },
  { id: 3, numero: 3, descripcion: "Pintura", total_base: 500, actividad_id: 11, capitulo: "PINTURA" },
];
const actividades = [{ id: 10, nombre: "Recubrimientos" }, { id: 11, nombre: "Pintura" }];
// La proforma: $1.000 sin IVA, $1.150 con IVA. Dos renglones con rubro y uno sin.
const adjuntos = [{ id: 500, solicitud_id: 50, tipo: "cotizacion", monto: 1150 }];
const renglones = [
  { id: 1, solicitud_id: 50, adjunto_id: 500, monto: 400, obra_rubro_id: 1 },
  { id: 2, solicitud_id: 50, adjunto_id: 500, monto: 300, obra_rubro_id: 2 },
  { id: 3, solicitud_id: 50, adjunto_id: 500, monto: 300 },
];
const orden = { id: 50, estado: "aprobada", obra_rubro_id: 3, obra_actividad_id: 11, factura_id: null, descripcion: "Acabados" };

test("cada renglón le resta a su rubro su parte del monto, con IVA; lo sin rubro va al de la orden", () => {
  const partes = ordenesPorRenglones([orden], adjuntos, renglones, rubros);
  assert.deepEqual(partes.map(p => [p.obra_rubro_id, p._parte.monto]), [[1, 460], [2, 345], [3, 345]]);
  assert.equal(partes[0].obra_actividad_id, 10, "la agrupación es la del rubro del renglón");
  const c = comprometidoPorGrupo(partes, rubros, adjuntos);
  assert.deepEqual(c.porRubro, { 1: 460, 2: 345, 3: 345 });
  assert.equal(c.total, 1150, "la orden entera, ni un centavo más");
  assert.deepEqual(c.porActividad, { a10: 805, a11: 345 });
  assert.equal(new Set(c.detalle.map(d => d.id)).size, 1);
  assert.deepEqual(c.detalle.map(d => d.parte), [0, 1, 2]);
});

test("lo que quien dio el visto dejó fuera no se resta", () => {
  const aprobadoEnParte = { ...orden, monto: 805 }; // 700 sin IVA de 1.000: lo marcado
  const fuera = renglones.map(x => (x.id === 2 ? { ...x, aprobado: false } : x));
  const partes = ordenesPorRenglones([aprobadoEnParte], adjuntos, fuera, rubros);
  assert.deepEqual(partes.map(p => [p.obra_rubro_id, p._parte.monto]), [[1, 460], [3, 345]]);
});

test("sin renglones con rubro, la orden pasa entera, como siempre; las compradas no se parten", () => {
  const sinRubro = renglones.map(x => ({ ...x, obra_rubro_id: null }));
  assert.deepEqual(ordenesPorRenglones([orden], adjuntos, sinRubro, rubros), [orden]);
  const comprada = { ...orden, estado: "comprada" };
  assert.deepEqual(ordenesPorRenglones([comprada], adjuntos, renglones, rubros), [comprada]);
  assert.deepEqual(ordenesPorRenglones([orden], adjuntos, [], rubros), [orden]);
});

test("el papel del monto es el mismo que elige montoDeSolicitud", () => {
  const dos = [...adjuntos, { id: 501, solicitud_id: 50, tipo: "cotizacion", monto: 900 }];
  assert.equal(papelDelMonto(orden, dos).id, 501, "la más barata");
  assert.equal(papelDelMonto({ ...orden, proforma_id: 500 }, dos).id, 500, "la elegida");
  assert.equal(papelDelMonto({ ...orden, monto_estimado: 10 }, []), null);
});

test("al aprobar: cuánto le saca a cada rubro y cuánto le quedaría", () => {
  const partes = partesDeLaOrden(1150, renglones, rubros);
  assert.deepEqual(partes, [{ obra_rubro_id: 1, monto: 460 }, { obra_rubro_id: 2, monto: 345 }, { resto: true, monto: 345 }]);
  const filas = presupuestoPorPartes({ partes, destino: { obra_rubro_id: 3 }, solicitud: { id: 50 }, rubros, actividades,
    facturas: [], asignaciones: [], pagos: [], solicitudes: [], adjuntos, renglones });
  assert.deepEqual(filas.map(f => [f.id, f.disponible, f.estePedido, f.quedaria, f.delResto]),
    [[1, 2000, 460, 1540, false], [2, 1000, 345, 655, false], [3, 500, 345, 155, true]]);
});

test("al aprobar otra orden, la que ya está aprobada pesa en los rubros de sus renglones", () => {
  const otra = { id: 60, estado: "pendiente_aprobacion", obra_rubro_id: 1, monto_estimado: 100 };
  const p = presupuestoDelDestino({ destino: { obra_rubro_id: 1 }, solicitud: otra, rubros, actividades,
    facturas: [], asignaciones: [], pagos: [], solicitudes: [orden, otra], adjuntos, renglones });
  assert.equal(p.principal.comprometido, 460, "solo su parte, no los $1.150");
  assert.equal(p.principal.quedaria, 2000 - 460 - 100);
  const sinRenglones = presupuestoDelDestino({ destino: { obra_rubro_id: 1 }, solicitud: otra, rubros, actividades,
    facturas: [], asignaciones: [], pagos: [], solicitudes: [orden, otra], adjuntos });
  assert.equal(sinRenglones.principal.comprometido, 0, "sin los renglones, la orden entera iba al rubro 3");
});

test("una cotización recién subida ya cuenta: el monto sale de los papeles de la pantalla", () => {
  const nueva = { id: 80, estado: "borrador", obra_rubro_id: 1 };
  const p = presupuestoDelDestino({ destino: { obra_rubro_id: 1 }, solicitud: nueva, rubros, actividades,
    facturas: [], asignaciones: [], pagos: [], solicitudes: [], adjuntos: [{ id: 143, solicitud_id: 80, tipo: "cotizacion", monto: 882 }] });
  assert.equal(p.estePedido, 882);
  assert.equal(p.principal.quedaria, 2000 - 882);
  assert.equal(p.agrupacion.quedaria, 3000 - 882);
});
