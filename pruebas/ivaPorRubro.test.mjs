import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { ivaPorRubro, ivaEnRubros } from "../src/modules/presupuestos/ivaPorRubro.js";
import { totalesPresupuesto } from "../src/modules/presupuestos/honorarios.js";
import { conIvaCuadrado } from "../src/modules/controlObra/cuadrarConElPapel.js";
import { subtotalesPorEtapa } from "../src/modules/presupuestos/etapas.js";

// Rubros inventados. Los tres de $10,03 son el caso que no cuadra solo: cada
// uno redondea su IVA a $1,50 y entre todos falta un centavo.
const rubros = [
  { id: 11, capitulo: "PRELIMINARES", descripcion: "Replanteo", total: 10.03 },
  { id: 12, capitulo: "PRELIMINARES", descripcion: "Limpieza", total: 10.03 },
  { id: 13, capitulo: "ESTRUCTURA", descripcion: "Hormigón", total: 200 },
  { id: 14, capitulo: "ESTRUCTURA", descripcion: "Curado", total: 10.03, extra: true },
];
const p15 = { iva_pct: 15 };
const suma = (l, k) => Math.round(l.reduce((s, x) => s + x[k], 0) * 100) / 100;

test("cada rubro lleva su IVA y su total con IVA, con la tasa del presupuesto", () => {
  const iva = ivaPorRubro([{ id: 1, total: 100 }, { id: 2, total: 250.5 }], p15);
  assert.equal(iva.tasa, 15);
  assert.deepEqual(iva.de({ id: 1, total: 100 }), { iva: 15, conIva: 115 });
  assert.deepEqual(iva.de({ id: 2, total: 250.5 }), { iva: 37.58, conIva: 288.08 });
});

test("LAS COLUMNAS SUMAN LO DEL PIE: el centavo que falta va al rubro más grande", () => {
  const iva = ivaPorRubro(rubros, p15);
  const pie = totalesPresupuesto(230.09, p15);
  const filas = rubros.map(r => iva.de(r));
  // Renglón por renglón, redondeando, el IVA sumaría $34,50; el pie dice $34,51.
  assert.equal(pie.iva, 34.51);
  assert.equal(suma(filas, "iva"), pie.iva);
  assert.equal(suma(filas, "conIva"), pie.total);
  assert.equal(iva.iva, pie.iva);
  assert.equal(iva.conIva, pie.total);
  // Los chicos quedan como salen de la cuenta; el centavo lo lleva el de $200.
  assert.deepEqual(filas.map(f => f.iva), [1.5, 1.5, 30.01, 1.5]);
  // Y en cada renglón, total + IVA = total con IVA.
  rubros.forEach((r, k) => assert.equal(Math.round((r.total + filas[k].iva) * 100) / 100, filas[k].conIva));
});

test("es el mismo número con el que el rubro entra a la obra", () => {
  const iva = ivaPorRubro(rubros, p15);
  const { totales } = conIvaCuadrado(rubros.map(r => r.total), 15, totalesPresupuesto(230.09, p15).total);
  assert.deepEqual(rubros.map(r => iva.de(r).conIva), totales);
});

test("el orden en que llegan los rubros no cambia a cuál le toca el centavo", () => {
  const iguales = [{ id: 3, total: 10.03 }, { id: 1, total: 10.03 }, { id: 2, total: 10.03 }];
  const a = ivaPorRubro(iguales, p15);
  const b = ivaPorRubro([...iguales].reverse(), p15);
  for (const r of iguales) assert.deepEqual(a.de(r), b.de(r));
  // Con los tres iguales, le toca al de id más bajo.
  assert.deepEqual(a.de({ id: 1 }), { iva: 1.51, conIva: 11.54 });
  assert.deepEqual(a.de({ id: 2 }), { iva: 1.5, conIva: 11.53 });
});

test("un capítulo, lo pedido y sus extras: cada grupo con lo suyo", () => {
  const iva = ivaPorRubro(rubros, p15);
  const estructura = rubros.filter(r => r.capitulo === "ESTRUCTURA");
  assert.deepEqual(iva.suma(estructura), { total: 210.03, iva: 31.51, conIva: 241.54 });
  assert.deepEqual(iva.suma(estructura.filter(r => !r.extra)), { total: 200, iva: 30.01, conIva: 230.01 });
  assert.deepEqual(iva.suma(estructura.filter(r => r.extra)), { total: 10.03, iva: 1.5, conIva: 11.53 });
  assert.deepEqual(iva.suma([]), { total: 0, iva: 0, conIva: 0 });
});

