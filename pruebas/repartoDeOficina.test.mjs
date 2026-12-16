import test from "node:test";
import assert from "node:assert/strict";
import {
  asientosDelPago, costoDe, sumaDelPct, sumaDelOrigen, origenParaOtroMonto, claveDelOrigen, origenDeLaClave, problemaDeLaDedicacion, problemaDelOrigen,
} from "../src/modules/oficina/repartoDeOficina.js";
import { estadoDeCaja } from "../src/modules/controlObra/cajaDelProyecto.js";
import { prestamosDelProyecto, prestamosDeLaCentral, cuentaDePrestamos } from "../src/modules/controlObra/cuentasDePrestamos.js";

// Proyectos 1, 2 y 3; cuentas 7 y 8. Todo inventado.
const X = 1;
const seis = [{ lead_id: X, pct: 60 }];
const pagar = (origen, dedicacion = seis, monto = 1000) => asientosDelPago([{ monto, dedicacion, origen }]);

test("LA TABLA DEL DISEÑO: lo paga HCARQ → X gasta 600 y le debe 600 a la central", () => {
  const a = pagar([{ cuenta_id: 7, monto: 1000 }]);
  assert.deepEqual(a.fondos, [{ lead_id: X, monto: -600 }]);
  assert.deepEqual(a.prestamos, [{ presta_lead_id: null, recibe_lead_id: X, monto: 600, cuenta_salida_id: 7 }]);
  assert.deepEqual(a.movimientos, [{ cuenta_id: 7, monto: -400 }]);
});

test("LA TABLA DEL DISEÑO: lo paga todo X → X gasta 600 y la central le debe 400", () => {
  const a = pagar([{ lead_id: X, monto: 1000 }]);
  assert.deepEqual(a.fondos, [{ lead_id: X, monto: -600 }]);
  assert.deepEqual(a.prestamos, [{ presta_lead_id: X, recibe_lead_id: null, monto: 400, cuenta_salida_id: null }]);
  assert.deepEqual(a.movimientos, [{ cuenta_id: null, monto: -400 }], "el costo es de la oficina aunque no salió de ninguna cuenta");
});

test("LA TABLA DEL DISEÑO: cada uno paga lo suyo → no hay préstamo", () => {
  const a = pagar([{ lead_id: X, monto: 600 }, { monto: 400 }]);
  assert.deepEqual(a.fondos, [{ lead_id: X, monto: -600 }]);
  assert.deepEqual(a.prestamos, []);
  assert.deepEqual(a.movimientos, [{ cuenta_id: null, monto: -400 }]);
});

test("UN GASTO GENERAL es todo de la oficina: si lo paga un proyecto, es un préstamo entero", () => {
  const a = pagar([{ lead_id: X, monto: 450 }], [], 450);
  assert.deepEqual(a.fondos, []);
  assert.deepEqual(a.prestamos, [{ presta_lead_id: X, recibe_lead_id: null, monto: 450, cuenta_salida_id: null }]);
  assert.deepEqual(pagar([{ cuenta_id: 7, monto: 450 }], [], 450).prestamos, []);
});

test("UN PROYECTO PAGA LO DE OTRO: el préstamo es entre ellos dos, no pasa por la central", () => {
  const a = pagar([{ lead_id: 2, monto: 1000 }], [{ lead_id: X, pct: 100 }]);
  assert.deepEqual(a.prestamos, [{ presta_lead_id: 2, recibe_lead_id: X, monto: 1000, cuenta_salida_id: null }]);
  assert.deepEqual(a.fondos, [{ lead_id: X, monto: -1000 }]);
  assert.deepEqual(a.movimientos, []);
});

test("VARIOS SUELDOS JUNTOS: un solo gasto por proyecto y un solo préstamo por par", () => {
  const a = asientosDelPago([
    { monto: 1000, dedicacion: seis, origen: [{ cuenta_id: 7, monto: 1000 }] },
    { monto: 400, dedicacion: [], origen: [{ lead_id: X, monto: 400 }] },
  ]);
  assert.deepEqual(a.fondos, [{ lead_id: X, monto: -600 }]);
  assert.deepEqual(a.prestamos, [{ presta_lead_id: null, recibe_lead_id: X, monto: 200, cuenta_salida_id: 7 }], "puso 400 de los 600 que le tocaban");
  assert.equal(a.total, 1400);
});

