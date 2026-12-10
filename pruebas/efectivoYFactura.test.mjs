// EFECTIVO Y FACTURA EN EL PRESUPUESTO.
//
// Hernán, 9/12/2026: «los que no tienen IVA y se pagan en efectivo y los que
// sí tienen IVA y se pagan mediante factura… no se escoge rubro a rubro sino
// entre capítulos un porcentaje del capítulo… dos totales, uno de los valores
// más IVA y otro de los valores sin IVA… y un gran total».
//
// Todos los nombres y los números de acá son inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  pctEfectivo, hayEfectivo, leerPorcentaje, conPorcentaje, parteEnEfectivo, renglonesDePago, porcentajeDice, NOTA_REFERENCIAL,
  esEnEfectivo, cuadroDePago, comoSePaga, MARCA_EN_EFECTIVO, montoPropio, pctPropio, leerPctDelRubro, marcaDelRubro,
} from "../src/modules/presupuestos/efectivoYFactura.js";
import { ivaPorRubro } from "../src/modules/presupuestos/ivaPorRubro.js";
import { estructura } from "../src/modules/presupuestos/estructura.js";
import { copiaDelRubro } from "../src/modules/presupuestos/duplicarRubro.js";
import { opcionalesDelDocumento, pagoDeOpcionales, valorDeOpcionales } from "../src/modules/presupuestos/opcionales.js";
import { totalesPresupuesto } from "../src/modules/presupuestos/honorarios.js";
import { fotoParaElCliente, mismaFoto } from "../src/modules/presupuestos/presupuestoParaElCliente.js";
import { fotoParaMandar } from "../api/_presupuestoCompartido.js";
import { readFileSync } from "node:fs";

const fuente = ruta => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");

const CAPS = [
  { nombre: "ESTRUCTURA", orden: 1, efectivo_pct: 30 },
  { nombre: "ACABADOS", orden: 2 },
  { nombre: "JARDINES", orden: 3, efectivo_pct: 100 },
];
const ITEMS = [
  { id: 1, capitulo: "ESTRUCTURA", total: 6000 },
  { id: 2, capitulo: "ESTRUCTURA", total: 4000 },
  { id: 3, capitulo: "ACABADOS", total: 5000 },
  { id: 4, capitulo: "JARDINES", total: 1000 },
];

test("el porcentaje de un capítulo queda entre 0 y 100; sin dato, 0", () => {
  assert.equal(pctEfectivo({ efectivo_pct: 30 }), 30);
  assert.equal(pctEfectivo({ efectivo_pct: "12.5" }), 12.5);
  assert.equal(pctEfectivo({ efectivo_pct: 250 }), 100);
  assert.equal(pctEfectivo({ efectivo_pct: -5 }), 0);
  assert.equal(pctEfectivo({ efectivo_pct: "treinta" }), 0);
  assert.equal(pctEfectivo({}), 0);
  assert.equal(pctEfectivo(null), 0);
  assert.equal(hayEfectivo(CAPS), true);
  assert.equal(hayEfectivo([{ nombre: "A" }, { nombre: "B", efectivo_pct: 0 }]), false);
  assert.equal(hayEfectivo(), false);
});

test("lo que se escribe en la casilla: con coma, con el signo %, vacío o pasado de 100", () => {
  assert.equal(leerPorcentaje("30"), 30);
  assert.equal(leerPorcentaje("12,5 %"), 12.5);
  assert.equal(leerPorcentaje(""), 0);
  assert.equal(leerPorcentaje("abc"), 0);
  assert.equal(leerPorcentaje("130"), 100);
  assert.equal(leerPorcentaje("33.3333"), 33.33);
  assert.equal(porcentajeDice(30), "30 %");
  assert.equal(porcentajeDice(12.5), "12,5 %");
});

test("ponerle el porcentaje a un capítulo no toca los demás, y con 0 se quita", () => {
  const lista = [{ nombre: "A", orden: 1, opcional: true }, { nombre: "B", orden: 2, subcapitulos: ["x"] }];
  const con = conPorcentaje(lista, "B", "25");
  assert.deepEqual(con, [{ nombre: "A", orden: 1, opcional: true }, { nombre: "B", orden: 2, subcapitulos: ["x"], efectivo_pct: 25 }]);
  assert.equal(con[0], lista[0]);
  // El mismo valor, o un capítulo que no existe: la misma lista, sin tocar.
  assert.equal(conPorcentaje(con, "B", 25), con);
  assert.equal(conPorcentaje(con, "NO ESTÁ", 40), con);
  assert.equal(conPorcentaje(lista, "A", 0), lista);
  // Con 0 no queda la marca en el capítulo.
  assert.deepEqual(conPorcentaje(con, "B", ""), lista);
  assert.equal("efectivo_pct" in conPorcentaje(con, "B", 0)[1], false);
});

test("la parte en efectivo sale capítulo por capítulo, y lo demás va con factura", () => {
  const p = parteEnEfectivo(ITEMS, CAPS);
  assert.equal(p.hay, true);
  assert.equal(p.subtotal, 16000);
  assert.deepEqual(p.capitulos, [
    { nombre: "ESTRUCTURA", subtotal: 10000, rubros: 0, marcados: 0, base: 10000, pct: 30, efectivo: 3000, factura: 7000 },
    { nombre: "JARDINES", subtotal: 1000, rubros: 0, marcados: 0, base: 1000, pct: 100, efectivo: 1000, factura: 0 },
  ]);
  assert.equal(p.conRubros, false);
  assert.equal(p.efectivo, 4000);
  assert.equal(p.factura, 12000);
});

test("el cuadro de capítulos suma lo del pie, también con centavos", () => {
  const caps = [{ nombre: "A", efectivo_pct: 33.33 }, { nombre: "B", efectivo_pct: 33.33 }, { nombre: "C", efectivo_pct: 33.33 }];
  const items = [{ capitulo: "A", total: 100.01 }, { capitulo: "B", total: 100.01 }, { capitulo: "C", total: 100.01 }];
  const p = parteEnEfectivo(items, caps);
  assert.deepEqual(p.capitulos.map(c => c.efectivo), [33.33, 33.33, 33.33]);
  assert.equal(p.efectivo, 99.99);
  assert.equal(p.factura, 200.04);
  for (const c of p.capitulos) assert.equal(Math.round((c.efectivo + c.factura) * 100), Math.round(c.subtotal * 100));
});

