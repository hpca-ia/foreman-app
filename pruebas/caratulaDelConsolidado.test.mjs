import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { caratulaDe, grupoDe, estadoQueSeDice, totalDelPapel, queTraeElMonto, GRUPOS } from "../src/modules/controlObra/caratulaDelConsolidado.js";
import { cuadreDeUnaOrden } from "../src/modules/controlObra/cuadreDeOrdenes.js";
import { mandaEnElControl } from "../src/modules/controlObra/revisionesDeOrden.js";

// El consolidado de las órdenes de cambio. Todo inventado.
const codigoDe = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const pdf = codigoDe("../src/modules/controlObra/pdfOrdenCambio.js");
const panel = codigoDe("../src/modules/controlObra/PanelOrdenesCambio.jsx");
// Solo el consolidado, para no mirar la hoja de una orden sola.
const consolidado = pdf.slice(pdf.indexOf("export async function pdfConsolidado("), pdf.indexOf("numerar(doc, \"Órdenes de cambio\""));

const obra = { honorarios_pct: 10 };
const iva = 15;
const ordenes = [
  { id: 1, numero: 1, codigo: "OC-01", estado: "aprobada" },
  { id: 2, numero: 2, codigo: "OC-02", estado: "enviada" },
  { id: 3, numero: 3, codigo: "OC-03", estado: "borrador" },
  { id: 4, numero: 4, codigo: "OC-04", estado: "aprobada", reemplazada_at: "2027-01-01" },
  { id: 5, numero: 5, codigo: "OC-05", estado: "aprobada", anulada: true },
  { id: 6, numero: 6, codigo: "OC-06", estado: "rechazada" },
  { id: 7, numero: 7, codigo: "OC-07", estado: "aprobada" },
];
const lineasPorOrden = {
  1: [{ tipo: "aumenta", cantidad: 10, precio_unitario: 100 }],                                                   // neto 1000
  2: [{ tipo: "aumenta", cantidad: 1, precio_unitario: 500 }],                                                    // neto 500
  3: [{ tipo: "aumenta", cantidad: 2, precio_unitario: 100 }],                                                    // neto 200
  4: [{ tipo: "aumenta", cantidad: 1, precio_unitario: 9000 }],
  5: [{ tipo: "aumenta", cantidad: 1, precio_unitario: 7000 }],
  6: [{ tipo: "aumenta", cantidad: 1, precio_unitario: 3000 }],
  7: [{ tipo: "aumenta", cantidad: 1, precio_unitario: 100 }, { tipo: "quita", cantidad: 1, precio_unitario: 400 }],   // neto −300
};

test("cada orden va a su grupo: aprobadas, por aprobar, o las que no cuentan", () => {
  assert.deepEqual(ordenes.map(grupoDe), ["aprobadas", "por_aprobar", "por_aprobar", "no_cuentan", "no_cuentan", "no_cuentan", "aprobadas"]);
  // Aprobada es la misma que cuenta la pantalla: ni anulada ni reemplazada.
  ordenes.forEach(o => assert.equal(grupoDe(o) === "aprobadas", mandaEnElControl(o)));
  // Y se dice con las palabras de la pantalla.
  assert.deepEqual(ordenes.map(estadoQueSeDice), ["Aprobada", "Enviada", "Borrador", "Reemplazada", "Anulada", "Rechazada", "Aprobada"]);
  assert.equal(estadoQueSeDice({}), "Borrador");
});

test("el monto de cada orden es el total de su hoja: neto, honorarios e IVA", () => {
  // 1000 de partidas, 10 % de honorarios y 15 % de IVA sobre los dos.
  assert.equal(totalDelPapel({ orden: ordenes[0], lineas: lineasPorOrden[1], obra, iva }), 1265);
  // Sin IVA y sin honorarios es el neto, como antes.
  assert.equal(totalDelPapel({ orden: ordenes[0], lineas: lineasPorOrden[1] }), 1000);
  // Es el mismo número que se espera encontrar en el control.
  const cuadre = cuadreDeUnaOrden({ orden: ordenes[0], lineas: lineasPorOrden[1], rubros: [{ capitulo: "ADICIONALES", total_base: 1150 }, { capitulo: "HONORARIOS", total_base: 115 }], obra, iva });
  assert.equal(cuadre.enControl, 1265);
  assert.equal(cuadre.cuadra, true);
  // Una orden que baja el contrato sigue bajándolo, con sus honorarios.
  assert.equal(totalDelPapel({ orden: ordenes[6], lineas: lineasPorOrden[7], obra, iva }), -379.5);
});