test("DOS CUENTAS: lo que sale de cada una es lo que se dijo", () => {
  const a = pagar([{ cuenta_id: 7, monto: 300 }, { cuenta_id: 8, monto: 700 }]);
  const deCuenta = id => -a.movimientos.filter(m => m.cuenta_id === id).reduce((t, m) => t + m.monto, 0)
    + a.prestamos.filter(p => p.cuenta_salida_id === id).reduce((t, p) => t + p.monto, 0);
  assert.equal(deCuenta(7), 300);
  assert.equal(deCuenta(8), 700);
});

test("LOS CENTAVOS no se pierden ni se inventan", () => {
  const tercios = [1, 2, 3].map(lead_id => ({ lead_id, pct: 33.33 }));
  const c = costoDe(100, tercios);
  assert.deepEqual(c.proyectos.map(p => p.monto), [33.33, 33.33, 33.33]);
  assert.equal(c.oficina, 0.01);
  const justo = costoDe(100.01, [{ lead_id: 1, pct: 50 }, { lead_id: 2, pct: 50 }]);
  assert.equal(justo.oficina, 0, "si los proyectos hacen 100, la oficina no se lleva nada");
  assert.equal(Math.round(justo.proyectos.reduce((t, p) => t + p.monto, 0) * 100), 10001);
});

test("SIEMPRE CIERRA: de cada caja baja justo lo que puso, sea como sea el reparto", () => {
  // Números al azar, pero siempre los mismos.
  let s = 7;
  const azar = k => { s = (s * 1103515245 + 12345) % 2147483648; return s % k; };
  for (let vuelta = 0; vuelta < 400; vuelta++) {
    const partidas = Array.from({ length: 1 + azar(4) }, () => {
      const monto = (1 + azar(300000)) / 100;
      const pcts = [azar(50), azar(50)];
      const dedicacion = pcts.map((pct, i) => ({ lead_id: 1 + i, pct })).filter(d => d.pct);
      const primero = Math.floor(azar(Math.round(monto * 100)) / 2) / 100;
      const lugares = [{ lead_id: 1 }, { lead_id: 2 }, { lead_id: 3 }, { cuenta_id: 7 }, { cuenta_id: 8 }, {}, { otro: "Un proyecto viejo" }];
      const i = azar(7), j = (i + 1 + azar(6)) % 7;
      const origen = [{ ...lugares[i], monto: primero }, { ...lugares[j], monto: Math.round((monto - primero) * 100) / 100 }].filter(o => o.monto > 0);
      return { monto, dedicacion, origen };
    });
    const a = asientosDelPago(partidas);
    const prestamos = a.prestamos.map((p, i) => ({ ...p, id: i + 1, interes: 0, presta_central: p.presta_lead_id === null, recibe_central: p.recibe_lead_id === null }));
    const puso = lead => Math.round(partidas.flatMap(p => p.origen).filter(o => o.otro == null && (o.lead_id || null) === lead).reduce((t, o) => t + o.monto, 0) * 100);
    const deAfuera = Math.round(partidas.flatMap(p => p.origen).filter(o => o.otro != null).reduce((t, o) => t + o.monto, 0) * 100);
    for (const lead of [1, 2, 3]) {
      const caja = estadoDeCaja({ fondos: a.fondos.filter(f => f.lead_id === lead), prestamos: cuentaDePrestamos(prestamosDelProyecto({ leadId: lead, prestamos })) });
      assert.equal(Math.round(caja.saldo * -100) + 0, puso(lead), `la caja ${lead} baja lo que puso`);
    }
    const central = estadoDeCaja({ fondos: a.movimientos, prestamos: cuentaDePrestamos(prestamosDeLaCentral({ prestamos })) });
    assert.equal(Math.round(central.saldo * -100) + 0, puso(null), "la central baja lo que puso");
    const costo = -[...a.fondos, ...a.movimientos].reduce((t, f) => t + f.monto, 0);
    assert.equal(Math.round(costo * 100) + deAfuera, Math.round(partidas.reduce((t, p) => t + p.monto, 0) * 100), "el costo repartido es lo que se pagó, menos lo de «Otro»");
    assert.equal(Math.round(a.afuera.reduce((t, x) => t + x.monto, 0) * 100), deAfuera, "lo de «Otro» queda dicho");
    assert.equal(Math.round(a.total * 100), Math.round(partidas.reduce((t, p) => t + p.monto, 0) * 100), "se paga entero");
    assert.ok(a.prestamos.every(p => p.monto > 0 && p.presta_lead_id !== p.recibe_lead_id));
  }
});

