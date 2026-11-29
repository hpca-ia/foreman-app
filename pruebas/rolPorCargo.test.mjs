import { test } from "node:test";
import assert from "node:assert/strict";
import { claveDeCargo, pagosDelRolSinRubro, destinoDeSiempre, destinosPosibles, nombreDelDestino, filasParaAsignar } from "../src/modules/controlObra/rolPorCargo.js";

// ASIGNAR EL ROL ENTERO, CADA CARGO A SU RUBRO (Hernán, 28/11/2026: a «¿todo el
// rol va a un mismo rubro, o cada cargo va al suyo?» contestó «la segunda»).
// Los casos son los del Aeropuerto.

const rol1 = { numero: 1, desde: "2026-10-01", hasta: "2026-10-31" };
const rol2 = { numero: 2, desde: "2026-11-01", hasta: "2026-11-15" };
const pago = (id, total, rol, extra = {}) => ({ id, tr: 100 + id, origen: "rol", total, fecha: rol === rol1 ? "2026-10-30" : "2026-11-16", razon_social: `Persona ${id}`, _traza: { rol }, ...extra });
const linea = (factura, cargo, nombre, a_pagar) => ({ obra_factura_id: factura, rol_id: 1, cargo, nombre, a_pagar });

const f155 = pago(155, 255.73, rol1), f157 = pago(157, 253.04, rol1), f158 = pago(158, 636.98, rol1), f162 = pago(162, 653.93, rol1);
const f254 = pago(254, 118.93, rol2), f256 = pago(256, 430.04, rol2), f253 = pago(253, 368.81, rol2), f252 = pago(252, 14.1, rol2);
const lineas = [
  linea(155, "ALBAÑIL", "VIVAS MENDOZA", 255.73), linea(157, "Peón", "VIVAS ALVAREZ", 253.04), linea(158, "ALBAÑIL", "TELLO ORTIZ", 636.98),
  linea(162, "CHOFER", "BRAVO GAMEZ", 653.93),
  linea(254, "Albañil", "JARAMILLO CAZAR", 118.93), linea(256, " ALBAÑIL ", "TELLO ORTIZ", 430.04), linea(253, "Peón", "ROSADO SUAREZ", 368.81),
  linea(252, "Oficial de obra", "HOLGER BRAVO", 14.1),
];
const falta = f => ({ factura: f, asignado: 0, falta: f.total });

test("«ALBAÑIL», «Albañil» y « albañil » son el mismo cargo", () => {
  assert.equal(claveDeCargo("ALBAÑIL"), claveDeCargo("Albañil"));
  assert.equal(claveDeCargo(" albañil "), "ALBANIL");
  assert.equal(claveDeCargo("Peón"), "PEON");
  assert.equal(claveDeCargo(""), "SIN CARGO");
});

test("los pagos sin rubro salen por rol, y adentro por cargo", () => {
  const g = pagosDelRolSinRubro({ sinAsignar: [f155, f157, f158, f254, f256, f253, f252].map(falta), lineas });
  assert.deepEqual(g.map(x => [x.clave, x.cuantos, x.total]), [["rol1", 3, 1145.75], ["rol2", 4, 931.88]]);
  assert.deepEqual(g[0].cargos.map(c => [c.nombre, c.pagos, c.monto]), [["Albañil", 2, 892.71], ["Peón", 1, 253.04]]);
  // En el rol 2 los dos «albañil» escritos distinto son uno solo.
  const alb = g[1].cargos.find(c => c.clave === "ALBANIL");
  assert.equal(alb.pagos, 2);
  assert.equal(alb.monto, 548.97);
  assert.deepEqual(alb.trabajadores, ["JARAMILLO CAZAR", "TELLO ORTIZ"]);
  assert.equal(g[1].rol.numero, 2);
});

