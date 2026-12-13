import test from "node:test";
import assert from "node:assert/strict";
import {
  prestamosDelProyecto, cuentaDePrestamos, movimientosDePrestamos, tituloDelPrestamo, estadoDelPrestamo,
  problemaDelPrestamo, filaDelPrestamo, alFormulario, problemaDeLaDevolucion, personasConocidas, PRESTAMO_VACIO,
} from "../src/modules/controlObra/cuentasDePrestamos.js";
import { estadoDeCaja, porPlanilla } from "../src/modules/controlObra/cajaDelProyecto.js";

// Proyectos inventados: 1 presta, 2 recibe.
const nombres = { 1: "Obra Norte", 2: "Obra Sur", 3: "Obra Este" };
const nombreDe = id => nombres[id];
const entreProyectos = { id: 10, fecha: "2026-11-05", monto: 5000, interes: 0, presta_lead_id: 1, recibe_lead_id: 2, persona: null };
const delDirector = { id: 11, fecha: "2026-11-20", monto: 2000, interes: 100, presta_lead_id: null, recibe_lead_id: 2, persona: "El director" };
const devs = [
  { id: 1, prestamo_id: 10, fecha: "2026-11-25", monto: 1500 },
  { id: 2, prestamo_id: 10, fecha: "2026-11-15", monto: 500 },
];

test("UN PRÉSTAMO ENTRE DOS PROYECTOS es una fila que cada caja lee desde su lado", () => {
  const [norte] = prestamosDelProyecto({ leadId: 1, prestamos: [entreProyectos], devoluciones: devs, nombreDe });
  const [sur] = prestamosDelProyecto({ leadId: 2, prestamos: [entreProyectos], devoluciones: devs, nombreDe });
  assert.equal(norte.presta, true);
  assert.equal(norte.contraparte, "Obra Sur");
  assert.equal(tituloDelPrestamo(norte), "Préstamo a Obra Sur");
  assert.equal(sur.presta, false);
  assert.equal(tituloDelPrestamo(sur), "Préstamo de Obra Norte");
  // Lo mismo desde los dos lados: lo devuelto y lo que falta.
  assert.equal(norte.devuelto, 2000); assert.equal(sur.devuelto, 2000);
  assert.equal(norte.falta, 3000); assert.equal(sur.falta, 3000);
  assert.equal(estadoDelPrestamo(norte), "Falta que devuelva $3.000,00");
  assert.equal(estadoDelPrestamo(sur), "Falta devolver $3.000,00");
  // Las devoluciones, de la más vieja a la más nueva.
  assert.deepEqual(sur.devoluciones.map(d => d.id), [2, 1]);
  // Un tercero no lo ve.
  assert.equal(prestamosDelProyecto({ leadId: 3, prestamos: [entreProyectos], devoluciones: devs, nombreDe }).length, 0);
});

test("CON UNA PERSONA, el nombre escrito a mano; el interés acordado se suma a lo que falta", () => {
  const [p] = prestamosDelProyecto({ leadId: 2, prestamos: [delDirector], devoluciones: [], nombreDe });
  assert.equal(p.conProyecto, false);
  assert.equal(tituloDelPrestamo(p), "Préstamo de El director");
  assert.equal(p.total, 2100);
  assert.equal(p.falta, 2100);
});

test("DEVUELTO del todo queda saldado y va al final de la lista", () => {
  const saldado = { ...entreProyectos, id: 12, fecha: "2026-12-01", monto: 300 };
  const vistos = prestamosDelProyecto({ leadId: 2, prestamos: [saldado, entreProyectos],
    devoluciones: [...devs, { id: 3, prestamo_id: 12, fecha: "2026-12-02", monto: 300 }], nombreDe });
  assert.deepEqual(vistos.map(p => p.id), [10, 12]);
  assert.equal(vistos[1].saldado, true);
  assert.equal(estadoDelPrestamo(vistos[1]), "Devuelto");
});