test("«OTRO», FUERA DE FOREMAN: si paga todo, no se anota en ninguna caja ni hay préstamo", () => {
  const a = pagar([{ otro: "  Lo que quedó de un proyecto viejo ", monto: 1000 }]);
  assert.deepEqual(a.fondos, []);
  assert.deepEqual(a.prestamos, []);
  assert.deepEqual(a.movimientos, []);
  assert.deepEqual(a.afuera, [{ texto: "Lo que quedó de un proyecto viejo", monto: 1000 }]);
  assert.equal(a.total, 1000, "se marca pagado entero");
});

test("«OTRO» REPARTIDO con la central: en las cajas va lo demás, con la misma dedicación", () => {
  const a = pagar([{ otro: "Proyecto viejo", monto: 400 }, { cuenta_id: 7, monto: 600 }]);
  assert.deepEqual(a.fondos, [{ lead_id: X, monto: -360 }], "60 % de los 600 que sí se anotan");
  assert.deepEqual(a.prestamos, [{ presta_lead_id: null, recibe_lead_id: X, monto: 360, cuenta_salida_id: 7 }]);
  assert.deepEqual(a.movimientos, [{ cuenta_id: 7, monto: -240 }]);
  assert.deepEqual(a.afuera, [{ texto: "Proyecto viejo", monto: 400 }]);
  assert.equal(a.total, 1000);
  const b = pagar([{ otro: "Proyecto viejo", monto: 400 }, { lead_id: X, monto: 600 }]);
  assert.deepEqual(b.fondos, [{ lead_id: X, monto: -360 }]);
  assert.deepEqual(b.prestamos, [{ presta_lead_id: X, recibe_lead_id: null, monto: 240, cuenta_salida_id: null }], "X puso 600 y le tocaban 360");
});

test("DE DÓNDE SE PAGA: ida y vuelta, y para otro monto en la misma proporción", () => {
  for (const o of [{ lead_id: 12, monto: 5 }, { cuenta_id: 3, monto: 5 }, { monto: 5 }]) {
    assert.deepEqual(origenDeLaClave(claveDelOrigen(o), 5), o);
  }
  assert.equal(claveDelOrigen({ otro: "", monto: 5 }), "otro");
  assert.deepEqual(origenDeLaClave("otro", 5, "  Proyecto   viejo "), { otro: "Proyecto viejo", monto: 5 });
  assert.deepEqual(origenParaOtroMonto([{ otro: "Viejo", monto: 500 }, { monto: 500 }], 1200), [{ otro: "Viejo", monto: 600 }, { monto: 600 }]);
  assert.deepEqual(origenParaOtroMonto([{ lead_id: 1, monto: 1000 }], 1200), [{ lead_id: 1, monto: 1200 }]);
  const r = origenParaOtroMonto([{ lead_id: 1, monto: 600 }, { monto: 400 }], 333.33);
  assert.equal(sumaDelOrigen(r), 333.33);
  assert.equal(r[0].monto, 200);
  assert.deepEqual(origenParaOtroMonto([], 100), []);
});

test("LO QUE FALTA se dice en palabras", () => {
  assert.equal(problemaDeLaDedicacion(seis), null);
  assert.equal(problemaDeLaDedicacion([]), null, "sin proyectos es todo oficina");
  assert.match(problemaDeLaDedicacion([{ lead_id: 1, pct: 70 }, { lead_id: 2, pct: 40 }]), /suman 110 %/);
  assert.match(problemaDeLaDedicacion([{ lead_id: null, pct: 40 }]), /elegir un proyecto/);
  assert.equal(sumaDelPct([{ pct: 33.3 }, { pct: 33.3 }, { pct: 33.4 }]), 100);
  assert.match(problemaDelOrigen([], 100), /de dónde se paga/);
  assert.match(problemaDelOrigen([{ monto: 60 }], 100), /Faltan \$40,00/);
  assert.match(problemaDelOrigen([{ monto: 160 }], 100), /Sobran \$60,00/);
  assert.equal(problemaDelOrigen([{ monto: 60 }, { lead_id: 1, monto: 40 }], 100), null);
  assert.match(problemaDelOrigen([{ otro: "  ", monto: 100 }], 100), /escribir de dónde sale/);
  assert.equal(problemaDelOrigen([{ otro: "Viejo", monto: 40 }, { monto: 60 }], 100), null);
});