// CON EL IVA EN CADA RUBRO, TODO TOTAL VA CON IVA Y AL PIE NO SE SUMA NADA
// (Hernán, 7/12/2026: «si escojo que el IVA se sume en cada rubro, los valores
// totales y de resumen deben tener IVA... no la suma al final»).
test("los honorarios del pie llevan su IVA: rubros con IVA más honorarios con IVA es el total, sin sumar nada al final", () => {
  const conHonorarios = { iva_pct: 15, honorarios: [{ nombre: "Honorarios de administración", tipo: "pct", valor: 10 }] };
  const iva = ivaPorRubro(rubros, conHonorarios);
  const pie = totalesPresupuesto(230.09, conHonorarios);
  assert.equal(iva.iva, 34.51);                       // el de los rubros
  assert.equal(iva.conIva, 264.6);                    // los rubros, con su IVA
  assert.equal(pie.iva, 37.97);                       // rubros más honorarios
  // Lo que el pie tiene de más es el IVA de los honorarios ($23,01 al 15 %):
  // va con ellos, y así las líneas del pie suman el total de siempre.
  assert.deepEqual(iva.honorarios.map(h => [h.nombre, h.monto, h.iva, h.conIva]), [["Honorarios de administración", 23.01, 3.46, 26.47]]);
  assert.equal(iva.honorariosConIva, 26.47);
  assert.equal(iva.total, pie.total);
  assert.equal(Math.round((iva.conIva + iva.honorariosConIva) * 100) / 100, pie.total);
});

test("con varios honorarios, cada uno lleva su IVA y los centavos van al más grande", () => {
  const varios = { iva_pct: 15, honorarios: [
    { nombre: "Uno", tipo: "monto", valor: 10.03 }, { nombre: "Dos", tipo: "monto", valor: 50.1 }, { nombre: "Tres", tipo: "monto", valor: 10.03 }] };
  const iva = ivaPorRubro(rubros, varios);
  const pie = totalesPresupuesto(230.09, varios);
  // Redondeando cada uno, el IVA de los tres sumaría $10,52; al pie le faltaría
  // un centavo para llegar a su total. Lo lleva el de $50,10.
  assert.deepEqual(iva.honorarios.map(h => h.iva), [1.5, 7.53, 1.5]);
  iva.honorarios.forEach(h => assert.equal(Math.round((h.monto + h.iva) * 100) / 100, h.conIva));
  assert.equal(Math.round((iva.conIva + iva.honorariosConIva) * 100) / 100, pie.total);
  assert.equal(iva.total, pie.total);
});

test("sin honorarios, los rubros con IVA ya son el total", () => {
  const iva = ivaPorRubro(rubros, p15);
  assert.deepEqual(iva.honorarios, []);
  assert.equal(iva.honorariosConIva, 0);
  assert.equal(iva.total, iva.conIva);
  assert.equal(iva.total, totalesPresupuesto(230.09, p15).total);
  // Un honorario en porcentaje guardado a la manera vieja (`honorarios_pct`) también cuenta.
  const viejo = ivaPorRubro(rubros, { iva_pct: 15, honorarios_pct: 10 });
  assert.equal(viejo.honorariosConIva, 26.47);
  assert.equal(viejo.total, 291.07);
});

test("las etapas, con el IVA en cada rubro, suman los rubros con IVA", () => {
  const porEtapas = rubros.map((r, k) => ({ ...r, etapa: k < 2 ? "Etapa 1" : "Etapa 2" }));
  const iva = ivaPorRubro(porEtapas, p15);
  const sinIva = subtotalesPorEtapa(porEtapas);
  const conIva = subtotalesPorEtapa(porEtapas, i => iva.de(i).conIva);
  assert.deepEqual(sinIva.map(e => [e.etapa, e.total]), [["Etapa 1", 20.06], ["Etapa 2", 210.03]]);
  assert.deepEqual(conIva.map(e => [e.etapa, e.rubros, e.total]), [["Etapa 1", 2, 23.06], ["Etapa 2", 2, 241.54]]);
  assert.equal(suma(conIva, "total"), iva.conIva);
});