test("sin porcentajes, o con un capítulo vacío, no hay parte en efectivo", () => {
  const nada = parteEnEfectivo(ITEMS, [{ nombre: "ESTRUCTURA" }, { nombre: "ACABADOS" }]);
  assert.deepEqual({ hay: nada.hay, efectivo: nada.efectivo, factura: nada.factura, capitulos: nada.capitulos },
    { hay: false, efectivo: 0, factura: 16000, capitulos: [] });
  // El capítulo tiene porcentaje pero ningún rubro: no aparece ni suma.
  const vacio = parteEnEfectivo(ITEMS, [{ nombre: "SIN RUBROS", efectivo_pct: 50 }]);
  assert.equal(vacio.hay, false);
  assert.deepEqual(vacio.capitulos, []);
  assert.equal(parteEnEfectivo().hay, false);
});

test("los totales: el efectivo no lleva IVA, lo facturado sí, y el gran total es la suma", () => {
  const t = totalesPresupuesto(16000, { iva_pct: 15 }, true, 4000);
  assert.equal(t.subtotal, 16000);
  assert.equal(t.efectivo, 4000);
  assert.equal(t.facturado, 12000);
  assert.equal(t.iva, 1800);
  assert.equal(t.total_factura, 13800);
  assert.equal(t.total, 17800);
  assert.equal(t.total, t.total_factura + t.efectivo);
});

test("los honorarios se calculan sobre todo el costo directo y se facturan enteros", () => {
  const t = totalesPresupuesto(16000, { iva_pct: 15, honorarios: [{ nombre: "Honorarios de administración", tipo: "pct", valor: 10 }] }, true, 4000);
  assert.equal(t.honorarios_monto, 1600);
  assert.equal(t.facturado, 13600);
  assert.equal(t.iva, 2040);
  assert.equal(t.total_factura, 15640);
  assert.equal(t.total, 19640);
});

test("sin parte en efectivo la cuenta es la de siempre, al centavo", () => {
  const antes = (sub, p, conIva = true) => {
    const r2 = v => Math.round(v * 100) / 100;
    const s = r2(sub);
    const hon = r2((p.honorarios || []).reduce((a, h) => a + r2(h.tipo === "monto" ? h.valor : s * h.valor / 100), 0));
    const pct = !conIva ? 0 : p.iva_pct == null ? 15 : p.iva_pct;
    const iva = r2((s + hon) * pct / 100);
    return { subtotal: s, iva, total: r2(s + hon + iva) };
  };
  const casos = [
    [100.3, { iva_pct: 15 }], [584120.37, { iva_pct: 15 }], [0.07, { iva_pct: 12 }], [1234.565, { iva_pct: 15 }],
    [33.35, { iva_pct: 15, honorarios: [{ nombre: "H", tipo: "pct", valor: 7.5 }] }],
    [9999.99, { iva_pct: 15, honorarios: [{ nombre: "H", tipo: "monto", valor: 150.55 }] }],
  ];
  for (const [sub, p] of casos) {
    for (const conIva of [true, false]) {
      const a = antes(sub, p, conIva), b = totalesPresupuesto(sub, p, conIva);
      assert.deepEqual({ subtotal: b.subtotal, iva: b.iva, total: b.total }, a, `${sub} ${JSON.stringify(p)} ${conIva}`);
      assert.equal(b.efectivo, 0);
      assert.equal(b.total_factura, b.total);
      assert.deepEqual(renglonesDePago(b), []);
    }
  }
});

test("en efectivo no puede ir más que el costo directo, ni un número negativo", () => {
  assert.equal(totalesPresupuesto(1000, { iva_pct: 15 }, true, 5000).efectivo, 1000);
  assert.equal(totalesPresupuesto(1000, { iva_pct: 15 }, true, 5000).iva, 0);
  assert.equal(totalesPresupuesto(1000, { iva_pct: 15 }, true, 5000).total, 1000);
  assert.equal(totalesPresupuesto(1000, { iva_pct: 15 }, true, -200).efectivo, 0);
  assert.equal(totalesPresupuesto(1000, { iva_pct: 15 }, true, "abc").total, 1150);
});

test("los renglones del pie: con factura, su IVA, total con factura, total en efectivo y gran total", () => {
  const r = renglonesDePago(totalesPresupuesto(16000, { iva_pct: 15 }, true, 4000));
  assert.deepEqual(r, [
    { k: "factura", etiqueta: "Con factura", monto: 12000 },
    { k: "iva", etiqueta: "IVA (15 %) de lo facturado", monto: 1800 },
    { k: "totalFactura", etiqueta: "Total con factura", monto: 13800 },
    { k: "efectivo", etiqueta: "Total en efectivo, sin IVA", monto: 4000 },
    { k: "total", etiqueta: "GRAN TOTAL", monto: 17800 },
  ]);
  // El documento que se presenta sin IVA: los dos totales y la suma, sin el renglón del impuesto.
  const sin = renglonesDePago(totalesPresupuesto(16000, { iva_pct: 15 }, false, 4000));
  assert.deepEqual(sin.map(x => [x.k, x.monto]), [["factura", 12000], ["efectivo", 4000], ["total", 16000]]);
  assert.match(NOTA_REFERENCIAL, /referencial/);
  assert.match(NOTA_REFERENCIAL, /control de obra/);
});

test("un capítulo opcional no suma en el presupuesto: tampoco lleva parte en efectivo", () => {
  const caps = [{ nombre: "ESTRUCTURA", efectivo_pct: 30 }, { nombre: "EXTRAS", efectivo_pct: 50, opcional: true }];
  const items = [{ capitulo: "ESTRUCTURA", total: 1000 }, { capitulo: "EXTRAS", total: 800 }];
  const p = parteEnEfectivo(items, caps);
  assert.deepEqual(p.capitulos.map(c => c.nombre), ["ESTRUCTURA"]);
  assert.equal(p.efectivo, 300);
});

