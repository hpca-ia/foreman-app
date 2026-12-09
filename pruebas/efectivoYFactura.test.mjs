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
} from "../src/modules/presupuestos/efectivoYFactura.js";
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
    { nombre: "ESTRUCTURA", subtotal: 10000, pct: 30, efectivo: 3000, factura: 7000 },
    { nombre: "JARDINES", subtotal: 1000, pct: 100, efectivo: 1000, factura: 0 },
  ]);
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
  assert.match(m, /totalesPresupuesto\(suman\.reduce\([^\n]*,true,parteEnEfectivo\(suman,caps\)\.efectivo\)/);
  assert.match(m, /async function ponerEfectivo\(nombre, texto\)/);
  // Con una parte en efectivo el IVA no va en cada rubro.
  assert.match(m, /ivaEnRubros\(presupuestoActivo\) && !pago\.hay/);
});

test("el PDF, el Excel y la vista previa escriben los mismos renglones, y sin IVA por rubro", () => {
  const d = fuente("src/modules/presupuestos/documentoPresupuesto.js");
  assert.equal(d.split("ivaEnRubros && conIva && !cotizar && !pago.hay").length - 1, 2);
  assert.equal(d.split("renglonesDePago(tot)").length - 1, 2);
  assert.equal(d.split("NOTA_REFERENCIAL").length - 1 >= 3, true);
  const v = fuente("src/modules/presupuestos/ExportarPresupuesto.jsx");
  assert.match(v, /ivaEnRubros && conIva && conPrecio && !pago\.hay/);
  assert.match(v, /renglonesDePago\(tot\)/);
});

test("un presupuesto con parte en efectivo todavía no se activa como obra", () => {
  const a = fuente("src/modules/controlObra/ActivarObra.jsx");
  assert.match(a, /if \(enEfectivo\.hay\) \{ setError\(NO_CON_EFECTIVO\); return; \}/);
  assert.match(a, /disabled=\{guardando \|\| !lead\.id \|\| enEfectivo\.hay\}/);
});