test("con tasa cero no hay nada que sumar", () => {
  const iva = ivaPorRubro(rubros, { iva_pct: 0 });
  assert.deepEqual(iva.de(rubros[2]), { iva: 0, conIva: 200 });
  assert.equal(iva.iva, 0);
});

test("un rubro que el presupuesto no conoce no inventa IVA", () => {
  const iva = ivaPorRubro(rubros, p15);
  assert.deepEqual(iva.de({ id: 999, total: 50 }), { iva: 0, conIva: 50 });
});

test("al final o en cada rubro: lo dice lo que eligió el presupuesto, y por defecto va al final", () => {
  assert.equal(ivaEnRubros({ exportacion: { ivaEnRubros: true } }), true);
  assert.equal(ivaEnRubros({ exportacion: { conIva: true } }), false);
  assert.equal(ivaEnRubros({}), false);
  assert.equal(ivaEnRubros(null), false);
});


test("el selector del IVA está arriba, junto al total, y también al pie: es el mismo", () => {
  const pantalla = readFileSync(new URL("../src/modules/ModuloPresupuestos.jsx", import.meta.url), "utf8");
  // Escrito una sola vez…
  assert.equal(pantalla.split('className="donde-va-el-iva"').length - 1, 1);
  // …y puesto en los dos lugares: al lado del total de arriba y al lado del % del pie.
  assert.match(pantalla, /Total: \$\{fmt\(presupuestoActivo\.total\)\}<\/>\}<\/span>[\s\S]{0,400}selectorDeIva\("arriba"\)/);
  assert.match(pantalla, /<span style=\{\{fontSize:11\}\}>%<\/span>[\s\S]{0,400}selectorDeIva\("pie"\)/);
});

// Lo que se ve: con el IVA en cada rubro, ningún total de la pantalla ni del
// documento queda sin IVA, y la línea del IVA no vuelve a sumarse al final.
test("la pantalla, con el IVA en cada rubro: capítulo, hoja, resumen y pie con IVA, y al pie no se suma", () => {
  const pantalla = readFileSync(new URL("../src/modules/ModuloPresupuestos.jsx", import.meta.url), "utf8");
  // El capítulo dice un solo total: sin IVA solo cuando el IVA va al final.
  assert.match(pantalla, /\{capTotal>0&&!ivaRubros&&<span[^\n]*\$\{fmt\(capTotal\)\}<\/span>\}/);
  assert.match(pantalla, /className="capitulo-con-iva"[\s\S]{0,300}\$\{fmt\(ivaRubros\.suma\(todosDelCap\)\.conIva\)\}/);
  // La franja de la hoja, lo mismo.
  assert.match(pantalla, /className="hoja-total"[^\n]*ivaRubros\?ivaRubros\.suma\(items\.filter\(i=>hojaAca\.capitulos\.includes\(i\.capitulo\)\)\)\.conIva:hojaAca\.subtotal/);
  // El resumen de capítulos recibe la cuenta y suma con ella.
  // Desde los extras opcionales (8/12/2026) el resumen recibe solo lo que suma: los opcionales van debajo del total.
  assert.match(pantalla, /<ResumenCapitulos capitulos=\{capitulosActivos\.filter\(c=>!esOpcional\(c\)\)\} items=\{itemsQueSuman\} iva=\{ivaRubros\}/);
  assert.match(pantalla, /const suma = l => \(iva \? iva\.suma\(l\)\.conIva : /);
  // El pie: los rubros con IVA, los honorarios con el suyo y ninguna suma de IVA.
  assert.match(pantalla, /className="subtotal-del-pie">\$\{fmt\(ivaRubros\?ivaRubros\.conIva:presupuestoActivo\.subtotal\)\}/);
  assert.match(pantalla, /conIva=\{ivaRubros\?\{tasa:ivaRubros\.tasa,lineas:ivaRubros\.honorarios\}:null\}/);
  assert.match(pantalla, /\{ivaRubros\s*\? <span className="iva-ya-incluido"[^\n]*>ya está en cada rubro<\/span>\s*: <span>\$\{fmt\(presupuestoActivo\.iva_monto\)\}<\/span>\}/);
  assert.equal(pantalla.split("fmt(presupuestoActivo.iva_monto)").length - 1, 1);
  // Las etapas del pie, también con IVA.
  assert.match(pantalla, /subtotalesPorEtapa\(items, ivaRubros\?\(i=>ivaRubros\.de\(i\)\.conIva\):undefined\)/);
  // Los extras del capítulo, al pie de su tabla.
  assert.match(pantalla, /className="extras-del-capitulo"[^\n]*\$\{fmt\(ivaRubros\?ivaRubros\.suma\(todosDelCap\.filter\(i=>i\.extra\)\)\.conIva:capExtras\)\}/);
  // El aviso de borrar un capítulo dice lo que suma igual que su título.
  assert.match(pantalla, /\(\$\{fmt\(ivaRubros\?ivaRubros\.suma\(todosDelCap\)\.conIva:capTotal\)\}\{ivaRubros\?" con IVA":""\}\)<\/>\}\? No se puede deshacer\./);
  // Y la vista de Etapas: cada etapa, cada capítulo, cada rubro y toda la obra.
  assert.match(pantalla, /<PanelEtapas items=\{itemsQueSuman\} capitulos=\{capitulosActivos\.filter\(c=>!esOpcional\(c\)\)\} soloLectura=\{bloqueado\} iva=\{ivaRubros\}/);
  const etapas = readFileSync(new URL("../src/modules/presupuestos/PanelEtapas.jsx", import.meta.url), "utf8");
  assert.match(etapas, /const vale = i => \(iva \? iva\.de\(i\)\.conIva : Number\(i\.total\) \|\| 0\);/);
  assert.match(etapas, /subtotalesPorEtapa\(items, iva \? vale : undefined\)/);
  assert.match(etapas, /const total = iva \? iva\.conIva : /);
  assert.match(etapas, /monto: iva \? iva\.suma\(suyos\)\.conIva : /);
  assert.match(etapas, /\$\{fmt\(vale\(i\)\)\}/);
  assert.doesNotMatch(etapas, /fmt\(i\.total\)/);
});