// ── Lo que ve el cliente por su enlace ──

const PRE = { id: 7, nombre: "CASA DE PRUEBA", iva_pct: 15 };
const RUBROS = [
  { id: 1, capitulo: "ESTRUCTURA", descripcion: "Hormigón", unidad: "m3", cantidad: 10, precio_unitario: 600, total: 6000, orden: 1000 },
  { id: 2, capitulo: "ESTRUCTURA", descripcion: "Acero", unidad: "kg", cantidad: 4000, precio_unitario: 1, total: 4000, orden: 2000 },
  { id: 3, capitulo: "ACABADOS", descripcion: "Pintura", unidad: "m2", cantidad: 500, precio_unitario: 10, total: 5000, orden: 3000 },
];

test("lo que ve el cliente: con una parte en efectivo salen las dos partes y el gran total", () => {
  const caps = [{ nombre: "ESTRUCTURA", orden: 1, efectivo_pct: 30 }, { nombre: "ACABADOS", orden: 2 }];
  const t = fotoParaElCliente({ presupuesto: PRE, capitulos: caps, items: RUBROS, cotizaciones: [], elegidos: {} }).totales;
  assert.equal(t.subtotal, 15000);
  assert.equal(t.efectivo, 3000);
  assert.equal(t.facturado, 12000);
  assert.equal(t.iva, 1800);
  assert.equal(t.total_factura, 13800);
  assert.equal(t.total, 16800);
  assert.deepEqual(t.pago, [{ nombre: "ESTRUCTURA", pct: 30, efectivo: 3000, factura: 7000 }]);
  // Los renglones se arman con lo mismo que guarda la foto.
  assert.deepEqual(renglonesDePago(t).map(r => r.monto), [12000, 1800, 13800, 3000, 16800]);
});

test("lo que ve el cliente: sin parte en efectivo la foto es la de siempre, sin campos nuevos", () => {
  const caps = [{ nombre: "ESTRUCTURA", orden: 1 }, { nombre: "ACABADOS", orden: 2 }];
  const foto = fotoParaElCliente({ presupuesto: PRE, capitulos: caps, items: RUBROS, cotizaciones: [], elegidos: {} });
  assert.deepEqual(Object.keys(foto.totales), ["subtotal", "honorarios", "honorarios_monto", "iva_pct", "iva", "total"]);
  assert.equal(foto.totales.total, 17250);
  // Y ponerle el porcentaje la cambia: lo compartido antes ya no es lo de ahora.
  const con = fotoParaElCliente({ presupuesto: PRE, capitulos: [{ ...caps[0], efectivo_pct: 30 }, caps[1]], items: RUBROS, cotizaciones: [], elegidos: {} });
  assert.equal(mismaFoto(foto, con), false);
});

test("el servidor le manda al cliente la parte en efectivo, y nada de más si no la hay", () => {
  const caps = [{ nombre: "ESTRUCTURA", orden: 1, efectivo_pct: 30 }, { nombre: "ACABADOS", orden: 2 }];
  const foto = fotoParaElCliente({ presupuesto: PRE, capitulos: caps, items: RUBROS, cotizaciones: [], elegidos: {} });
  const t = fotoParaMandar(foto).totales;
  assert.equal(t.efectivo, 3000);
  assert.equal(t.facturado, 12000);
  assert.equal(t.total_factura, 13800);
  assert.deepEqual(t.pago, [{ nombre: "ESTRUCTURA", pct: 30, efectivo: 3000, factura: 7000 }]);
  const sin = fotoParaElCliente({ presupuesto: PRE, capitulos: caps.map(({ efectivo_pct, ...c }) => c), items: RUBROS, cotizaciones: [], elegidos: {} });
  assert.equal("efectivo" in fotoParaMandar(sin).totales, false);
  assert.equal("pago" in fotoParaMandar(sin).totales, false);
});

// ── Que cada lugar use la misma cuenta ──

