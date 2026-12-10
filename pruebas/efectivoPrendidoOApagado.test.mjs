// LA PARTE EN EFECTIVO, PRENDIDA O APAGADA EN CADA PRESUPUESTO.
//
// Hernán, 9/12/2026: «de algún lugar del presupuesto quiero poder prender y
// apagar esta opción del efectivo y factura con IVA, no es una práctica común
// como para verla siempre».
//
// Todos los nombres y los números de acá son inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  usaEfectivo, efectivoApagado, segunElEfectivo, tieneAlgoEnEfectivo, conLaEleccion, parteEnEfectivo,
} from "../src/modules/presupuestos/efectivoYFactura.js";
import { valorDeOpcionales, opcionalesDelDocumento, pagoDeOpcionales } from "../src/modules/presupuestos/opcionales.js";
import { fotoParaElCliente } from "../src/modules/presupuestos/presupuestoParaElCliente.js";
import { fotoParaMandar } from "../api/_presupuestoCompartido.js";
import { readFileSync } from "node:fs";

const fuente = ruta => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");

const CAPS = [{ nombre: "ESTRUCTURA", orden: 1, efectivo_pct: 30 }, { nombre: "ACABADOS", orden: 2 }];
const RUBROS = [
  { id: 1, capitulo: "ESTRUCTURA", descripcion: "Hormigón", unidad: "m3", cantidad: 10, precio_unitario: 600, total: 6000, orden: 1000 },
  { id: 2, capitulo: "ESTRUCTURA", descripcion: "Acero", unidad: "kg", cantidad: 4000, precio_unitario: 1, total: 4000, orden: 2000 },
  { id: 3, capitulo: "ACABADOS", descripcion: "Pintura", unidad: "m2", cantidad: 500, precio_unitario: 10, total: 5000, orden: 3000, en_efectivo: true },
];
const SIN_CAPS = CAPS.map(({ efectivo_pct, ...c }) => c);
const SIN_RUBROS = RUBROS.map(({ en_efectivo, ...r }) => r);
const pre = conEfectivo => ({ id: 7, nombre: "CASA DE PRUEBA", iva_pct: 15, capitulos: CAPS,
  exportacion: { ivaEnRubros: true, ...(conEfectivo === undefined ? {} : { conEfectivo }) } });

test("sin elegir, está prendida solo si el presupuesto ya tiene algo en efectivo", () => {
  // Uno nuevo, sin nada: apagada. Así no se ve en los presupuestos de siempre.
  assert.equal(usaEfectivo({}, SIN_RUBROS, SIN_CAPS), false);
  assert.equal(usaEfectivo({ exportacion: { ivaEnRubros: true } }, [], []), false);
  // Uno que ya la usaba sigue igual: por un capítulo, por un rubro marcado o por el porcentaje de un rubro.
  assert.equal(usaEfectivo({}, SIN_RUBROS, CAPS), true);
  assert.equal(usaEfectivo({}, RUBROS, SIN_CAPS), true);
  assert.equal(usaEfectivo({}, [{ id: 9, capitulo: "X", total: 10, efectivo_pct: 25 }], []), true);
  // Un rubro con 0 % no es tener algo en efectivo: va todo con factura.
  assert.equal(usaEfectivo({}, [{ id: 9, capitulo: "X", total: 10, efectivo_pct: 0 }], []), false);
  // Los capítulos salen del presupuesto si no se dan aparte.
  assert.equal(usaEfectivo({ capitulos: CAPS }, []), true);
  assert.equal(tieneAlgoEnEfectivo(SIN_RUBROS, SIN_CAPS), false);
});

test("lo elegido manda: prendida sin nada todavía, o apagada con los porcentajes puestos", () => {
  assert.equal(usaEfectivo(pre(true), SIN_RUBROS, SIN_CAPS), true);
  assert.equal(usaEfectivo(pre(false), RUBROS, CAPS), false);
  assert.equal(efectivoApagado(pre(false)), true);
  // Sin elegir no está apagada: si tiene algo, cuenta.
  assert.equal(efectivoApagado(pre(undefined)), false);
  assert.equal(efectivoApagado(pre(true)), false);
  assert.equal(efectivoApagado(null), false);
});

