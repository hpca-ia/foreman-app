// Liquidaciones: los anticipos entregados al contratista y los anexos de la
// planilla (pedido de Hernán del 28/12/2026).
//
//   node --test pruebas/
//
// Acá van las reglas de la pantalla y de la hoja impresa. Las cuentas las hace
// la base (migración 242) y se prueban en la base de pruebas con
// `npm run probar-liquidaciones`, dentro de una transacción que se deshace.
//
// Todos los nombres y números son inventados.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { estadoDe, cerradaSinPago, pagadaEnParte, fechaCorta, papelResponde } from "../src/modules/liquidaciones/reglas.js";
import { hojaDeLiquidacion, paraQueEs } from "../src/modules/liquidaciones/hoja.js";
import { filasDeExcel } from "../src/modules/liquidaciones/excel.js";

const codigoDe = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const SQL = "../supabase/migrations/242_anticipos_entregados_y_anexos.sql";

// Una planilla N° 2 inventada, como la devuelve liq_planilla: el contrato no
// tiene %, así que resta todo lo entregado en la planilla que sigue.
const planilla = (mas = {}) => ({
  planilla: { id: 32, numero: 2, es_final: false, estado: "borrador", desde: "2026-12-01", hasta: "2026-12-15", actividades: "", observaciones: "" },
  contrato: { codigo: "CT-07", objeto: "Carpintería de prueba", fecha: "2026-11-01", proveedor_nombre: "CARPINTERÍA INVENTADA",
    proveedor_ruc: "1791234560001", iva_pct: 15, garantia_pct: null, anticipo_pct: null },
  anticipo_total: 900, anticipos_antes: 600,
  anticipos: [
    { id: 1, origen: "control", de_donde: "Control", tr: 52, fecha: "2026-10-30", monto: 500, a_nombre_de: "CARPINTERÍA INVENTADA", detalle: "Anticipo", nota: null, planilla: 1, nuevo: false },
    { id: 2, origen: "caja", de_donde: "Caja chica", tr: null, fecha: "2026-11-03", monto: 100, a_nombre_de: "CARPINTERÍA INVENTADA", detalle: "Efectivo", nota: "Para herrajes", planilla: 1, nuevo: false },
    { id: 3, origen: "manual", de_donde: "A mano", tr: null, fecha: "2026-12-05", monto: 300, a_nombre_de: "Persona Inventada", detalle: null, nota: "Adelanto", planilla: null, nuevo: true },
  ],
  cuentas: [
    { planilla_id: 31, numero: 1, estado: "pagada", base: 600, iva: 90, valor: 690, garantia: 0, anticipo: 600, total: 90, total_a_pagar: 90, pagado: 90 },
    { planilla_id: 32, numero: 2, estado: "borrador", base: 1000, iva: 150, valor: 1150, garantia: 0, anticipo: 300, total: 850,
      adicionales: 0, adicionales_iva: 0, descuentos: 40, devolucion: 0, saldo_anterior: 0, total_a_pagar: 810 },
  ],
  rubros: [{ descripcion: "Mueble inventado", unidad: "ml", contratado: 10, precio_unitario: 160, esta: 6.25, acumulado: 10, saldo: 0,
    valor_esta: 1000, valor_acumulado: 1600, por_planilla: [{ numero: 1, cantidad: 3.75, valor: 600 }] }],
  otras: [{ id: 9, tipo: "descuento", descripcion: "Bisagras repuestas", valor_calculado: 40 }],
  archivos: [
    { id: 1, nombre: "plano.pdf", nota: "Plano con las medidas", factura_id: null, tr: null, storage_path: "liquidaciones/x/plano.pdf", linea_id: null, linea_tipo: null, linea: null },
    { id: 2, nombre: "TR77 · Factura 001-001-000012 · FERRETERÍA INVENTADA", nota: null, factura_id: 700, tr: 77, storage_path: "obra-facturas/x/f.pdf", linea_id: 9, linea_tipo: "descuento", linea: "Bisagras repuestas" },
    { id: 3, nombre: "medicion.jpg", nota: null, factura_id: null, tr: null, storage_path: "liquidaciones/x/m.jpg", linea_id: 4, linea_tipo: "rubro", linea: "Mueble inventado" },
    { id: 4, nombre: "recibo.pdf", nota: null, factura_id: 701, tr: 78, storage_path: "obra-facturas/x/r.pdf", linea_id: 10, linea_tipo: "adicional", linea: null },
  ],
  ...mas,
});