test("la pantalla guarda el porcentaje con la lista de capítulos y rehace los totales con él", () => {
  const m = fuente("src/modules/ModuloPresupuestos.jsx");
  // Las dos veces que se rearma la lista (al leerla y al guardarla) conservan el porcentaje.
  assert.equal(m.split("...(pctEfectivo(c) > 0 ? { efectivo_pct: pctEfectivo(c) } : {})").length - 1, 2);
  assert.match(m, /const cuenta=segunElEfectivo\(conCambios,itemsList,caps\);/);
  assert.match(m, /totalesPresupuesto\(suman\.reduce\([^\n]*,true,parteEnEfectivo\(suman,cuenta\.capitulos\)\.efectivo\)/);
  assert.match(m, /async function ponerEfectivo\(nombre, texto\)/);
  // Con una parte en efectivo el IVA también puede ir en cada rubro: sobre lo de cada uno con factura.
  assert.match(m, /ivaPorRubro\(itemsQueSuman, \{ \.\.\.presupuestoActivo, iva_pct: presupuestoActivo\.iva_pct \?\? 12 \}, pago\.hay \? pago : null\)/);
});

test("el PDF, el Excel y la vista previa escriben los mismos renglones, también con el IVA en cada rubro", () => {
  const d = fuente("src/modules/presupuestos/documentoPresupuesto.js");
  // La columna del efectivo va si el presupuesto o sus extras tienen esa parte: el PDF y el Excel igual.
  assert.equal(d.split("const conEf = lleveIva && (pago.hay || !!O?.pago.hay);").length - 1, 2);
  assert.equal(d.split("const ivaRubros = lleveIva ? ivaPorRubro(items, presupuesto, conEf ? pago : null) : null;").length - 1, 2);
  assert.equal(d.split("renglonesDePago(tot").length - 1, 3);
  assert.equal(d.split("NOTA_REFERENCIAL").length - 1 >= 3, true);
  const v = fuente("src/modules/presupuestos/ExportarPresupuesto.jsx");
  assert.match(v, /const conEf = lleveIva && \(pago\.hay \|\| !!O\?\.pago\.hay\);/);
  assert.match(v, /const iva = lleveIva \? ivaPorRubro\(items, presupuesto, conEf \? pago : null\) : null;/);
  assert.match(v, /renglonesDePago\(tot, \{ ivaAdentro: !!iva \}\)/);
  // El botón «IVA en cada rubro» ya no se apaga con una parte en efectivo.
  assert.doesNotMatch(v, /noSePuede/);
});

test("un presupuesto con parte en efectivo todavía no se activa como obra", () => {
  const a = fuente("src/modules/controlObra/ActivarObra.jsx");
  assert.match(a, /if \(enEfectivo\.hay\) \{ setError\(NO_CON_EFECTIVO\); return; \}/);
  assert.match(a, /disabled=\{guardando \|\| !lead\.id \|\| enEfectivo\.hay\}/);
});

// ── RUBROS SUELTOS EN EFECTIVO (Hernán, 9/12/2026: «sí se necesita marcar o
//    bien todo el capítulo o también rubros sueltos») ──

test("un rubro marcado va entero en efectivo, y el porcentaje del capítulo se aplica sobre los demás", () => {
  const caps = [{ nombre: "ESTRUCTURA", efectivo_pct: 30 }, { nombre: "ACABADOS" }, { nombre: "JARDINES" }];
  const items = [
    { id: 1, capitulo: "ESTRUCTURA", total: 6000 },
    { id: 2, capitulo: "ESTRUCTURA", total: 4000, en_efectivo: true },
    { id: 3, capitulo: "ACABADOS", total: 5000 },
    { id: 4, capitulo: "ACABADOS", total: 800, en_efectivo: true },
    { id: 5, capitulo: "JARDINES", total: 1000 },
  ];
  const p = parteEnEfectivo(items, caps);
  assert.deepEqual(p.capitulos, [
    // 4000 del rubro marcado, más el 30 % de los otros 6000.
    { nombre: "ESTRUCTURA", subtotal: 10000, rubros: 1, marcados: 4000, base: 6000, pct: 30, efectivo: 5800, factura: 4200 },
    // Sin porcentaje: solo su rubro marcado.
    { nombre: "ACABADOS", subtotal: 5800, rubros: 1, marcados: 800, base: 5000, pct: 0, efectivo: 800, factura: 5000 },
  ]);
  assert.equal(p.conRubros, true);
  assert.equal(p.efectivo, 6600);
  assert.equal(p.factura, 10200);
  const t = totalesPresupuesto(p.subtotal, { iva_pct: 15 }, true, p.efectivo);
  assert.equal(t.iva, 1530);
  assert.equal(t.total, 18330);
  assert.equal(t.total_factura + t.efectivo, t.total);
});

test("todo el capítulo en efectivo: con 100 %, o con todos sus rubros marcados, da lo mismo", () => {
  const items = [{ capitulo: "A", total: 333.33 }, { capitulo: "A", total: 666.67 }];
  const conCien = parteEnEfectivo(items, [{ nombre: "A", efectivo_pct: 100 }]);
  const marcados = parteEnEfectivo(items.map(i => ({ ...i, en_efectivo: true })), [{ nombre: "A" }]);
  assert.equal(conCien.efectivo, 1000);
  assert.equal(marcados.efectivo, 1000);
  assert.equal(conCien.capitulos[0].factura, 0);
  assert.equal(marcados.capitulos[0].factura, 0);
});

test("solo cuenta la marca de verdad, y la de un capítulo opcional no cuenta", () => {
  assert.equal(esEnEfectivo({ en_efectivo: true }), true);
  [{ en_efectivo: "true" }, { en_efectivo: 1 }, { en_efectivo: null }, {}, null].forEach(r => assert.equal(esEnEfectivo(r), false));
  const p = parteEnEfectivo([{ capitulo: "EXTRAS", total: 500, en_efectivo: true }, { capitulo: "A", total: 100 }], [{ nombre: "A" }, { nombre: "EXTRAS", opcional: true }]);
  assert.equal(p.hay, false);
  // Un rubro marcado en un capítulo que no está en la lista también cuenta.
  const q = parteEnEfectivo([{ capitulo: "SUELTO", total: 250, en_efectivo: true }], []);
  assert.deepEqual(q.capitulos.map(c => [c.nombre, c.efectivo]), [["SUELTO", 250]]);
});

test("el cuadro del documento: sin rubros marcados dice el porcentaje y el valor; con ellos, lo que suman y el porcentaje del resto", () => {
  const sin = cuadroDePago(parteEnEfectivo(ITEMS, CAPS));
  assert.deepEqual(sin.columnas, ["Capítulo", "% en efectivo", "Valor", "En efectivo", "Con factura"]);
  const con = cuadroDePago(parteEnEfectivo(ITEMS.map(i => (i.id === 3 ? { ...i, en_efectivo: true } : i)), CAPS));
  assert.deepEqual(con.columnas, ["Capítulo", "Rubros en efectivo", "% del resto", "En efectivo", "Con factura"]);
  assert.deepEqual(con.filas.map(f => f.nombre), ["ESTRUCTURA", "ACABADOS", "JARDINES"]);
  assert.equal(comoSePaga({ rubros: 2, pct: 30 }), "2 rubros y 30 % del resto");
  assert.equal(comoSePaga({ rubros: 1, pct: 0 }), "1 rubro");
  assert.equal(comoSePaga({ rubros: 0, pct: 12.5 }), "12,5 %");
});

test("la marca viaja con el rubro: al documento, a su copia y a los opcionales, y no al que cotiza", () => {
  const caps = [{ nombre: "A", orden: 1 }];
  const items = [{ id: 1, capitulo: "A", descripcion: "Uno", total: 10, cantidad: 1, precio_unitario: 10, orden: 1000, en_efectivo: true },
    { id: 2, capitulo: "A", descripcion: "Dos", total: 20, cantidad: 2, precio_unitario: 10, orden: 2000, en_efectivo: false }];
  const rubros = estructura({ capitulos: caps, items })[0].rubros;
  assert.equal(rubros[0].en_efectivo, true);
  assert.equal("en_efectivo" in rubros[1], false);
  assert.equal(copiaDelRubro(items[0], { presupuestoId: 9, capitulo: "A", orden: 5 }).en_efectivo, true);
  assert.equal("en_efectivo" in copiaDelRubro(items[1], { presupuestoId: 9, capitulo: "A", orden: 5 }), false);
  // Los extras opcionales también llevan su parte en efectivo (Hernán, 9/12/2026); al que cotiza no se le cuenta.
  const O = opcionalesDelDocumento({ capitulos: caps, items }, { iva_pct: 15 });
  assert.equal(O.caps[0].rubros.some(r => r.en_efectivo), true);
  assert.equal(O.pago.efectivo, 10);
  const paraCotizar = opcionalesDelDocumento({ capitulos: caps, items }, { iva_pct: 15 }, { conPrecio: false });
  assert.equal(paraCotizar.caps[0].rubros.some(r => r.en_efectivo), false);
  assert.equal(paraCotizar.pago.hay, false);
  const d = fuente("src/modules/presupuestos/documentoPresupuesto.js");
  assert.equal(d.split('formato === "cotizar" ? sinMarcaDePago(estructura({ capitulos, items }))').length - 1, 2);
  assert.match(d, /const delPago = conMarca \? marcaDelRubro\(r\) : "";/);
  assert.equal(MARCA_EN_EFECTIVO, "(en efectivo)");
});

test("lo que ve el cliente: el rubro marcado lo dice, y su capítulo cuenta cuántos son", () => {
  const caps = [{ nombre: "ESTRUCTURA", orden: 1, efectivo_pct: 30 }, { nombre: "ACABADOS", orden: 2 }];
  const items = RUBROS.map(r => (r.id === 2 || r.id === 3 ? { ...r, en_efectivo: true } : r));
  const foto = fotoParaElCliente({ presupuesto: PRE, capitulos: caps, items, cotizaciones: [], elegidos: {} });
  assert.deepEqual(foto.capitulos.flatMap(c => c.rubros).map(r => r.enEfectivo === true), [false, true, true]);
  const t = foto.totales;
  // Estructura: 4000 marcados + 30 % de 6000 = 5800. Acabados: 5000 marcados.
  assert.equal(t.efectivo, 10800);
  assert.equal(t.facturado, 4200);
  assert.equal(t.iva, 630);
  assert.equal(t.total, 15630);
  assert.deepEqual(t.pago, [
    { nombre: "ESTRUCTURA", pct: 30, efectivo: 5800, factura: 4200, rubros: 1 },
    { nombre: "ACABADOS", pct: 0, efectivo: 5000, factura: 0, rubros: 1 },
  ]);
  const enviado = fotoParaMandar(foto);
  assert.deepEqual(enviado.totales.pago, t.pago);
  assert.deepEqual(enviado.capitulos.flatMap(c => c.rubros).map(r => r.enEfectivo === true), [false, true, true]);
  // Sin marcas, los rubros de la foto no traen el campo.
  const sin = fotoParaElCliente({ presupuesto: PRE, capitulos: caps, items: RUBROS, cotizaciones: [], elegidos: {} });
  assert.equal(sin.capitulos.flatMap(c => c.rubros).some(r => "enEfectivo" in r), false);
});

test("la pantalla: cada rubro tiene su botón, guarda la marca y rehace los totales", () => {
  const m = fuente("src/modules/ModuloPresupuestos.jsx");
  assert.match(m, /async function ponerRubroEnEfectivo\(id, si\)/);
  assert.match(m, /guardarEfectivoDelRubro\(id, \{ en_efectivo: !!si, \.\.\.\(conPct \? \{ efectivo_pct: null \} : \{\}\) \}\)/);
  assert.match(m, /update\(cambios\)\.eq\("id", id\)/);
  assert.match(m, /await recalcTotales\(updated\);\n  \}\n\n  \/\*\*\n   \* Marcar como NO COTIZA/);
  assert.match(m, /className="rubro-en-efectivo" aria-pressed=\{esEnEfectivo\(item\)\}/);
  // La migración existe y no toca ningún rubro de hoy.
  const sql = fuente("supabase/migrations/214_rubros_en_efectivo.sql");
  assert.match(sql, /alter table presupuesto_items add column if not exists en_efectivo boolean not null default false;/);
});

