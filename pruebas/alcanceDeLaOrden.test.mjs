// EL ALCANCE DE UNA ORDEN DE COMPRA (Hernán, 29/12/2026: «en una orden de
// compra, que se puso un valor sin cotización ni factura, se hizo el pago.
// Quiero modificar el valor para hacer un alcance y posterior a eso subir la
// factura»). Una orden pagada no se edita: se le suma plata, con su visto.
// Todos los nombres y los números son inventados.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ALCANCE, DIFERENCIA, APROBADO, POR_APROBAR, NO_APROBADO, anticiposDeLaOrden, puedeUnAlcance, alcanceNuevo, nombreDe, enCorto,
  paraElTitulo, notaAlPedir, notaAlResolver, paraLaLista, tareasCumplidas, esAbono, diferenciaPorAprobar } from "../src/modules/compras/anticipos.js";
import { enQueEsta } from "../src/modules/compras/enQueEsta.js";
import { porQueNoSeEdita } from "../src/modules/compras/editarAprobada.js";
import { plataDeLaCompra } from "../src/modules/compras/anticipo.js";

const liso = t => String(t).replace(/ | /g, " ");
const codigoDe = r => readFileSync(new URL(r, import.meta.url), "utf8");
const orden = { estado: "comprada" };
const aCuenta = { aCuenta: true, aOficina: 0 };
const fila = (mas = {}) => ({ id: 9, tipo: ALCANCE, numero: null, monto: 300, estado: POR_APROBAR, created_at: "2026-12-29T10:00:00Z", ...mas });
const de = (filas, base, pagado, o = orden) => anticiposDeLaOrden({ orden: o, filas, base, pagado });

test("la orden pagada entera y sin factura: se le puede pedir un alcance, y es uno solo a la vez", () => {
  const sin = de([], 500, 500);
  assert.equal(sin.hay, false);
  assert.deepEqual(sin.alcances, { sumado: 0, porPagar: 0, espera: false });
  assert.equal(puedeUnAlcance({ estado: "comprada", base: 500, documento: aCuenta, anticipos: sin }), true);
  assert.equal(puedeUnAlcance({ estado: "recibida", base: 500, documento: aCuenta, anticipos: sin }), true);

  const espera = de([fila()], 500, 500);
  assert.equal(espera.alcances.espera, true);
  assert.equal(puedeUnAlcance({ estado: "comprada", base: 500, documento: aCuenta, anticipos: espera }), false);
  // Si no se aprobó, se puede pedir otro.
  const negado = de([fila({ estado: NO_APROBADO })], 500, 500);
  assert.equal(puedeUnAlcance({ estado: "comprada", base: 500, documento: aCuenta, anticipos: negado }), true);
});

test("no se ofrece: sin comprar, con la factura en el control, sin documento, con anticipos, con algo en Oficina o sin monto cierto", () => {
  const sin = de([], 500, 500);
  for (const estado of ["borrador", "pendiente_aprobacion", "requiere_info", "aprobada", "anulada"]) {
    assert.equal(puedeUnAlcance({ estado, base: 500, documento: aCuenta, anticipos: sin }), false, estado);
  }
  assert.equal(puedeUnAlcance({ estado: "comprada", base: 500, documento: { aCuenta: false, aOficina: 0 }, anticipos: sin }), false);
  assert.equal(puedeUnAlcance({ estado: "comprada", base: 500, documento: null, anticipos: sin }), false);
  assert.equal(puedeUnAlcance({ estado: "comprada", base: 500, documento: { aCuenta: true, aOficina: 120 }, anticipos: sin }), false);
  assert.equal(puedeUnAlcance({ estado: "comprada", base: null, documento: aCuenta, anticipos: sin }), false);
  assert.equal(puedeUnAlcance({ estado: "comprada", base: 500, documento: aCuenta, anticipos: null }), false);
  // Con anticipos, lo de más va por «Otro anticipo».
  const conAnticipos = de([], 500, 200, { estado: "comprada", anticipo_monto: 200 });
  assert.equal(conAnticipos.hay, true);
  assert.equal(puedeUnAlcance({ estado: "comprada", base: 500, documento: aCuenta, anticipos: conAnticipos }), false);
});

test("lo que se escribe: hace falta un monto, y dice cuánto pasa a valer la orden", () => {
  assert.deepEqual(alcanceNuevo({ escrito: "300", base: 500 }), { monto: 300, antes: 500, despues: 800 });
  assert.deepEqual(alcanceNuevo({ escrito: "120.505", base: 500 }), { monto: 120.51, antes: 500, despues: 620.51 });
  assert.match(alcanceNuevo({ escrito: "", base: 500 }).error, /Escribí de cuánto es el alcance/);
  assert.match(alcanceNuevo({ escrito: "-5", base: 500 }).error, /Escribí de cuánto es el alcance/);
  assert.match(alcanceNuevo({ escrito: "300", base: null }).error, /no tiene un monto cierto/);
});