test("el anticipo de la hoja es lo entregado, tenga o no un % el contrato", () => {
  const h = hojaDeLiquidacion(planilla(), { proyecto: "Proyecto inventado" });
  assert.deepEqual(h.anticipo, [["Anticipos entregados", 900], ["Amortizado antes", 600], ["Amortizado en esta planilla", 300], ["Por amortizar", 0]]);
  assert.equal(h.comoSeAmortiza, "Todo lo entregado se amortiza en la planilla que sigue; lo que sobra pasa a la siguiente.");
  assert.equal(h.entregado, 900);
  // El resumen por planilla lleva la amortización aunque el contrato no tenga %.
  assert.deepEqual(h.resumen.find(r => r.texto === "AMORTIZACIÓN DEL ANTICIPO").valores, [600, 300, 900]);
  // Con %, lo dice.
  const d = planilla(); d.contrato.anticipo_pct = 30;
  assert.equal(hojaDeLiquidacion(d).comoSeAmortiza, "Cada planilla amortiza el 30 % de lo que liquida, hasta agotar lo entregado.");
});

test("sin nada entregado ni amortizado, la hoja no habla de anticipos", () => {
  const d = planilla({ anticipo_total: 0, anticipos_antes: 0, anticipos: [] });
  d.contrato.anticipo_pct = 30; // aunque el contrato tenga su %
  d.cuentas.forEach(c => { c.anticipo = 0; });
  const h = hojaDeLiquidacion(d);
  assert.equal(h.anticipo, null);
  assert.equal(h.comoSeAmortiza, "");
  assert.deepEqual(h.anticipos, []);
  assert.equal(h.resumen.some(r => r.texto === "AMORTIZACIÓN DEL ANTICIPO"), false);
});

test("la hoja lista los anticipos pago por pago: de dónde sale, a nombre de quién y cuánto", () => {
  const h = hojaDeLiquidacion(planilla());
  assert.deepEqual(h.anticipos, [
    { numero: 1, fecha: "30/10/2026", deDonde: "Control · TR52", aNombreDe: "CARPINTERÍA INVENTADA", detalle: "Anticipo", monto: 500 },
    { numero: 2, fecha: "03/11/2026", deDonde: "Caja chica", aNombreDe: "CARPINTERÍA INVENTADA", detalle: "Efectivo · Para herrajes", monto: 100 },
    { numero: 3, fecha: "05/12/2026", deDonde: "A mano", aNombreDe: "Persona Inventada", detalle: "Adelanto", monto: 300 },
  ]);
  // Lo que suma la lista es lo que dice «Anticipos entregados»: acá no se suma nada por cuenta propia.
  assert.equal(h.anticipos.reduce((s, a) => s + a.monto, 0), h.entregado);
});

test("cada anexo dice a qué respalda: toda la planilla, un rubro, un adicional o un descuento", () => {
  assert.equal(paraQueEs({ linea_id: null }), "Toda la planilla");
  assert.equal(paraQueEs({ linea_id: 4, linea_tipo: "rubro", linea: "Mueble inventado" }), "Rubro: Mueble inventado");
  assert.equal(paraQueEs({ linea_id: 9, linea_tipo: "descuento", linea: "Bisagras repuestas" }), "Descuento: Bisagras repuestas");
  assert.equal(paraQueEs({ linea_id: 10, linea_tipo: "adicional", linea: null }), "Adicional");
  const h = hojaDeLiquidacion(planilla());
  assert.deepEqual(h.anexos.map(a => [a.numero, a.nombre, a.tr, a.para, a.nota]), [
    [1, "plano.pdf", "", "Toda la planilla", "Plano con las medidas"],
    // El papel del control ya lleva su TR en el nombre: no se repite.
    [2, "TR77 · Factura 001-001-000012 · FERRETERÍA INVENTADA", "", "Descuento: Bisagras repuestas", ""],
    [3, "medicion.jpg", "", "Rubro: Mueble inventado", ""],
    [4, "recibo.pdf", "TR78", "Adicional", ""],
  ]);
  // Una planilla de antes de la 242 no trae la lista: la hoja sale igual.
  assert.deepEqual(hojaDeLiquidacion(planilla({ archivos: undefined, anticipos: undefined })).anexos, []);
});