test("LA CAJA DEL QUE RECIBE: entra la plata, sale lo devuelto, y lo que debe se resta de lo libre", () => {
  const vistos = prestamosDelProyecto({ leadId: 2, prestamos: [entreProyectos, delDirector], devoluciones: devs, nombreDe });
  const cuenta = cuentaDePrestamos(vistos);
  assert.deepEqual(cuenta, { entra: 7000, sale: 2000, debe: 5100, leDeben: 0 });
  const caja = estadoDeCaja({ fondos: [{ monto: 10000 }], facturas: [{ id: 1, total: 12000 }],
    pagos: [{ factura_id: 1, monto: 9000 }], prestamos: cuenta });
  // 10.000 del cliente + 7.000 prestados − 2.000 devueltos − 9.000 pagados.
  assert.equal(caja.saldo, 6000);
  assert.equal(caja.porPagar, 3000);
  // Lo libre descuenta proveedores Y préstamos por devolver (Hernán, 4/12/2026).
  assert.equal(caja.libre, 6000 - 3000 - 5100);
  assert.equal(caja.debe, 5100);
});

test("LA CAJA DEL QUE PRESTA: sale la plata, y lo que le deben no se suma hasta que vuelva", () => {
  const vistos = prestamosDelProyecto({ leadId: 1, prestamos: [entreProyectos], devoluciones: devs, nombreDe });
  const cuenta = cuentaDePrestamos(vistos);
  assert.deepEqual(cuenta, { entra: 2000, sale: 5000, debe: 0, leDeben: 3000 });
  const caja = estadoDeCaja({ fondos: [{ monto: 20000 }], facturas: [], pagos: [], prestamos: cuenta });
  assert.equal(caja.saldo, 17000);
  assert.equal(caja.libre, 17000, "lo que le deben no es plata disponible");
  assert.equal(caja.leDeben, 3000);
});

test("SIN PRÉSTAMOS la caja da lo mismo que antes", () => {
  const sin = estadoDeCaja({ fondos: [{ monto: 30000 }], facturas: [{ id: 1, total: 20000 }], pagos: [{ factura_id: 1, monto: 5000 }] });
  const conVacio = estadoDeCaja({ fondos: [{ monto: 30000 }], facturas: [{ id: 1, total: 20000 }], pagos: [{ factura_id: 1, monto: 5000 }],
    prestamos: cuentaDePrestamos([]) });
  assert.equal(sin.saldo, 25000); assert.equal(sin.libre, 10000);
  assert.equal(conVacio.saldo, sin.saldo); assert.equal(conVacio.libre, sin.libre);
});

test("EL CORTE POR PLANILLA cuenta la plata de los préstamos en su fecha", () => {
  const vistos = prestamosDelProyecto({ leadId: 2, prestamos: [entreProyectos], devoluciones: devs, nombreDe });
  const movs = movimientosDePrestamos(vistos);
  assert.deepEqual(movs.map(m => [m.fecha, m.monto]), [["2026-11-05", 5000], ["2026-11-15", -500], ["2026-11-25", -1500]]);
  const filas = porPlanilla({
    planillas: [{ id: 1, numero: 1, fecha_hasta: "2026-11-10" }, { id: 2, numero: 2, fecha_hasta: "2026-11-30" }],
    facturas: [], fondos: [{ fecha: "2026-11-01", monto: 1000 }, ...movs], pagos: [],
  });
  assert.equal(filas[0].recibido, 6000);
  assert.equal(filas[1].recibido, 4000);
  // Desde el que presta, al revés.
  const delNorte = movimientosDePrestamos(prestamosDelProyecto({ leadId: 1, prestamos: [entreProyectos], devoluciones: devs, nombreDe }));
  assert.deepEqual(delNorte.map(m => m.monto), [-5000, 500, 1500]);
});