// ── LO EN EFECTIVO DE CADA RUBRO (Hernán, 9/12/2026: «¿en dónde en cada
//    rubro pongo su monto en efectivo?», que vuelva el IVA en cada rubro, y
//    «en el total de arriba y resumen… lo que tiene IVA y lo que está en
//    efectivo»; y después: «quiero poner en porcentaje no en monto») ──

test("el porcentaje propio de un rubro: 100 si está marcado entero, el escrito si lo tiene, entre 0 y 100", () => {
  assert.equal(pctPropio({ total: 500, en_efectivo: true }), 100);
  assert.equal(pctPropio({ total: 500, en_efectivo: true, efectivo_pct: 40 }), 100);
  assert.equal(pctPropio({ total: 500, efectivo_pct: 40 }), 40);
  assert.equal(pctPropio({ total: 500, efectivo_pct: "12.5" }), 12.5);
  assert.equal(pctPropio({ total: 500, efectivo_pct: 0 }), 0);
  assert.equal(pctPropio({ total: 500, efectivo_pct: 150 }), 100);
  assert.equal(pctPropio({ total: 500, efectivo_pct: -5 }), 0);
  [{ total: 500 }, { total: 500, efectivo_pct: null }, { total: 500, efectivo_pct: "" }, { total: 500, efectivo_pct: "mucho" }, null]
    .forEach(r => { assert.equal(pctPropio(r), null); assert.equal(montoPropio(r), null); });
  // En plata: ese porcentaje de su total.
  assert.equal(montoPropio({ total: 500, en_efectivo: true }), 500);
  assert.equal(montoPropio({ total: 500, efectivo_pct: 40 }), 200);
  assert.equal(montoPropio({ total: 333.33, efectivo_pct: 12.5 }), 41.67);
  assert.equal(montoPropio({ total: 333.33, efectivo_pct: 100 }), 333.33);
  assert.equal(montoPropio({ total: 500, efectivo_pct: 0 }), 0);
  // La casilla: vacía sigue al capítulo; 0 vale.
  assert.equal(leerPctDelRubro("40"), 40);
  assert.equal(leerPctDelRubro("12,5"), 12.5);
  assert.equal(leerPctDelRubro(" 12.5 % "), 12.5);
  assert.equal(leerPctDelRubro("0"), 0);
  assert.equal(leerPctDelRubro("150"), 100);
  assert.equal(leerPctDelRubro("-3"), 0);
  assert.equal(leerPctDelRubro(""), null);
  assert.equal(leerPctDelRubro("abc"), null);
  assert.equal(marcaDelRubro({ total: 500, en_efectivo: true }), MARCA_EN_EFECTIVO);
  assert.equal(marcaDelRubro({ total: 500, efectivo_pct: 100 }), MARCA_EN_EFECTIVO);
  assert.equal(marcaDelRubro({ total: 1500, efectivo_pct: 40 }), "(40 % en efectivo)");
  assert.equal(marcaDelRubro({ total: 1500, efectivo_pct: 12.5 }), "(12,5 % en efectivo)");
  assert.equal(marcaDelRubro({ total: 500 }), "");
  assert.equal(marcaDelRubro({ total: 500, efectivo_pct: 0 }), "");
});

