import test from "node:test";
import assert from "node:assert/strict";
import {
  prestamosDeTodos, saldosNetos, diasEntre, parteDe, DIAS_DE_ALERTA, CENTRAL,
  PRESTAMO_DE_OFICINA_VACIO, prestamoAlFormulario, problemaDelPrestamoDeOficina, filaDelPrestamoDeOficina,
} from "../src/modules/oficina/prestamosInternos.js";
import { prestamosDelProyecto, prestamosDeLaCentral, cuentaDePrestamos } from "../src/modules/controlObra/cuentasDePrestamos.js";

// Proyectos, personas y montos inventados.
const nombres = { 1: "Obra Norte", 2: "Obra Sur" };
const nombreDe = id => nombres[id];
const hoy = "2026-12-13";
const base = { interes: 0, presta_lead_id: null, recibe_lead_id: null, presta_central: false, recibe_central: false, persona: null };
const centralANorte = { ...base, id: 1, fecha: "2026-12-01", monto: 1000, presta_central: true, recibe_lead_id: 1 };
const norteACentral = { ...base, id: 2, fecha: "2026-12-05", monto: 300, presta_lead_id: 1, recibe_central: true };
const personaACentral = { ...base, id: 3, fecha: "2026-08-01", monto: 2000, interes: 50, persona: "Persona Uno", recibe_central: true };
const norteASur = { ...base, id: 4, fecha: "2026-11-01", monto: 500, presta_lead_id: 1, recibe_lead_id: 2 };
const todos = [centralANorte, norteACentral, personaACentral, norteASur];
const ver = (prestamos, devoluciones = []) => prestamosDeTodos({ prestamos, devoluciones, nombreDe, hoy });

test("CADA LADO es la cuenta central, un proyecto o una persona", () => {
  assert.deepEqual(parteDe(personaACentral, "presta", nombreDe), { clave: "persona:persona uno", nombre: "Persona Uno", tipo: "persona" });
  assert.equal(parteDe(personaACentral, "recibe", nombreDe).nombre, CENTRAL);
  assert.equal(parteDe(norteASur, "recibe", nombreDe).clave, "proyecto:2");
});

test("EN NETO: 1.000 para un lado y 300 para el otro son 700", () => {
  const { saldos, deudores, acreedores } = saldosNetos(ver([centralANorte, norteACentral]));
  assert.equal(saldos.length, 1);
  assert.equal(saldos[0].monto, 700);
  assert.equal(saldos[0].deudor.nombre, "Obra Norte");
  assert.equal(saldos[0].acreedor.nombre, CENTRAL);
  assert.equal(saldos[0].cuantos, 2);
  assert.deepEqual([deudores.length, acreedores.length], [1, 1]);
});

test("LOS DÍAS del saldo son los del préstamo que va en ese sentido", () => {
  const viejoAlReves = { ...norteACentral, fecha: "2026-01-01" };
  const [s] = saldosNetos(ver([centralANorte, viejoAlReves])).saldos;
  assert.equal(s.dias, 12, "el viejo ya está descontado");
  assert.equal(s.alerta, false);
});

test("SI SE COMPENSAN del todo no queda saldo, y un préstamo cancelado no cuenta", () => {
  assert.equal(saldosNetos(ver([centralANorte, { ...norteACentral, monto: 1000 }])).saldos.length, 0);
  assert.equal(saldosNetos(ver([norteASur], [{ id: 1, prestamo_id: 4, fecha: "2026-11-10", monto: 500 }])).saldos.length, 0);
});

test("LA MISMA PERSONA escrita de dos maneras es una sola; la central va primero", () => {
  const otra = { ...personaACentral, id: 5, persona: " persona  UNO ", interes: 0, monto: 100 };
  const { saldos, acreedores } = saldosNetos(ver([personaACentral, otra, centralANorte]));
  assert.equal(saldos.find(s => s.acreedor.tipo === "persona").monto, 2150);
  assert.deepEqual(acreedores.map(a => a.tipo), ["central", "persona"]);
});