test("mientras espera el visto no cambia nada de la plata; con el visto, lo pagado cubre primero lo inicial", () => {
  const espera = de([fila()], 500, 500);
  assert.deepEqual(espera.alcances, { sumado: 0, porPagar: 0, espera: true });
  assert.deepEqual(espera.lista.map(a => [a.tipo, a.estado, a.monto, a.falta]), [[ALCANCE, POR_APROBAR, 300, 0]]);
  assert.equal(espera.esperan.length, 1);

  // Con el visto la base ya es lo inicial más el alcance.
  const con = de([fila({ estado: APROBADO })], 800, 500);
  assert.deepEqual(con.alcances, { sumado: 300, porPagar: 300, espera: false });
  assert.deepEqual(con.lista.map(a => [a.tipo, a.pagado, a.falta]), [[ALCANCE, 0, 300]]);
  assert.equal(con.hay, false, "un alcance no vuelve a la orden una orden con anticipos");
  assert.equal(con.porPagar, null);

  const parte = de([fila({ estado: APROBADO })], 800, 620);
  assert.deepEqual(parte.lista.map(a => [a.pagado, a.falta]), [[120, 180]]);
  assert.equal(parte.alcances.porPagar, 180);

  const pagado = de([fila({ estado: APROBADO })], 800, 800);
  assert.deepEqual(pagado.lista.map(a => [a.pagado, a.falta]), [[300, 0]]);
  assert.equal(pagado.alcances.porPagar, 0);
});

test("dos alcances, uno detrás del otro: se pagan en el orden en que se aprobaron", () => {
  const filas = [fila({ id: 9, estado: APROBADO }), fila({ id: 10, monto: 100, estado: APROBADO, created_at: "2026-12-30T10:00:00Z" })];
  const a = de(filas, 900, 850);
  assert.deepEqual(a.lista.map(x => [x.monto, x.pagado, x.falta]), [[300, 300, 0], [100, 50, 50]]);
  assert.deepEqual(a.alcances, { sumado: 400, porPagar: 50, espera: false });
});

test("cómo se llama y qué dicen la tarea y el historial", () => {
  const a = fila({ nota: "Más metros de zócalo" });
  assert.equal(nombreDe(a), "Alcance");
  assert.equal(nombreDe(a, { conFactura: true }), "Alcance");
  assert.equal(esAbono({ ...a, numero: 2 }, true), false);
  assert.equal(liso(enCorto(a)), "alcance · $300,00");
  assert.equal(liso(paraElTitulo(a)), "alcance · $300,00");
  assert.equal(liso(notaAlPedir(a, { aprobado: false, orden: { antes: 500, despues: 800 } })),
    "Se pide el visto para un alcance de $300,00: la orden pasaría de $500,00 a $800,00. Más metros de zócalo");
  assert.equal(liso(notaAlPedir(a, { aprobado: true, orden: { antes: 500, despues: 800 } })),
    "Se aprueba un alcance de $300,00: la orden pasa de $500,00 a $800,00. Más metros de zócalo");
  assert.equal(liso(notaAlResolver({ ...a, nota: "" }, { aprobado: true, orden: { antes: 500, despues: 800 } })),
    "Se aprueba un alcance de $300,00: la orden pasa de $500,00 a $800,00.");
  assert.match(liso(notaAlResolver(a, { aprobado: false, motivo: "Ya estaba en el precio." })), /^No se aprueba\. Alcance: \$300,00\. Ya estaba en el precio\./);
});

test("la lista de órdenes: «Espera el visto», y con el visto le toca a compras pagar el alcance", () => {
  assert.equal(liso(paraLaLista(de([fila()], 500, 500)).esperaVisto), "alcance · $300,00");
  const con = paraLaLista(de([fila({ estado: APROBADO })], 800, 500));
  assert.deepEqual(con, { esperaVisto: "", porPagar: null, alcancePorPagar: 300 });
  const recibida = enQueEsta({ estado: "recibida", base: 800, pagado: 500, marcada: true, segun: "control", alcancePorPagar: 300 });
  assert.equal(recibida.titulo, "Por pagar el alcance");
  assert.equal(recibida.toca, "compras");
  assert.equal(enQueEsta({ estado: "comprada", base: 800, pagado: 500, marcada: true, segun: "control", alcancePorPagar: 300 }).titulo, "Por pagar el alcance y recibir");
  // Pagado, ya no lo dice.
  assert.equal(enQueEsta({ estado: "recibida", base: 800, pagado: 800, marcada: true, segun: "control", alcancePorPagar: 0 }).titulo, "Completa");
  const lista = codigoDe("../src/modules/compras/ModuloCompras.jsx");
  assert.match(lista, /alcancePorPagar: anticiposEnLista\(s\)\.alcancePorPagar/);
  assert.match(lista, /anticiposEnLista\(s\)\.alcancePorPagar > 0\.005 \|\| !!autorizadoEnLista\(s\)\.porPagar\) && meToca\(s\)/);
});