test("cada rubro con lo suyo: el porcentaje del capítulo se reparte entre los que no tienen el suyo, y suma lo del capítulo", () => {
  const caps = [{ nombre: "A", efectivo_pct: 30 }, { nombre: "B" }];
  const items = [
    { id: 1, capitulo: "A", total: 333.33 }, { id: 2, capitulo: "A", total: 333.33 }, { id: 3, capitulo: "A", total: 333.37 },
    { id: 4, capitulo: "A", total: 100, efectivo_pct: 40 }, { id: 5, capitulo: "A", total: 80, efectivo_pct: 0 },
    { id: 6, capitulo: "B", total: 50, en_efectivo: true }, { id: 7, capitulo: "B", total: 1234.56 },
  ];
  const p = parteEnEfectivo(items, caps);
  // El 30 % va sobre los tres primeros (1000,03): 300,01. Los centavos al más grande.
  assert.deepEqual(items.map(i => p.de(i)), [100, 100, 100.01, 40, 0, 50, 0]);
  // También se busca por el id, con otro objeto.
  assert.deepEqual(items.map(i => p.de({ id: i.id })), [100, 100, 100.01, 40, 0, 50, 0]);
  assert.deepEqual(p.capitulos.map(c => [c.nombre, c.efectivo, c.marcados, c.base, c.rubros]), [["A", 340.01, 40, 1000.03, 1], ["B", 50, 50, 1234.56, 1]]);
  for (const c of p.capitulos) {
    const suyos = items.filter(i => i.capitulo === c.nombre);
    assert.equal(Math.round(suyos.reduce((s, i) => s + p.de(i), 0) * 100), Math.round(c.efectivo * 100));
  }
  // Sin porcentajes propios, lo del capítulo es el de antes: el porcentaje de lo que suma, redondeado una vez.
  const solo = parteEnEfectivo(items.slice(0, 3), caps);
  assert.equal(solo.efectivo, 300.01);
});

test("el IVA en cada rubro con una parte en efectivo: va sobre lo que cada uno paga con factura, y todo suma el gran total", () => {
  const caps = [{ nombre: "A", efectivo_pct: 30 }, { nombre: "B" }];
  const items = [
    { id: 1, capitulo: "A", total: 1000 }, { id: 2, capitulo: "A", total: 500, efectivo_pct: 40 },
    { id: 3, capitulo: "B", total: 300, en_efectivo: true }, { id: 4, capitulo: "B", total: 2000 },
  ];
  const pre = { iva_pct: 15, honorarios: [{ nombre: "Administración", tipo: "pct", valor: 10 }] };
  const pago = parteEnEfectivo(items, caps);
  const v = ivaPorRubro(items, pre, pago);
  assert.deepEqual(items.map(i => v.de(i)), [
    { iva: 105, conIva: 1105, efectivo: 300 },   // 30 % en efectivo; IVA del 70 %
    { iva: 45, conIva: 545, efectivo: 200 },     // 40 % escrito: 200; IVA de los otros 300
    { iva: 0, conIva: 300, efectivo: 300 },      // entero en efectivo: sin IVA
    { iva: 300, conIva: 2300, efectivo: 0 },
  ]);
  assert.equal(v.efectivo, 800);
  const t = totalesPresupuesto(pago.subtotal, pre, true, pago.efectivo);
  assert.equal(Math.round((v.conIva + v.honorariosConIva) * 100), Math.round(t.total * 100));
  assert.equal(v.total, t.total);
  assert.deepEqual(v.suma(items.slice(0, 2)), { total: 1500, efectivo: 500, iva: 150, conIva: 1650 });
  // Sin parte en efectivo, la cuenta de siempre: sin el dato del efectivo.
  const sin = ivaPorRubro(items.map(({ efectivo_pct, en_efectivo, ...i }) => i), pre);
  assert.deepEqual(sin.de(items[0]), { iva: 150, conIva: 1150 });
  assert.equal("efectivo" in sin, false);
});

test("el pie con el IVA en cada rubro: el total con factura, el de efectivo y el gran total", () => {
  const t = totalesPresupuesto(16000, { iva_pct: 15 }, true, 4000);
  assert.deepEqual(renglonesDePago(t, { ivaAdentro: true }).map(r => [r.k, r.etiqueta, r.monto]), [
    ["totalFactura", "Total con factura", 13800], ["efectivo", "Total en efectivo, sin IVA", 4000], ["total", "GRAN TOTAL", 17800]]);
  assert.deepEqual(renglonesDePago(totalesPresupuesto(16000, { iva_pct: 15 }), { ivaAdentro: true }), []);
});