test("el Excel lleva los anticipos y los anexos, con los montos como números", () => {
  const { filas } = filasDeExcel(planilla());
  const i = filas.findIndex(f => f[1] === "ANTICIPOS ENTREGADOS");
  assert.deepEqual(filas[i + 1], ["N°", "FECHA", "DE DÓNDE SALE", "A NOMBRE DE", "QUÉ ES", "MONTO"]);
  assert.deepEqual(filas[i + 2], [1, "30/10/2026", "Control · TR52", "CARPINTERÍA INVENTADA", "Anticipo", 500]);
  const j = filas.findIndex(f => f[1] === "ANEXOS DE LA PLANILLA");
  assert.deepEqual(filas[j + 2], [1, "plano.pdf", "Toda la planilla", "Plano con las medidas"]);
  assert.deepEqual(filas[j + 5], [4, "recibo.pdf · TR78", "Adicional", ""]);
  assert.ok(filas.some(f => f[1] === "Todo lo entregado se amortiza en la planilla que sigue; lo que sobra pasa a la siguiente."));
});

test("una planilla que los anticipos ya cubren se cierra sin pago, y se dice así", () => {
  const cerrada = { estado: "pagada", pagado: 0, total_a_pagar: 0 };
  assert.equal(cerradaSinPago(cerrada), true);
  assert.deepEqual(estadoDe(cerrada), { texto: "Cerrada sin pago", tono: "ok" });
  assert.equal(pagadaEnParte(cerrada), false);
  // Si había algo que pagar y se anotó cero, no es «cerrada sin pago».
  assert.equal(cerradaSinPago({ estado: "pagada", pagado: 0, total_a_pagar: 10 }), false);
  assert.deepEqual(estadoDe({ estado: "pagada", pagado: 320, total_a_pagar: 320 }), { texto: "Pagada", tono: "ok" });
  // Sin el total a la vista (una lista vieja) no se inventa nada.
  assert.equal(cerradaSinPago({ estado: "pagada", pagado: 0 }), false);
  assert.equal(cerradaSinPago({ estado: "lista_para_pago", pagado: 0, total_a_pagar: 0 }), false);
});

test("las fechas de las listas van cortas, y el buscador de papeles del control busca por cualquier dato", () => {
  assert.equal(fechaCorta("2026-11-03"), "03/11/2026");
  assert.equal(fechaCorta(null), "");
  const f = { tr: 77, razon_social: "Ferretería Inventada", numero_factura: "001-001-000012", detalle: "Bisagras", total: 64.4, archivo_nombre: "factura.pdf" };
  for (const t of ["", "ferreteria", "FERRETERÍA bisagras", "tr77", "77", "000012", "64,40", "64.4"]) assert.equal(papelResponde(f, t), true, t);
  for (const t of ["pintura", "ferreteria 99"]) assert.equal(papelResponde(f, t), false, t);
});