test("la carátula separa las aprobadas de las que no, y cada grupo suma lo suyo", () => {
  const c = caratulaDe({ ordenes, lineasPorOrden, obra, iva });
  assert.deepEqual(c.grupos.map(g => g.clave), ["aprobadas", "por_aprobar", "no_cuentan"]);
  assert.deepEqual(c.grupos.map(g => g.filas.map(f => f.orden.codigo)), [["OC-01", "OC-07"], ["OC-02", "OC-03"], ["OC-04", "OC-05", "OC-06"]]);
  // Aprobadas: 1265 − 379,50. La reemplazada y la anulada, aunque digan «aprobada», no entran.
  assert.equal(c.aprobadas, 885.5);
  assert.equal(c.grupos[0].total, 885.5);
  // Por aprobar: 632,50 + 253.
  assert.equal(c.porAprobar, 885.5);
  // Lo que no cuenta se lista pero no se suma.
  assert.equal(c.grupos[2].total, null);
  assert.equal(c.grupos[2].pie, null);
  assert.equal(c.conHonorarios, true);
  // El total de un grupo es la suma de los montos que se ven en sus renglones.
  c.grupos.filter(g => g.pie).forEach(g =>
    assert.equal(g.total, Math.round(g.filas.reduce((t, f) => t + f.total, 0) * 100) / 100));
});

test("la carátula va en el orden de emisión, y un grupo vacío no sale", () => {
  const c = caratulaDe({ ordenes: [ordenes[6], ordenes[0]], lineasPorOrden, obra, iva });
  assert.deepEqual(c.grupos.map(g => g.clave), ["aprobadas"]);
  assert.deepEqual(c.grupos[0].filas.map(f => f.orden.codigo), ["OC-01", "OC-07"]);
  assert.equal(c.porAprobar, 0);
  assert.deepEqual(caratulaDe().grupos, []);
  assert.equal(caratulaDe().aprobadas, 0);
  assert.deepEqual(GRUPOS.map(g => g.clave), ["aprobadas", "por_aprobar", "no_cuentan"]);
});

test("la línea de abajo dice qué trae el monto, sin nombrar lo que la obra no lleva", () => {
  assert.equal(queTraeElMonto({ conHonorarios: true, iva: 15 }), "El monto de cada orden es el total de su hoja, con honorarios e IVA.");
  assert.equal(queTraeElMonto({ conHonorarios: false, iva: 15 }), "El monto de cada orden es el total de su hoja, con IVA.");
  assert.equal(queTraeElMonto({ conHonorarios: true, iva: 0 }), "El monto de cada orden es el total de su hoja, con honorarios.");
  assert.equal(queTraeElMonto(), "El monto de cada orden es el total de su hoja.");
});

test("el consolidado arma su carátula con esa cuenta y dice el estado de cada orden", () => {
  assert.match(consolidado, /const caratula = caratulaDe\(\{ ordenes, lineasPorOrden, obra, iva \}\)/);
  assert.match(consolidado, /"ESTADO"/);
  assert.match(consolidado, /iva > 0 \? "TOTAL CON IVA" : "TOTAL"/);
  // El total de las aprobadas ya no se saca sumando las partidas solas.
  assert.doesNotMatch(consolidado, /totalVigente/);
  assert.doesNotMatch(consolidado, /subtotalesDe\(lineasPorOrden\[o\.id\] \|\| \[\]\)\.total/);
  // El contrato se dice una vez, en la carátula, con el mismo total.
  assert.match(consolidado, /\["Órdenes de cambio aprobadas", monto\(caratula\.aprobadas\)\]/);
  assert.match(consolidado, /resumenContrato\.base \+ caratula\.aprobadas/);
});

test("la hoja de cada orden, en el consolidado, es la orden sola: sin el cuadro del contrato", () => {
  assert.match(consolidado, /resumenContrato: null,/);
  // Con su IVA y con quién la firmó, igual que el PDF de esa orden.
  assert.match(consolidado, /aprobadores: aprobadores\[o\.id\] \|\| \[\], iva, rubros,/);
  assert.match(consolidado, /reemplazada: ordenes\.find\(x => Number\(x\.id\) === Number\(o\.reemplaza_a\)\) \|\| null/);
  // Y la pantalla le pasa las dos cosas.
  assert.match(panel, /await pdfConsolidado\(\{[\s\S]{0,400}iva: ivaDeLaObra, aprobadores,/);
});

test("el cuadro del contrato de una orden sola no mezcla montos ni la cuenta dos veces", () => {
  // Solo sale si se eligió para esa orden.
  assert.equal((panel.match(/resumenContrato: o\.mostrar_contrato \? resumen : null/g) || []).length, 2);
  // Esta orden entra con el total de su hoja, no con las partidas solas.
  assert.match(pdf, /\["Esta orden", `\$\{hon\.total < 0 \? "− " : ""\}\$\$\{plata\(Math\.abs\(hon\.total\)\)\}`\]/);
  assert.doesNotMatch(pdf, /resumenContrato\.base \+ resumenContrato\.adicionales \+ subtotales\.total/);
  // Y si ya está aprobada, el control ya la tiene: se la saca de las demás.
  assert.match(pdf, /const yaCuenta = mandaEnElControl\(orden\);/);
  assert.match(pdf, /resumenContrato\.adicionales - \(yaCuenta \? hon\.total : 0\)/);
  assert.match(pdf, /yaCuenta \? "Otras órdenes de cambio aprobadas" : "Órdenes de cambio aprobadas"/);
});