test("lo que no es del rol no entra; y lo que no cuadra se deja para abrir a mano", () => {
  const deCaja = { id: 9, origen: "caja_chica", total: 50 };
  const varios = pago(300, 500, rol2);
  const sinLinea = pago(301, 80, rol2);
  const parcial = pago(302, 200, rol2);
  const g = pagosDelRolSinRubro({
    sinAsignar: [falta(deCaja), falta(varios), falta(sinLinea), { factura: parcial, asignado: 150, falta: 50 }, falta(f253)],
    lineas: [...lineas, linea(300, "Albañil", "UNO", 300), linea(300, "Peón", "DOS", 200), linea(302, "Peón", "TRES", 200)],
  });
  assert.equal(g.length, 1);
  assert.equal(g[0].cuantos, 4);
  assert.deepEqual(g[0].pagos.map(p => p.factura.id), [253]);
  assert.deepEqual(g[0].aMano.map(x => [x.factura.id, x.porQue]), [
    [300, "cubre a gente de varios cargos (Albañil, Peón)"],
    [301, "no se encontró de qué persona del rol es"],
    [302, "ya tiene una parte asignada"],
  ]);
});

test("se propone lo que se hizo la última vez con ese cargo", () => {
  const asignaciones = [{ factura_id: 162, obra_rubro_id: 1427, monto: 653.93 }, { factura_id: 155, obra_actividad_id: 181, monto: 255.73 },
    // Repartido entre dos destinos: de ahí no se saca ninguna costumbre.
    { factura_id: 157, obra_rubro_id: 5, monto: 100 }, { factura_id: 157, obra_rubro_id: 6, monto: 153.04 }];
  const p = destinoDeSiempre({ facturas: [f155, f157, f158, f162], lineas, asignaciones });
  assert.deepEqual(p, { CHOFER: "rubro:1427", ALBANIL: "actividad:181" });
  // El más nuevo manda.
  const p2 = destinoDeSiempre({ facturas: [f155, f256], lineas, asignaciones: [...asignaciones, { factura_id: 256, obra_rubro_id: 22, monto: 430.04 }] });
  assert.equal(p2.ALBANIL, "rubro:22");
});

test("solo se ofrecen rubros que reciben gasto y agrupaciones sin rubros propios", () => {
  const rubros = [
    { id: 1427, numero: "160", descripcion: "CAMIONETA Y CHOFER DE OBRA", capitulo: "GENERALES", total_base: 100 },
    { id: 1289, numero: "22", descripcion: "VARIOS ALBAÑILERIA", capitulo: "OBRA CIVIL", total_base: 100, actividad_id: 7 },
    { id: 50, numero: "30", descripcion: "QUITADO POR UNA ORDEN", capitulo: "OBRA CIVIL", total_base: 100, anulado_por_oc: 3 },
    { id: 51, numero: "31", descripcion: "OCULTO", capitulo: "OBRA CIVIL", total_base: 100, oculto: true },
  ];
  const actividades = [{ id: 181, nombre: "Salarios Personal Técnico" }, { id: 7, nombre: "Albañilería" }];
  const d = destinosPosibles(rubros, actividades);
  assert.deepEqual(d.map(g => [g.grupo, g.opciones.map(o => o.valor)]), [
    ["GENERALES", ["rubro:1427"]], ["OBRA CIVIL", ["rubro:1289"]], ["Agrupaciones sin rubros", ["actividad:181"]],
  ]);
  assert.equal(nombreDelDestino("rubro:1427", rubros, actividades), "160 CAMIONETA Y CHOFER DE OBRA");
  assert.equal(nombreDelDestino("actividad:181", rubros, actividades), "agrupación Salarios Personal Técnico");
});

test("las filas que quedan: cada pago entero a su rubro, y el cargo sin elegir no se toca", () => {
  const [g] = pagosDelRolSinRubro({ sinAsignar: [f254, f256, f253, f252].map(falta), lineas });
  const r = filasParaAsignar(g, { ALBANIL: "rubro:1289", PEON: "actividad:181", "OFICIAL DE OBRA": "" });
  assert.deepEqual(r.filas, [
    { factura_id: 254, obra_rubro_id: 1289, obra_actividad_id: null, capitulo: null, monto: 118.93 },
    { factura_id: 256, obra_rubro_id: 1289, obra_actividad_id: null, capitulo: null, monto: 430.04 },
    { factura_id: 253, obra_rubro_id: null, obra_actividad_id: 181, capitulo: null, monto: 368.81 },
  ]);
  assert.equal(r.total, 917.78);
  assert.equal(r.quedan, 1);
  assert.deepEqual(filasParaAsignar(g, {}).filas, []);
});