test("ESTADO Y ANTIGÜEDAD: se cuenta desde el último abono, y a los 91 días avisa", () => {
  const uno = (devs = []) => ver([personaACentral], devs)[0];
  assert.deepEqual([uno().estado, uno().dias, uno().alerta, uno().falta], ["vigente", 134, true, 2050]);
  const abonado = uno([{ id: 2, prestamo_id: 3, fecha: "2026-12-03", monto: 50 }, { id: 1, prestamo_id: 3, fecha: "2026-09-01", monto: 1000 }]);
  assert.deepEqual([abonado.estado, abonado.dias, abonado.alerta, abonado.falta], ["parcial", 10, false, 1000]);
  const cancelado = uno([{ id: 1, prestamo_id: 3, fecha: "2026-09-01", monto: 2050 }]);
  assert.deepEqual([cancelado.estado, cancelado.alerta], ["cancelado", false]);
  // Justo 90 días todavía no es «más de 90».
  const con = fecha => ver([{ ...norteASur, fecha }])[0];
  assert.equal(diasEntre("2026-09-14", hoy), DIAS_DE_ALERTA);
  assert.equal(con("2026-09-14").alerta, false);
  assert.equal(con("2026-09-13").alerta, true);
});

test("EL ORDEN: primero el que lleva más días, y los cancelados al final", () => {
  const lista = ver(todos, [{ id: 1, prestamo_id: 3, fecha: "2026-09-01", monto: 2050 }]);
  assert.deepEqual(lista.map(p => p.id), [4, 1, 2, 3]);
});

test("LA CAJA DEL PROYECTO Y LA CENTRAL leen la misma fila desde su lado", () => {
  const norte = prestamosDelProyecto({ leadId: 1, prestamos: todos, nombreDe });
  const conLaCentral = norte.filter(p => p.conCentral);
  assert.equal(conLaCentral.length, 2);
  assert.ok(conLaCentral.every(p => p.contraparte === "la cuenta central de HCARQ" && !p.conProyecto));
  assert.deepEqual(cuentaDePrestamos(norte), { entra: 1000, sale: 800, debe: 1000, leDeben: 800 });
  const central = prestamosDeLaCentral({ prestamos: todos, nombreDe });
  assert.deepEqual(central.map(p => p.id).sort(), [1, 2, 3]);
  // Lo que Norte le debe a la central es lo que a la central le debe Norte.
  assert.deepEqual(cuentaDePrestamos(central), { entra: 2300, sale: 1000, debe: 2350, leDeben: 1000 });
});

test("EL FORMULARIO DE LA OFICINA: qué falta", () => {
  const f = { ...PRESTAMO_DE_OFICINA_VACIO, fecha: hoy, presta: "persona", recibe: "central", persona: "Persona Uno", monto: "100" };
  const mal = campos => problemaDelPrestamoDeOficina({ ...f, ...campos });
  assert.equal(mal({}), null);
  assert.equal(mal({ presta: "" }), "Falta quién presta.");
  assert.equal(mal({ recibe: "" }), "Falta quién recibe.");
  assert.match(mal({ recibe: "persona" }), /Entre dos personas/);
  assert.equal(mal({ presta: "central" }), "Quien presta y quien recibe son el mismo.");
  assert.equal(mal({ persona: "  " }), "Falta el nombre de la persona.");
  assert.equal(mal({ monto: "0" }), "Falta el monto.");
  assert.match(problemaDelPrestamoDeOficina({ ...f, monto: "10" }, 50), /Ya se devolvieron \$50,00/);
});

test("LA FILA: la cuenta no va del lado de una persona, y guardar sin tocar no cambia nada", () => {
  const fila = filaDelPrestamoDeOficina({ ...PRESTAMO_DE_OFICINA_VACIO, fecha: hoy, presta: "persona", recibe: "central",
    persona: " Persona  Uno ", monto: "100.555", cuenta_salida_id: "7", cuenta_entrada_id: "8" });
  assert.equal(fila.persona, "Persona Uno");
  assert.equal(fila.recibe_central, true); assert.equal(fila.presta_central, false);
  assert.equal(fila.cuenta_salida_id, null); assert.equal(fila.cuenta_entrada_id, 8);
  // Sin persona, un nombre que quedó escrito no se guarda.
  assert.equal(filaDelPrestamoDeOficina({ ...PRESTAMO_DE_OFICINA_VACIO, presta: "proyecto:1", recibe: "central", persona: "Sobra", monto: "1" }).persona, null);
  todos.forEach(p => {
    const otra = filaDelPrestamoDeOficina(prestamoAlFormulario(p));
    Object.keys(base).forEach(k => assert.equal(otra[k], p[k], `${k} del ${p.id}`));
    assert.equal(otra.monto, p.monto); assert.equal(otra.fecha, p.fecha);
  });
});