test("apagada, todo va con factura; lo guardado no se toca y vuelve al prenderla", () => {
  const capsAntes = JSON.stringify(CAPS), rubrosAntes = JSON.stringify(RUBROS);
  const off = segunElEfectivo(pre(false), RUBROS, CAPS);
  assert.equal(parteEnEfectivo(off.items, off.capitulos).efectivo, 0);
  assert.equal(parteEnEfectivo(off.items, off.capitulos).hay, false);
  assert.equal(off.capitulos.some(c => "efectivo_pct" in c), false);
  assert.equal(off.items.some(i => i.en_efectivo === true || i.efectivo_pct != null), false);
  // Los mismos rubros, con lo demás igual.
  assert.deepEqual(off.items.map(i => [i.id, i.total, i.descripcion]), RUBROS.map(i => [i.id, i.total, i.descripcion]));
  // Lo de la base, intacto.
  assert.equal(JSON.stringify(CAPS), capsAntes);
  assert.equal(JSON.stringify(RUBROS), rubrosAntes);
  // Prendida (o sin elegir): las mismas listas, sin copiar.
  const on = segunElEfectivo(pre(true), RUBROS, CAPS);
  assert.equal(on.items, RUBROS);
  assert.equal(on.capitulos, CAPS);
  assert.equal(segunElEfectivo(pre(undefined), RUBROS, CAPS).items, RUBROS);
  // 30 % de 10.000 y el rubro de 5.000 entero.
  assert.equal(parteEnEfectivo(on.items, on.capitulos).efectivo, 8000);
  // Un rubro sin nada en efectivo es el mismo objeto también apagada.
  assert.equal(off.items[0], RUBROS[0]);
});

test("la elección se guarda con lo demás del presupuesto, sin perder nada", () => {
  assert.deepEqual(conLaEleccion({ ivaEnRubros: true, plantilla: "clasica" }, false), { ivaEnRubros: true, plantilla: "clasica", conEfectivo: false });
  assert.deepEqual(conLaEleccion(null, true), { conEfectivo: true });
  assert.deepEqual(conLaEleccion({ conEfectivo: false }, true), { conEfectivo: true });
});

test("lo que ve el cliente: apagada, la foto es la de siempre, sin las dos partes ni marcas", () => {
  const apagada = fotoParaElCliente({ presupuesto: pre(false), capitulos: CAPS, items: RUBROS, cotizaciones: [], elegidos: {} });
  const sinNada = fotoParaElCliente({ presupuesto: pre(false), capitulos: SIN_CAPS, items: SIN_RUBROS, cotizaciones: [], elegidos: {} });
  assert.deepEqual(Object.keys(apagada.totales), ["subtotal", "honorarios", "honorarios_monto", "iva_pct", "iva", "total"]);
  assert.equal(apagada.totales.total, 17250);
  assert.deepEqual(apagada.totales, sinNada.totales);
  assert.deepEqual(apagada.capitulos, sinNada.capitulos);
  assert.equal("efectivo" in fotoParaMandar(apagada).totales, false);
  // Prendida, las dos partes: 8.000 en efectivo y 7.000 con factura.
  const prendida = fotoParaElCliente({ presupuesto: pre(true), capitulos: CAPS, items: RUBROS, cotizaciones: [], elegidos: {} });
  assert.equal(prendida.totales.efectivo, 8000);
  assert.equal(prendida.totales.total, 8000 + 7000 * 1.15);
});

const CAPS_O = [
  { nombre: "ESTRUCTURA", orden: 1 },
  { nombre: "PISCINA", orden: 2, opcional: true, efectivo_pct: 50 },
];
const ITEMS_O = [
  { id: 1, capitulo: "ESTRUCTURA", total: 1000 },
  { id: 2, capitulo: "PISCINA", total: 800 },
  { id: 3, capitulo: "PISCINA", total: 200, en_efectivo: true },
];

test("los extras opcionales: apagada, lo que costarían va todo con factura", () => {
  const v = valorDeOpcionales(ITEMS_O, CAPS_O, { iva_pct: 15, exportacion: { conEfectivo: false } });
  assert.deepEqual([v.subtotal, v.efectivo, v.iva, v.total, v.pago.hay], [1000, 0, 150, 1150, false]);
  const p = valorDeOpcionales(ITEMS_O, CAPS_O, { iva_pct: 15 });
  // 50 % de 800 y el de 200 entero.
  assert.deepEqual([p.efectivo, p.total], [600, 600 + 400 * 1.15]);
  // En el documento, sin marcas ni columna.
  const o = opcionalesDelDocumento({ items: ITEMS_O.filter(i => i.capitulo === "PISCINA"), capitulos: CAPS_O.filter(c => c.opcional) },
    { iva_pct: 15, exportacion: { conEfectivo: false } }, { ivaEnRubros: true });
  assert.equal(o.pago.hay, false);
  assert.equal(o.tot.total, 1150);
  assert.equal(o.items.some(i => i.en_efectivo === true), false);
  assert.equal(o.capitulos.some(c => "efectivo_pct" in c), false);
  assert.equal(pagoDeOpcionales(ITEMS_O, CAPS_O).hay, true);
});

