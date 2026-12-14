import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CLASES_CENTRAL, MOVIMIENTO_VACIO, filaDelMovimiento, problemaDelMovimiento, problemaDeLaCuenta, filaDeLaCuenta, nombreDeLaCuenta,
} from "../src/modules/oficina/cuentaCentral.js";
import { estadoDeCaja } from "../src/modules/controlObra/cajaDelProyecto.js";
import { prestamosDeLaCentral, cuentaDePrestamos } from "../src/modules/controlObra/cuentasDePrestamos.js";

const leer = ruta => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");

test("EL SIGNO lo pone la clase, no quien escribe", () => {
  const f = { ...MOVIMIENTO_VACIO, fecha: "2026-12-13", monto: "250" };
  assert.equal(filaDelMovimiento({ ...f, clase: "salida" }).monto, -250);
  assert.equal(filaDelMovimiento({ ...f, clase: "salida", monto: "-250" }).monto, -250);
  CLASES_CENTRAL.filter(c => c.entra).forEach(c => assert.equal(filaDelMovimiento({ ...f, clase: c.id }).monto, 250));
  assert.equal(filaDelMovimiento({ ...f, clase: "aporte" }).concepto, "Aporte", "sin concepto va el nombre de la clase");
  assert.equal(problemaDelMovimiento({ ...f, monto: "" }), "Falta el monto.");
});

test("DE LA CUENTA BANCARIA van solo los últimos 4 números", () => {
  assert.equal(problemaDeLaCuenta({ banco: "", ultimos4: "1234" }), "Falta el banco.");
  assert.match(problemaDeLaCuenta({ banco: "Banco Inventado", ultimos4: "1234567890" }), /solo los últimos 4/);
  assert.match(problemaDeLaCuenta({ banco: "Banco Inventado", ultimos4: "12" }), /solo los últimos 4/);
  assert.equal(problemaDeLaCuenta({ banco: "Banco Inventado", ultimos4: "" }), null);
  const c = filaDeLaCuenta({ banco: " Banco  Inventado ", nombre: "corriente", ultimos4: "1234" });
  assert.equal(nombreDeLaCuenta(c), "Banco Inventado · corriente ··1234");
  // Y la base tampoco acepta más.
  assert.match(leer("supabase/migrations/219_oficina_cuentas_y_prestamos.sql"), /ultimos4 ~ '\^\[0-9\]\{4\}\$'/);
});

test("LO QUE QUEDA EN LA CENTRAL: lo recibido en préstamo se resta de lo libre, lo prestado no se cuenta", () => {
  const prestamos = [
    { id: 1, fecha: "2026-12-01", monto: 1000, recibe_central: true, persona: "Persona Uno" },
    { id: 2, fecha: "2026-12-02", monto: 400, presta_central: true, recibe_lead_id: 1 },
  ];
  const caja = estadoDeCaja({ fondos: [{ monto: 5000 }, { monto: -600 }], facturas: [], pagos: [],
    prestamos: cuentaDePrestamos(prestamosDeLaCentral({ prestamos, devoluciones: [{ id: 1, prestamo_id: 1, fecha: "2026-12-05", monto: 200 }] })) });
  assert.equal(caja.saldo, 5000 - 600 + 1000 - 400 - 200);
  assert.equal(caja.debe, 800);
  assert.equal(caja.leDeben, 400);
  assert.equal(caja.libre, 4000);
});

test("LA OFICINA nace abierta solo para Admin (y el Director, por código)", () => {
  const permisos = leer("src/lib/permisos.js");
  const deAdmin = permisos.slice(permisos.indexOf("  assistant: {"), permisos.indexOf("  gerente: {"));
  assert.match(deAdmin, /"oficina\.ver": true/);
  assert.equal(permisos.split('"oficina.ver": true').length - 1, 1, "ningún otro cargo");
  assert.match(leer("src/App.jsx"), /puede\("oficina\.ver"\) && vista === "oficina"/);
  assert.match(leer("src/components/Sidebar.jsx"), /puede\("oficina\.ver"\) && item\("oficina"/);
});