test("el porcentaje viaja con el rubro: al documento, a su copia, a lo que ve el cliente y a los opcionales, y no al que cotiza", () => {
  const caps = [{ nombre: "A", orden: 1 }];
  const items = [{ id: 1, capitulo: "A", descripcion: "Uno", total: 1000, cantidad: 10, precio_unitario: 100, orden: 1000, efectivo_pct: 25 },
    { id: 2, capitulo: "A", descripcion: "Dos", total: 20, cantidad: 2, precio_unitario: 10, orden: 2000, efectivo_pct: null }];
  const rubros = estructura({ capitulos: caps, items })[0].rubros;
  assert.equal(rubros[0].efectivo_pct, 25);
  assert.equal("efectivo_pct" in rubros[1], false);
  assert.equal(copiaDelRubro(items[0], { presupuestoId: 9, capitulo: "A", orden: 5 }).efectivo_pct, 25);
  assert.equal("efectivo_pct" in copiaDelRubro(items[1], { presupuestoId: 9, capitulo: "A", orden: 5 }), false);
  const O = opcionalesDelDocumento({ capitulos: caps, items }, { iva_pct: 15 });
  assert.equal(O.caps[0].rubros[0].efectivo_pct, 25);
  assert.equal(O.pago.efectivo, 250);
  assert.equal(opcionalesDelDocumento({ capitulos: caps, items }, { iva_pct: 15 }, { conPrecio: false }).caps[0].rubros.some(r => "efectivo_pct" in r), false);
  const d = fuente("src/modules/presupuestos/documentoPresupuesto.js");
  assert.match(d, /const sinMarcaDePago = caps => caps\.map\(c => \(\{ \.\.\.c, rubros: c\.rubros\.map\(\(\{ en_efectivo, efectivo_pct, \.\.\.r \}\) => r\) \}\)\);/);
  // En el Excel, el rubro con su porcentaje lleva una fórmula sobre su total.
  assert.match(d, /`ROUND\(F\$\{fila\}\*\$\{pctPropio\(r\)\}\/100,2\)`/);
  // Hormigón: 6.000 × 25 % = 1.500.
  const foto = fotoParaElCliente({ presupuesto: PRE, capitulos: [{ nombre: "ESTRUCTURA", orden: 1 }, { nombre: "ACABADOS", orden: 2 }],
    items: RUBROS.map(r => (r.id === 1 ? { ...r, efectivo_pct: 25 } : r)), cotizaciones: [], elegidos: {} });
  assert.equal(foto.capitulos[0].rubros[0].efectivoPct, 25);
  assert.equal(foto.totales.efectivo, 1500);
  assert.equal(fotoParaMandar(foto).capitulos[0].rubros[0].efectivoPct, 25);
});

test("la pantalla: la casilla de cada rubro, los totales de arriba, el resumen y la lista", () => {
  const m = fuente("src/modules/ModuloPresupuestos.jsx");
  assert.match(m, /async function ponerPctEnEfectivo\(item, texto\)/);
  assert.match(m, /const colEf = esOpcional\(cap\) \? \(pagoO\.hay \|\| pago\.hay\) : pago\.hay;/);
  assert.match(m, /className="efectivo-del-rubro"[\s\S]{0,2000}onBlur=\{e=>ponerPctEnEfectivo\(item,e\.target\.value\)\}[\s\S]{0,800}className="efectivo-del-rubro-monto"/);
  assert.match(m, /\.\.\.\(colEf\?\[\["En efectivo","right"\]\]:\[\]\)/);
  assert.match(m, /className="totales-de-arriba">Con factura \(con IVA\)/);
  assert.match(m, /<ResumenCapitulos [^\n]*pago=\{pago\.hay\?pago:null\}/);
  assert.match(m, /\{conEf && <th className="resumen-efectivo" style=\{th\}>En efectivo<\/th>\}/);
  assert.match(m, /className="lista-con-efectivo"/);
  // Lo que va en efectivo se guarda con los totales, si la columna ya está.
  assert.match(m, /const efectivo=\("efectivo_monto" in presupuestoActivo\)\?\{efectivo_monto:t\.efectivo\}:\{\};/);
  // El selector del IVA ya no se apaga con una parte en efectivo.
  assert.doesNotMatch(m, /iva-al-pie-por-el-efectivo/);
  const sql = fuente("supabase/migrations/215_porcentaje_en_efectivo_del_rubro.sql");
  assert.match(sql, /alter table presupuesto_items add column if not exists efectivo_pct numeric\(5,2\)\n  check \(efectivo_pct is null or \(efectivo_pct >= 0 and efectivo_pct <= 100\)\);/);
  assert.match(sql, /alter table presupuestos add column if not exists efectivo_monto numeric\(14,2\) not null default 0;/);
});

// ── LOS EXTRAS OPCIONALES TAMBIÉN (Hernán, 9/12/2026: «también tienen la
//    condición de pago con IVA y en efectivo, son parte del análisis de pagos») ──

const CAPS_O = [
  { nombre: "ESTRUCTURA", orden: 1, efectivo_pct: 30 },
  { nombre: "PISCINA", orden: 2, opcional: true, efectivo_pct: 50 },
  { nombre: "PÉRGOLA", orden: 3, opcional: true },
];
const ITEMS_O = [
  { id: 1, capitulo: "ESTRUCTURA", total: 1000 },
  { id: 2, capitulo: "PISCINA", total: 800 },
  { id: 3, capitulo: "PÉRGOLA", total: 1000, efectivo_pct: 40 },
  { id: 4, capitulo: "PÉRGOLA", total: 200 },
];