test("el PDF, el Excel y su vista previa salen todo con factura con la parte apagada", () => {
  const d = fuente("src/modules/presupuestos/documentoPresupuesto.js");
  // Los totales y los dos documentos pasan por la misma puerta, también con los extras.
  assert.match(d, /export function totalesDe[^]*?const c = segunElEfectivo\(presupuesto, items, capitulos\);[^]*?parteEnEfectivo\(c\.items, c\.capitulos\)\.efectivo/);
  assert.equal(d.split("const { items, capitulos, opcionales } = comoSeCuenta(presupuesto, losItems, losCapitulos, losExtras);").length - 1, 2);
  const e = fuente("src/modules/presupuestos/ExportarPresupuesto.jsx");
  assert.match(e, /const apagado = efectivoApagado\(presupuesto\);/);
  assert.match(e, /const todosLosCapitulos = segun\.capitulos, todosLosItems = segun\.items;/);
  // Lo que se guarda al exportar no pisa la elección del presupuesto.
  assert.match(e, /typeof presupuesto\.exportacion\?\.conEfectivo === "boolean" \? \{ conEfectivo: presupuesto\.exportacion\.conEfectivo \} : \{\}/);
});

test("la revisión y activar la obra cuentan igual: apagada, todo con factura y se puede activar", () => {
  const r = fuente("src/modules/presupuestos/RevisarPresupuesto.jsx");
  assert.match(r, /const cuenta = segunElEfectivo\(presupuesto, items, capitulos\);/);
  assert.match(r, /parteEnEfectivo\(cuenta\.items, cuenta\.capitulos\)\.efectivo/);
  const a = fuente("src/modules/controlObra/ActivarObra.jsx");
  assert.match(a, /const comoSeCuenta = segunElEfectivo\(sel, items, sel\?\.capitulos \|\| \[\]\);/);
  assert.match(a, /const enEfectivo = parteEnEfectivo\(comoSeCuenta\.items, comoSeCuenta\.capitulos\);/);
});

test("la pantalla: el interruptor al lado del IVA, y apagada no se ven la casilla ni el botón", () => {
  const m = fuente("src/modules/ModuloPresupuestos.jsx");
  assert.match(m, /const conEfectivo = !!presupuestoActivo && usaEfectivo\(presupuestoActivo, items, capitulosActivos\);/);
  assert.match(m, /const pago = parteEnEfectivo\(losQueSuman\(cuentaEf\.items, cuentaEf\.capitulos\), cuentaEf\.capitulos\);/);
  assert.match(m, /const pagoO = pagoDeOpcionales\(cuentaEf\.items, cuentaEf\.capitulos\);/);
  // Los totales que se guardan se rehacen con lo elegido.
  assert.match(m, /const cuenta=segunElEfectivo\(conCambios,itemsList,caps\);/);
  assert.match(m, /recalcTotales\(itemsRef\.current, \{ exportacion: e \}\);/);
  assert.match(m, /const err = await guardarEleccion\(id, e\);\s*if \(err\) \{ poner\(antes\); setAvisoEfectivo\(/);
  // La casilla del capítulo y el botón del rubro, solo prendida.
  assert.match(m, /\{conEfectivo&&\(puedeEditar&&!bloqueado&&!buscaArmar\?\(\s*<label className="efectivo-del-capitulo"/);
  assert.match(m, /\{conEfectivo&&<button className="rubro-en-efectivo"/);
  // Las dos opciones, arriba, al lado del IVA.
  assert.match(m, /\[\[false,"solo con factura",/);
  assert.match(m, /\[true,"factura y efectivo",/);
  assert.match(m, /· Pago \{selectorDeEfectivo\(\)\}/);
  // La copia de un presupuesto sale igual.
  assert.match(m, /\.\.\.\(typeof pre\.exportacion\.conEfectivo === "boolean" \? \{ conEfectivo: pre\.exportacion\.conEfectivo \} : \{\}\)/);
});