test("la migración 242: sin datos reales, la lista se lee con el permiso y solo la escriben las funciones", () => {
  const sql = codigoDe(SQL);
  assert.doesNotMatch(sql, /insert into public\.(obras|proveedores|usuarios|obra_facturas|obra_pagos|cajas_gastos)/);
  assert.match(sql, /alter table public\.liq_anticipos enable row level security/);
  // Una sola regla, de lectura: nadie escribe la tabla desde la pantalla.
  const reglas = [...sql.matchAll(/create policy "[^"]+" on public\.liq_anticipos for (\w+)/g)].map(m => m[1]);
  assert.deepEqual(reglas, ["select"]);
  // Cada función que cambia la lista pide el permiso de la oficina.
  for (const f of ["liq_anticipo_tomar", "liq_anticipo_a_mano", "liq_pagos_del_contratista"]) {
    const desde = sql.indexOf(`create or replace function public.${f}(`);
    const cuerpo = sql.slice(desde, sql.indexOf("end $$;", desde));
    assert.match(cuerpo, /liquidaciones_puede\('liquidaciones\.aprobar'\)/, f);
  }
  // Las que leen los pagos de toda la obra no se pueden llamar desde afuera.
  assert.match(sql, /'liq_pagos_del_proyecto\(bigint\)', 'liq_pagos_con_estado\(bigint\)'[\s\S]*?revoke all on function public\.%s from public, anon, authenticated/);
  // Un anticipo se quita marcándolo: nunca se borra la fila.
  assert.doesNotMatch(sql, /delete from public\.liq_anticipos/);
  // El archivo de un anexo tomado del control lo pone la base, no la pantalla.
  assert.match(sql, /new\.storage_path := f\.archivo_url;/);
});

test("el deshacer de la 242 borra todo lo que la 242 creó", () => {
  const sql = codigoDe(SQL);
  const de237 = codigoDe("../supabase/migrations/237_liquidaciones_a_proveedores.sql");
  const deshacer = codigoDe("../supabase/deshacer/242_anticipos_entregados_y_anexos.sql");
  const nombres = t => [...new Set([...t.matchAll(/create or replace function public\.(\w+)\(/g)].map(m => m[1]))];
  const nuevas = nombres(sql).filter(f => !nombres(de237).includes(f));
  assert.ok(nuevas.length >= 15, `funciones nuevas: ${nuevas.length}`);
  for (const f of nuevas) assert.match(deshacer, new RegExp(`drop function if exists public\\.${f}\\(`), f);
  assert.match(deshacer, /drop table if exists public\.liq_anticipos;/);
  for (const c of ["nota", "factura_id", "tr"]) assert.match(deshacer, new RegExp(`alter table public\\.liq_archivos drop column if exists ${c};`));
  // Las funciones que la 242 reescribió vuelven con la 237: el deshacer lo dice.
  assert.match(deshacer, /volver a pegar ENTERA la 237/);
});

test("la pantalla: el pago único del anticipo ya no existe, y quitar un anexo del control no borra el papel", () => {
  const datos = codigoDe("../src/modules/liquidaciones/datos.js");
  assert.doesNotMatch(datos, /pagarAnticipo|liq_pagar_anticipo/);
  assert.match(datos, /if \(!archivo\.factura_id\) await supabase\.storage\.from\(BUCKET\)\.remove\(\[archivo\.storage_path\]\);/);
  for (const f of ["FichaContrato.jsx", "FichaPlanilla.jsx", "AnticiposEntregados.jsx", "AnexosDeLaPlanilla.jsx", "PapelesDelControl.jsx"]) {
    const c = codigoDe(`../src/modules/liquidaciones/${f}`);
    assert.doesNotMatch(c, /pagarAnticipo/, f);
    // Nada se elige en una lista desplegable ni se pregunta con una ventana del navegador.
    assert.doesNotMatch(c, /<select|window\.confirm|[^.\w]confirm\(/, f);
  }
  // Tomar un papel del control es solo para quien ve el control.
  assert.match(codigoDe("../src/modules/liquidaciones/FichaPlanilla.jsx"), /const puedeControl = !!puede\?\.\("controlObra\.ver"\);/);
  // Las cuentas siguen viniendo de la base: la pantalla no calcula cuánto resta cada planilla.
  assert.doesNotMatch(codigoDe("../src/modules/liquidaciones/AnticiposEntregados.jsx"), /anticipo_pct\s*\*|\*\s*k\.anticipo_pct/);
});

test("sin anticipos cargados, la planilla igual dice dónde se cargan y lleva al contrato", () => {
  const ficha = codigoDe("../src/modules/liquidaciones/FichaPlanilla.jsx");
  // La caja sale con anticipos y sin ellos: nunca queda la planilla sin decir dónde van.
  assert.match(ficha, /\{hayAnticipos && \(\s*<Caja titulo="ANTICIPOS ENTREGADOS"/);
  assert.match(ficha, /\{!hayAnticipos && \(\s*<Caja titulo="ANTICIPOS ENTREGADOS"/);
  assert.match(ficha, /Este contrato no tiene anticipos cargados, así que esta planilla no resta ninguno\./);
  assert.match(ficha, /onClick=\{\(\) => onAbrirContrato\(k\.id\)\}>\s*\{oficina \? "Cargar los anticipos en el contrato" : "Ver el contrato"\}/);
});

test("lo del CDE queda como estaba: el botón «Enlace del Externo» y lo que su vista lee", () => {
  const ficha = codigoDe("../src/modules/liquidaciones/FichaPlanilla.jsx");
  assert.match(ficha, /const EnlaceDelExterno = lazy\(\(\) => import\("\.\.\/documentos\/liquidacion\/EnlaceDelExterno"\)\);/);
  assert.match(ficha, /\{oficina && puede\?\.\("cde\.ver"\) && <Boton tono="borde" onClick=\{\(\) => setEnlace\(true\)\}>Enlace del Externo<\/Boton>\}/);
  // La vista del Externo sigue leyendo estos datos: la 242 los mantiene.
  const sql = codigoDe(SQL);
  for (const campo of ["'anticipo_total'", "'amortizado'", "'contrato_total'"]) assert.ok(sql.includes(campo), campo);
  assert.match(sql, /anticipo_pagado = /);
});