test("el PDF y el Excel, con el IVA en cada rubro: resumen y totales con IVA, sin la línea del IVA al final", () => {
  const documento = readFileSync(new URL("../src/modules/presupuestos/documentoPresupuesto.js", import.meta.url), "utf8");
  // Una sola cuenta para los dos: capítulos, hojas y honorarios con el IVA adentro.
  assert.equal(documento.split("function conIvaAdentro(caps, tot, iva)").length - 1, 1);
  assert.equal(documento.split("const V = conIvaAdentro(caps, tot, ivaRubros);").length - 1, 2);
  // La línea «IVA (15 %)» del cuadro de totales sale solo si el IVA va al final: en el PDF y en el Excel.
  assert.equal(documento.split("conIva && !V.adentro").length - 1, 2);
  assert.doesNotMatch(documento, /conIva && \[`IVA \(/);
  assert.doesNotMatch(documento, /const iva = conIva \? lineaTotal\(/);
  // El resumen dice «Total con IVA», y el documento avisa que los valores ya lo incluyen.
  assert.equal(documento.split('V.adentro ? "Total con IVA" : "Total"').length - 1, 3);
  assert.equal(documento.split("V.adentro ? `Los valores incluyen IVA (${cantidad(tot.iva_pct)} %).` : \"\"").length - 1, 2);
  // En el Excel el cuadro va bajo la columna del total con IVA y suma esas celdas.
  assert.match(documento, /const colT = V\.adentro \? colDe\(letraConIva\) : 6, letraT = V\.adentro \? letraConIva : "F";/);
  assert.match(documento, /lineaTotal\("Subtotal", celdasSubtotal\.length \? enT\(celdasSubtotal\) : "0", cotizar \? 0 : V\.tot\.subtotal\)/);
  // La vista previa de exportar muestra el resumen igual que el documento.
  const exportar = readFileSync(new URL("../src/modules/presupuestos/ExportarPresupuesto.jsx", import.meta.url), "utf8");
  assert.match(exportar, /money\(iva \? iva\.suma\(c\.rubros\)\.conIva : c\.subtotal\)/);
  assert.match(exportar, /money\(iva \? iva\.conIva : caps\.reduce\(/);
});