test("EL FORMULARIO: qué falta, y la fila que se guarda desde cada lado", () => {
  const f = { ...PRESTAMO_VACIO, monto: "5000", otro_lead_id: "1", fecha: "2026-11-05" };
  assert.equal(problemaDelPrestamo({ ...f, monto: "" }, 2), "Falta el monto.");
  assert.equal(problemaDelPrestamo({ ...f, otro_lead_id: "" }, 2), "Falta de qué proyecto vino.");
  assert.equal(problemaDelPrestamo({ ...f, otro_lead_id: "", lado: "presta" }, 2), "Falta a qué proyecto se le prestó.");
  assert.equal(problemaDelPrestamo({ ...f, otro_lead_id: "2" }, 2), "Un proyecto no se puede prestar a sí mismo.");
  assert.equal(problemaDelPrestamo({ ...f, con: "persona", persona: "  " }, 2), "Falta quién prestó.");
  assert.equal(problemaDelPrestamo(f, 2), null);
  // Corregirlo por debajo de lo ya devuelto no se puede.
  assert.match(problemaDelPrestamo({ ...f, monto: "1000" }, 2, 2000), /Ya se devolvieron \$2\.000,00/);

  assert.deepEqual(filaDelPrestamo(f, 2), { fecha: "2026-11-05", monto: 5000, interes: 0, presta_lead_id: 1, recibe_lead_id: 2,
    presta_central: false, recibe_central: false, persona: null, concepto: null, forma_pago: "transferencia", documento: null,
    archivo_url: null, archivo_nombre: null });
  const aPersona = filaDelPrestamo({ ...f, lado: "presta", con: "persona", persona: " Un socio ", interes: "150" }, 1);
  assert.equal(aPersona.presta_lead_id, 1); assert.equal(aPersona.recibe_lead_id, null);
  assert.equal(aPersona.persona, "Un socio"); assert.equal(aPersona.interes, 150);
});

test("CORREGIR desde la otra caja abre el formulario desde ese lado", () => {
  const [sur] = prestamosDelProyecto({ leadId: 2, prestamos: [entreProyectos], devoluciones: [], nombreDe });
  const [norte] = prestamosDelProyecto({ leadId: 1, prestamos: [entreProyectos], devoluciones: [], nombreDe });
  assert.equal(alFormulario(sur).lado, "recibe"); assert.equal(alFormulario(sur).otro_lead_id, "1");
  assert.equal(alFormulario(norte).lado, "presta"); assert.equal(alFormulario(norte).otro_lead_id, "2");
  // Y guardar sin tocar nada deja la misma fila.
  const fila = filaDelPrestamo(alFormulario(norte), 1);
  assert.equal(fila.presta_lead_id, 1); assert.equal(fila.recibe_lead_id, 2); assert.equal(fila.monto, 5000);
});

test("UNA DEVOLUCIÓN no puede pasar de lo que falta; al corregirla, lo suyo cuenta", () => {
  const [sur] = prestamosDelProyecto({ leadId: 2, prestamos: [entreProyectos], devoluciones: devs, nombreDe });
  assert.equal(problemaDeLaDevolucion(sur, { monto: "0" }), "Falta el monto.");
  assert.equal(problemaDeLaDevolucion(sur, { monto: "3000" }), null);
  assert.match(problemaDeLaDevolucion(sur, { monto: "3000.50" }), /Falta devolver \$3\.000,00/);
  assert.equal(problemaDeLaDevolucion(sur, { id: 1, monto: "4500" }), null, "3.000 que faltan + 1.500 de esta misma");
});

test("LOS NOMBRES YA USADOS, sin repetir la misma persona escrita de dos maneras", () => {
  assert.deepEqual(personasConocidas([{ persona: "El director" }, { persona: "el  director" }, { persona: "Un socio" }, { persona: null }]),
    ["El director", "Un socio"]);
});

test("CON LA CUENTA CENTRAL no hace falta nombre, y al pasar a otro proyecto deja de ser con ella", () => {
  const f = { ...PRESTAMO_VACIO, con: "central", monto: "800", fecha: "2026-12-10" };
  assert.equal(problemaDelPrestamo(f, 2), null);
  const recibe = filaDelPrestamo(f, 2);
  assert.deepEqual([recibe.presta_central, recibe.recibe_central, recibe.presta_lead_id, recibe.recibe_lead_id, recibe.persona], [true, false, null, 2, null]);
  const presta = filaDelPrestamo({ ...f, lado: "presta" }, 2);
  assert.deepEqual([presta.presta_central, presta.recibe_central, presta.presta_lead_id, presta.recibe_lead_id], [false, true, 2, null]);
  const [visto] = prestamosDelProyecto({ leadId: 2, prestamos: [{ id: 20, ...recibe }], devoluciones: [], nombreDe });
  assert.equal(tituloDelPrestamo(visto), "Préstamo de la cuenta central de HCARQ");
  assert.equal(alFormulario(visto).con, "central");
  const aOtro = filaDelPrestamo({ ...alFormulario(visto), con: "proyecto", otro_lead_id: "3" }, 2);
  assert.deepEqual([aOtro.presta_central, aOtro.presta_lead_id], [false, 3]);
});