test("la tarea de «Pagar alcance» se cierra cuando el alcance queda pagado, no antes", () => {
  const con = f => de([fila({ estado: APROBADO, tarea_id: 55 })], 800, f);
  assert.deepEqual(tareasCumplidas(con(500), { total: 800, pagado: 500 }), []);
  assert.deepEqual(tareasCumplidas(con(700), { total: 800, pagado: 700 }), []);
  assert.deepEqual(tareasCumplidas(con(800), { total: 800, pagado: 800 }).map(t => t.tarea_id), [55]);
});

test("la factura que llega después se compara contra lo inicial más el alcance", () => {
  const a = de([fila({ estado: APROBADO })], 800, 800);
  assert.ok(!diferenciaPorAprobar({ antes: 800, total: 800, hayAnticipos: a.hay }));
  assert.equal(diferenciaPorAprobar({ antes: 800, total: 830, hayAnticipos: a.hay }), 30);
  // Las diferencias siguen aparte, como antes.
  const conDif = de([fila({ estado: APROBADO }), { id: 11, tipo: DIFERENCIA, monto: 30, estado: POR_APROBAR, created_at: "2026-12-31T10:00:00Z" }], 800, 800);
  assert.deepEqual(conDif.lista.map(x => x.tipo), [ALCANCE, DIFERENCIA]);
});

test("el cartel de la orden que no se edita nombra el alcance", () => {
  assert.match(porQueNoSeEdita({ solicitud: { estado: "comprada", pagado_at: "2026-12-29T10:00:00Z" }, reabre: true }) || "", /por un «Alcance»/);
});

test("los datos: nace esperando, y con el visto crecen la orden y su documento a cuenta; si algo falla, el visto no queda dado", () => {
  const datos = codigoDe("../src/modules/compras/compras.js");
  assert.match(datos, /export async function pedirAlcance\(/);
  assert.match(datos, /tipo: ALCANCE, numero: null, monto, nota: nota \|\| null, estado: POR_APROBAR/);
  assert.match(datos, /if \(aprobar && fila\.tipo === ALCANCE\) \{\s*delAlcance = await aplicarElAlcance\(/);
  // El visto se da solo si seguía esperando, y se deshace si la orden o el documento no cambiaron.
  assert.match(datos, /\.eq\("id", fila\.id\)\.eq\("estado", POR_APROBAR\)\.select\("id"\)/);
  assert.match(datos, /if \(delAlcance\.error\) \{\s*await supabase\.from\("compras_anticipos"\)\.update\(\{\s*estado: POR_APROBAR/);
  assert.match(datos, /if \(!esACuenta\(f\)\) return \{ error: "La factura de esta orden ya está en el control/);
  assert.match(datos, /await cambiarElTotalDelDocumento\(doc, total, destinoDe\(/);
  assert.match(datos, /SIN_246 = "Falta correr la migración 246/);
});

test("la migración 246 solo agrega el tipo, y no cambia ninguna fila", () => {
  const sql = codigoDe("../supabase/migrations/246_alcance_de_la_orden.sql");
  assert.match(sql, /check \(tipo in \('anticipo', 'diferencia', 'alcance'\)\)/);
  const sinComentarios = sql.replace(/--.*$/gm, "");
  assert.doesNotMatch(sinComentarios, /\b(update|delete|insert|drop table|truncate)\b/i);
});

test("la ventana: el botón, quién lo puede pedir y qué lee compras al pagar", () => {
  const cuadro = codigoDe("../src/modules/compras/AnticiposDeLaOrden.jsx");
  assert.match(cuadro, /Alcance: sumarle plata a esta orden/);
  assert.match(cuadro, /apruebo \? "Aprobar el alcance y pasarlo a compras" : "Pedir el visto del alcance"/);
  assert.match(cuadro, /cuando llegue la factura, tiene que ser por esa suma/);
  const ventana = codigoDe("../src/modules/compras/ModalSolicitud.jsx");
  assert.match(ventana, /const puedeAlcance = !!susAnticipos && estado !== "anulada" && \(apruebo \|\| esMia \|\| gestionaCompras\)\s*&& puedeUnAlcance\(/);
  assert.match(ventana, /Falta pagar el <strong>alcance:/);
});

test("la cuenta de la compra con un alcance con visto: lo que se debe es el alcance, y no habla de anticipos", () => {
  const cuenta = plataDeLaCompra({ estado: "comprada", base: 800, de: "acordado", anticipo: null, pagado: 500, segun: "control",
    documento: { clase: "factura", total: 800, aOficina: 0 }, listados: true });
  assert.deepEqual(cuenta.filas.map(f => [f.k, f.valor]), [["compra", 800], ["pagado", 500], ["debe", 300]]);
  assert.deepEqual(cuenta.avisos, []);
  // En la ventana, un alcance no cuenta como «anticipo aprobado» ni tapa el pago autorizado de la factura que llegue después.
  const ventana = codigoDe("../src/modules/compras/ModalSolicitud.jsx");
  assert.match(ventana, /a\.tipo !== DIFERENCIA && a\.tipo !== ALCANCE && a\.estado === APROBADO/);
  assert.match(ventana, /pedirPagoDeLaFactura = conPagoDeLaFactura && !susAnticipos\.lista\.some\(a => a\.tipo !== ALCANCE\)/);
});