test("los extras llevan su parte en efectivo aparte: la del presupuesto no cambia", () => {
  const o = pagoDeOpcionales(ITEMS_O, CAPS_O);
  // Piscina: 50 % de 800. Pérgola: un rubro con su 40 %, el otro sin nada.
  assert.equal(o.efectivo, 800);
  assert.deepEqual(o.capitulos.map(c => [c.nombre, c.efectivo, c.factura]), [["PISCINA", 400, 400], ["PÉRGOLA", 400, 800]]);
  assert.equal(o.de(ITEMS_O[2]), 400);
  assert.equal(o.de(ITEMS_O[3]), 0);
  // El presupuesto: solo lo suyo.
  assert.equal(parteEnEfectivo(ITEMS_O, CAPS_O).efectivo, 300);
  // Sin capítulos opcionales, nada.
  assert.equal(pagoDeOpcionales(ITEMS_O, CAPS_O.map(({ opcional, ...c }) => c)).hay, false);
});

test("lo que costarían los extras, partido: con factura con su IVA, en efectivo sin IVA, y el total si los agrega", () => {
  const v = valorDeOpcionales(ITEMS_O, CAPS_O, { iva_pct: 15, honorarios: [{ nombre: "Dirección", tipo: "pct", valor: 10 }, { nombre: "Fijo", tipo: "monto", valor: 500 }] });
  // 2000 de costo directo, 10 % de honorarios (el fijo no se repite), 800 en efectivo.
  assert.deepEqual([v.subtotal, v.honorarios_monto, v.efectivo, v.facturado, v.iva, v.total_factura, v.total], [2000, 200, 800, 1400, 210, 1610, 2410]);
  assert.equal(v.total_factura + v.efectivo, v.total);
  // Sin parte en efectivo, la cuenta de siempre.
  const sin = valorDeOpcionales(ITEMS_O.map(({ efectivo_pct, ...i }) => i), CAPS_O.map(({ efectivo_pct, ...c }) => c), { iva_pct: 15 });
  assert.deepEqual([sin.efectivo, sin.iva, sin.total], [0, 300, 2300]);
  assert.equal(renglonesDePago(sin).length, 0);
  // Los renglones del cuadro, los mismos del presupuesto.
  assert.deepEqual(renglonesDePago(v).map(r => r.k), ["factura", "iva", "totalFactura", "efectivo", "total"]);
});

test("en el documento: los extras con su parte en efectivo, y con el IVA en cada rubro cada uno con el suyo", () => {
  const opc = { capitulos: CAPS_O.filter(c => c.opcional), items: ITEMS_O.filter(i => i.capitulo !== "ESTRUCTURA") };
  const O = opcionalesDelDocumento(opc, { iva_pct: 15 }, { ivaEnRubros: true });
  assert.equal(O.pago.efectivo, 800);
  assert.deepEqual([O.tot.efectivo, O.tot.iva, O.tot.total], [800, 180, 2180]);
  // El IVA de cada rubro, sobre lo que le queda con factura.
  assert.deepEqual(O.iva.de(opc.items[1]), { iva: 90, conIva: 1090, efectivo: 400 });
  assert.equal(O.iva.total, O.tot.total);
  // Sin IVA en cada rubro, no hay cuenta por rubro; al que cotiza, ni efectivo.
  assert.equal(opcionalesDelDocumento(opc, { iva_pct: 15 }).iva, null);
  assert.equal(opcionalesDelDocumento(opc, { iva_pct: 15 }, { conPrecio: false }).tot.efectivo, 0);
});

test("el PDF y el Excel: el pie de los extras partido y su forma de pago; la columna va si cualquiera de los dos la tiene", () => {
  const d = fuente("src/modules/presupuestos/documentoPresupuesto.js");
  const pdf = d.slice(d.indexOf("export async function pdfPresupuesto("), d.indexOf("export async function excelPresupuesto("));
  const excel = d.slice(d.indexOf("export async function excelPresupuesto("));
  assert.match(pdf, /renglonesDePago\(VO\.tot, \{ ivaAdentro: VO\.adentro \}\)/);
  assert.match(pdf, /if \(O\.pago\.hay\) formaDePago\(O\.pago, "FORMA DE PAGO DE LOS EXTRAS OPCIONALES", !pago\.hay\);/);
  assert.match(excel, /celdaEfO = pieConEfectivo\(baseO, O\.tot, VO\.adentro, "TOTAL DE OPCIONALES"\)/);
  assert.match(excel, /formaDePago\(O\.pago, celdasDeCapO, celdaEfO, "FORMA DE PAGO DE LOS EXTRAS OPCIONALES", !\(pago\.hay && !cotizar\)\)/);
  // El honorario de los extras, con su fórmula sobre sus celdas.
  assert.match(excel, /honorarioEnPct\(h, subO, celdasO\)/);
});

test("la pantalla: los opcionales con su casilla, su botón, su columna y su cuadro partido", () => {
  const m = fuente("src/modules/ModuloPresupuestos.jsx");
  assert.match(m, /const pagoO = pagoDeOpcionales\(cuentaEf\.items, cuentaEf\.capitulos\);/);
  assert.match(m, /const pagoG = esOpcional\(cap\) \? pagoO : pago;/);
  assert.match(m, /const ef=Math\.round\(\(Number\(pagoG\.de\(item\)\)\|\|0\)\*100\)\/100/);
  // La casilla del capítulo y el botón del rubro ya no se esconden en los opcionales.
  assert.doesNotMatch(m, /!esOpcional\(cap\)&&\(puedeEditar&&!bloqueado&&!buscaArmar\?\(/);
  assert.doesNotMatch(m, /!esOpcional\(cap\)&&\(\s*<button className="rubro-en-efectivo"/);
  assert.match(m, /\{v\.pago\.hay\?renglonesDePago\(v\)\.filter\(r=>r\.k!=="total"\)/);
  // El IVA por rubro de los opcionales, sobre lo que les queda con factura.
  assert.match(m, /ivaPorRubro\(losOpcionales\(items, capitulosActivos\), \{ \.\.\.presupuestoActivo, iva_pct: presupuestoActivo\.iva_pct \?\? 12 \}, pagoO\.hay \? pagoO : null\)/);
});
