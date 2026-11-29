import { test } from "node:test";
import assert from "node:assert/strict";
import { traza, trazaEnTexto, origenEnTexto, partesDeLaTraza, codigosEnLaBusqueda, esLaBuscada, codigoROL } from "../src/lib/trazabilidad.js";
import { armarExpediente } from "../src/lib/armarExpediente.js";

// EL ROL CON SU NÚMERO (Hernán, 28/11/2026: «cada rol debe tener su número...
// semana a semana se generan roles de pago, así se sabe en qué rol está el
// trabajador»). Los del Aeropuerto: el rol N° 1 de octubre y el N° 2 de la
// primera quincena de noviembre.

const rol1 = { id: 2, numero: 1, desde: "2026-10-01", hasta: "2026-10-31" };
const rol2 = { id: 6, numero: 2, desde: "2026-11-01", hasta: "2026-11-15" };

test("el pago de un trabajador dice de qué rol es", () => {
  const t = traza({ tr: 181, leadId: 15, planilla: { numero: 2 }, puerta: "rol", rol: rol1 });
  assert.equal(trazaEnTexto(t), "PR15-TR181 · ROL1 · PL2");
  assert.equal(origenEnTexto(t), "ROL1");
  assert.equal(partesDeLaTraza(t).find(p => p.clave === "rol").titulo, "Viene del rol de pagos N° 1, del 01/10/2026 al 31/10/2026");
  assert.equal(trazaEnTexto(traza({ tr: 281, leadId: 15, planilla: { numero: 2 }, puerta: "rol", rol: rol2 })), "PR15-TR281 · ROL2 · PL2");
});

test("sin saber el rol, sigue diciendo ROL a secas", () => {
  assert.equal(trazaEnTexto(traza({ tr: 90, leadId: 15, puerta: "rol" })), "PR15-TR90 · ROL");
  assert.equal(codigoROL(null), "ROL");
});

test("se busca por rol: «ROL2» trae los pagos de ese rol", () => {
  assert.deepEqual(codigosEnLaBusqueda("rol2"), { rol: 2, resto: "" });
  assert.deepEqual(codigosEnLaBusqueda("ROL 1 tello"), { rol: 1, resto: "tello" });
  // «Rol de pagos» sin número se busca como texto.
  assert.equal(codigosEnLaBusqueda("rol de pagos"), null);
  const de1 = traza({ tr: 181, leadId: 15, puerta: "rol", rol: rol1 });
  const de2 = traza({ tr: 281, leadId: 15, puerta: "rol", rol: rol2 });
  assert.equal(esLaBuscada(de1, { rol: 1 }), true);
  assert.equal(esLaBuscada(de2, { rol: 1 }), false);
  assert.equal(esLaBuscada(traza({ tr: 5, leadId: 15, puerta: "control" }), { rol: 1 }), false);
});

test("el expediente del pago dice su rol, su período y a quién se le pagó", () => {
  const e = armarExpediente({ tr: 181, proyecto: { id: 15, nombre: "Diners Aeropuerto" },
    facturas: [{ id: 300, tr: 181, origen: "rol", clase: "recibo", planilla_id: 2, total: 636.98, razon_social: "ROSADO SUAREZ ROBINSON FERNANDO",
      detalle: "Rol de pagos del 1/10/2026 al 31/10/2026", fecha: "2026-10-30", created_at: "2026-11-05T15:00:00Z" }],
    planillas: [{ id: 2, numero: 2, estado: "abierta" }],
    rolesDePago: [rol1],
    lineasDeRol: [{ rol_id: 2, obra_factura_id: 300, nombre: "ROSADO SUAREZ ROBINSON FERNANDO", cargo: "ALBAÑIL", dias: 22, a_pagar: 636.98,
      pago_fecha: "2026-10-30", pago_forma: "cheque", pago_referencia: "1503" }] });
  assert.equal(e.resumen.find(r => r.label === "Entró").valor, "ROL1 · del 01/10/2026 al 31/10/2026");
  assert.deepEqual(e.bloques.find(b => b.titulo === "Rol de pagos").filas[0],
    ["ROL1", "01/10/2026 al 31/10/2026", "ROSADO SUAREZ ROBINSON FERNANDO", "ALBAÑIL", "22", "30/10/2026", "cheque 1503", "$636,98"]);
});
