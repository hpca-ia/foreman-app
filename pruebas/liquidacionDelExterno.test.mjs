// El enlace del Externo en Liquidaciones (CDE).
//
// Hernán, 26/12/2026: «En Dodne está el módulo de liquidaciones ? Está pueden
// verla residente y también exterinos si compartimos un link.» Aprobó el diseño
// ese día con un «Si.».
//
// Un Externo abre su enlace sin cuenta ni PIN. Lo que ve lo decide el servidor
// en cada pedido, y acá hay plata: si esa cuenta falla, un proveedor lee el
// contrato de otro, o el precio del presupuesto, o una planilla que todavía se
// está cargando. Un error así no se ve en la pantalla del equipo: por eso estas
// reglas no se dejan a ojo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import liquidacionDelExterno, {
  ES_DE_LA_LIQUIDACION, SE_VE, seVe, contratoQueVe, planillaQueVe, contratosDelAcceso, liquidacionesDelExterno,
} from "../api/_liquidacionDelExterno.js";
import {
  diaDe, tituloDelContrato, estadoDice, queFaltaDice, loQueVale, enPreparacionDice, cifrasDelContrato, rubrosDeLaPlanilla,
  adicionalesDe, descuentosDe, loQueSePaga, aprobacionesDice, venceEnTreintaDias, enlaceDice, ultimaAperturaDice,
} from "../src/modules/documentos/liquidacion/reglasDelEnlace.js";
import { hojaDeLiquidacion } from "../src/modules/liquidaciones/hoja.js";
import { plata, estadoDe } from "../src/modules/liquidaciones/reglas.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const sinComentarios = texto => texto.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*--.*$/gm, "");

// ── La obra de las pruebas (todo inventado) ──
// El proyecto 15 es la obra 77. Ahí hay dos contratos: el 5 (CT-01, de Pinturas del Sur) y el 6 (CT-02, de otro
// proveedor). El contrato 8 es de otro proyecto (obra 88) y el 9 está anulado.
const SECRETO = "SECRETO";
const contrato5 = {
  id: 5, obra_id: 77, codigo: "CT-01", objeto: "Pintura interior y exterior", fecha: "2026-11-02", proveedor_nombre: "Pinturas del Sur", proveedor_ruc: "0999999999001",
  anticipo_pct: 30, garantia_pct: 5, iva_pct: 15, estado: "vigente", anticipo_pagado: 3000, anticipo_fecha: "2026-11-05",
  oferta_path: `${SECRETO}/oferta.pdf`, anticipo_referencia: `${SECRETO}-transferencia`, anticipo_factura_id: 9911, anticipo_tr: 9912,
  creado_por: 3, creado_nombre: `${SECRETO} quien lo cargó`, created_at: "2026-11-02T15:00:00Z", organizacion_id: 1,
};
const cuenta = (planilla_id, numero, estado, mas = {}) => ({
  planilla_id, numero, estado, es_final: false, base: 1000, iva: 150, valor: 1150, garantia: 50, anticipo: 300, total: 800,
  adicionales: 0, adicionales_iva: 0, descuentos: 0, devolucion: 0, saldo_anterior: 0, total_a_pagar: 800, pagado: null, ...mas,
});
// La 1 se pagó, la 2 está aprobada por la oficina, la 3 enviada, la 4 en borrador y la 5 anulada.
const planillasDel5 = [
  { id: 11, contrato_id: 5, numero: 1, desde: "2026-11-01", hasta: "2026-11-15", es_final: false, estado: "pagada", pagado: 800, pago_fecha: "2026-11-20", residente_at: "2026-11-16T15:00:00Z", oficina_at: "2026-11-17T15:00:00Z" },
  { id: 12, contrato_id: 5, numero: 2, desde: "2026-11-16", hasta: "2026-11-30", es_final: false, estado: "revisada_oficina", pagado: null, pago_fecha: null, residente_at: "2026-12-01T15:00:00Z", oficina_at: "2026-12-02T15:00:00Z" },
  { id: 13, contrato_id: 5, numero: 3, desde: "2026-12-01", hasta: "2026-12-15", es_final: false, estado: "enviada", pagado: null, pago_fecha: null, residente_at: null, oficina_at: null },
  { id: 14, contrato_id: 5, numero: 4, desde: "2026-12-16", hasta: "2026-12-31", es_final: false, estado: "borrador", pagado: null, pago_fecha: null, residente_at: null, oficina_at: null },
  { id: 15, contrato_id: 5, numero: 5, desde: null, hasta: null, es_final: false, estado: "anulada", pagado: null, pago_fecha: null, residente_at: null, oficina_at: null },
];
// Lo que devuelve liq_contrato: las cuentas no traen las anuladas, y el borrador sí trae plata.
const detalleDel5 = {
  contrato: contrato5, total: 10000, anticipo_total: 3000,
  planillas: [cuenta(11, 1, "pagada", { pagado: 800 }), cuenta(12, 2, "revisada_oficina"), cuenta(13, 3, "enviada", { total_a_pagar: 1015 }), cuenta(14, 4, "borrador", { base: 7777.77, total_a_pagar: 7777.77 })],
  amortizado: 600, garantia_retenida: 100, liquidado: 2000,
  rubros: [{ id: 51, descripcion: `${SECRETO} rubro del contrato`, obra_rubro_id: 4242, cantidad: 100, precio_unitario: 10 }],
  en_uso: true,
};

// La planilla 3, como la devuelve liq_planilla: con todo lo que ve el equipo.
const planilla13 = {
  id: 13, contrato_id: 5, numero: 3, desde: "2026-12-01", hasta: "2026-12-15", es_final: false, devuelve_garantia: false, estado: "enviada",
  actividades: "Pintura de la planta alta.", observaciones: "Sin novedades.", pagado: null, pago_fecha: null,
  residente_id: 4, residente_nombre: "Arq. Vera", residente_at: null, oficina_id: null, oficina_nombre: null, oficina_at: null,
  observada_texto: `${SECRETO} con qué se observó`, observada_nombre: `${SECRETO} quién observó`, observada_at: "2026-12-10T15:00:00Z",
  pago_referencia: `${SECRETO}-pago`, pago_factura_id: 9921, pago_tr: 9922, pagado_por: 3, pagado_nombre: `${SECRETO} quién pagó`,
  creado_por: 3, creado_nombre: `${SECRETO} quién la cargó`, tareas: [`${SECRETO} tarea interna`], organizacion_id: 1,
};
const rubro = (id, orden, descripcion, mas = {}) => ({
  id, orden, es_titulo: false, descripcion, unidad: "m2", contratado: 100, precio_unitario: 10, obra_rubro_id: 4242, linea_id: 6000 + id,
  por_planilla: [{ numero: 1, cantidad: 10, valor: 100 }, { numero: 2, cantidad: 5, valor: 50 }, { numero: 3, cantidad: 2, valor: 20 }],
  acumulado: 17, saldo: 83, esta: 2, valor_esta: 20, valor_acumulado: 170, pasa: false,
  respaldos: [{ id: 1, nombre: `${SECRETO} respaldo.pdf`, storage_path: `${SECRETO}/respaldo.pdf` }], ...mas,
});
const delaPlanilla13 = () => ({
  planilla: { ...planilla13 },
  contrato: { ...contrato5 },
  cuentas: [
    cuenta(11, 1, "pagada", { pagado: 800 }), cuenta(12, 2, "revisada_oficina"),
    cuenta(13, 3, "enviada", { adicionales: 200, adicionales_iva: 30, descuentos: 40, saldo_anterior: 25, total_a_pagar: 1015 }),
  ],
  rubros: [
    { id: 50, orden: 1, es_titulo: true, descripcion: "PLANTA ALTA", unidad: null, contratado: 0, precio_unitario: 0, obra_rubro_id: null, linea_id: null, por_planilla: [], acumulado: 0, saldo: 0, esta: 0, valor_esta: 0, valor_acumulado: 0, pasa: false, respaldos: [] },
    rubro(51, 2, "Pintura de paredes"),
    rubro(52, 3, "Pintura de tumbados", { esta: 0, valor_esta: 0, por_planilla: [{ numero: 1, cantidad: 10, valor: 100 }, { numero: 2, cantidad: 5, valor: 50 }, { numero: 3, cantidad: 0, valor: 0 }], acumulado: 15, saldo: 85, valor_acumulado: 150 }),
    { id: 53, orden: 4, es_titulo: true, descripcion: "PLANTA BAJA", unidad: null, contratado: 0, precio_unitario: 0, obra_rubro_id: null, linea_id: null, por_planilla: [], acumulado: 0, saldo: 0, esta: 0, valor_esta: 0, valor_acumulado: 0, pasa: false, respaldos: [] },
    rubro(54, 5, "Pintura de fachada", { esta: 0, valor_esta: 0, por_planilla: [], acumulado: 0, saldo: 100, valor_acumulado: 0 }),
  ],
  otras: [
    { id: 71, planilla_id: 13, tipo: "adicional", orden: 1, descripcion: "Resane de una pared", unidad: "m2", cantidad: 20, precio_unitario: 10, valor: null, contrato_rubro_id: null, obra_rubro_id: 4243,
      valor_calculado: 200, iva: 30, precio_aprobado_at: "2026-12-12T15:00:00Z", precio_aprobado_nombre: "Arq. Vera", precio_aprobado_por: 4, respaldos: [{ id: 2, nombre: "foto.jpg", storage_path: `${SECRETO}/foto.jpg` }] },
    { id: 72, planilla_id: 13, tipo: "descuento", orden: 1, descripcion: "Material entregado por la obra", unidad: null, cantidad: 0, precio_unitario: 0, valor: 40, contrato_rubro_id: null, obra_rubro_id: null,
      valor_calculado: 40, iva: 0, respaldos: [] },
  ],
  anexos: [{ id: 3, nombre: `${SECRETO} anexo.pdf`, storage_path: `${SECRETO}/anexo.pdf` }],
  historial: [{ id: 1, texto: `${SECRETO} historial`, autor_nombre: `${SECRETO} autor` }],
  falta: [`${SECRETO} qué falta`],
  anticipo_total: 3000, contrato_total: 10000,
});

// Una base de mentira que entiende los pocos pedidos que hace el servidor. Respeta los filtros y devuelve SOLO
// las columnas pedidas: si el servidor se olvida de un filtro o de una columna, la prueba lo nota.
function baseDeMentira({ atados = [], contratos = [], planillas = [], leads = [{ id: 15, obra_id: 77, nombre: "Casa Mora" }], detalles = {}, abiertas = {}, falla = false } = {}) {
  const pedidos = [];
  const tablas = { liq_contrato_accesos: atados, liq_contratos: contratos, liq_planillas: planillas, leads };
  const responde = datos => ({ ok: true, status: 200, json: async () => datos });
  const leerDeMentira = async (ruta, op = {}) => {
    pedidos.push(ruta);
    if (falla === "explota") throw new Error("se cayó la base");
    if (falla === "sin tablas") return { ok: false, status: 404, json: async () => ({ message: "relation does not exist" }) };
    if (ruta.startsWith("rpc/")) {
      const cuerpo = JSON.parse(op.body || "{}");
      if (ruta === "rpc/liq_contrato") return responde(detalles[cuerpo.p_contrato] ?? null);
      if (ruta === "rpc/liq_planilla") return responde(abiertas[cuerpo.p_planilla] ?? null);
      throw new Error(`la base de mentira no conoce ${ruta}`);
    }
    const [tabla, consulta = ""] = ruta.split("?");
    if (!tablas[tabla]) throw new Error(`la base de mentira no conoce la tabla ${tabla}`);
    let filas = [...tablas[tabla]], columnas = null;
    for (const parte of consulta.split("&").filter(Boolean)) {
      const [campo, valor] = [parte.slice(0, parte.indexOf("=")), parte.slice(parte.indexOf("=") + 1)];
      if (campo === "select") { columnas = valor.split(","); continue; }
      if (campo === "order" || campo === "limit") continue;
      if (valor.startsWith("eq.")) filas = filas.filter(f => String(f[campo]) === valor.slice(3));
      else if (valor.startsWith("neq.")) filas = filas.filter(f => String(f[campo]) !== valor.slice(4));
      else if (valor.startsWith("in.(")) { const lista = valor.slice(4, -1).split(","); filas = filas.filter(f => lista.includes(String(f[campo]))); }
      else throw new Error(`la base de mentira no entiende ${parte}`);
    }
    return responde(columnas ? filas.map(f => Object.fromEntries(columnas.map(c => [c, f[c]]))) : filas);
  };
  return { leer: leerDeMentira, pedidos };
}
const laObra = (mas = {}) => baseDeMentira({
  atados: [{ id: 1, contrato_id: 5, acceso_id: 31 }, { id: 2, contrato_id: 8, acceso_id: 31 }, { id: 3, contrato_id: 9, acceso_id: 31 }, { id: 4, contrato_id: 6, acceso_id: 32 }],
  contratos: [contrato5, { ...contrato5, id: 6, codigo: "CT-02" }, { ...contrato5, id: 8, obra_id: 88, codigo: "CT-08" }, { ...contrato5, id: 9, codigo: "CT-09", estado: "anulado" }],
  planillas: [...planillasDel5, { id: 21, contrato_id: 6, numero: 1, estado: "enviada" }],
  leads: [{ id: 15, obra_id: 77, nombre: "Casa Mora" }, { id: 16, obra_id: 88, nombre: "Otra obra" }],
  detalles: { 5: detalleDel5, 6: { ...detalleDel5, contrato: { ...contrato5, id: 6, codigo: "CT-02" }, planillas: [] } },
  abiertas: { 13: delaPlanilla13(), 14: { ...delaPlanilla13(), planilla: { ...planilla13, id: 14, numero: 4, estado: "borrador" } }, 21: { ...delaPlanilla13(), planilla: { ...planilla13, id: 21, contrato_id: 6 }, contrato: { ...contrato5, id: 6 } } },
  ...mas,
});
const sur = { id: 31, lead_id: 15, nombre: "Pinturas del Sur" };   // le mostraron el contrato 5 (y, mal atados, el 8 y el 9)
const otro = { id: 32, lead_id: 15, nombre: "Otro proveedor" };    // le mostraron el contrato 6
const nadie = { id: 33, lead_id: 15, nombre: "Ing. Pérez" };       // tiene enlace, pero ningún contrato
const respuesta = () => { const r = { codigo: 0, cuerpo: null }; r.status = c => { r.codigo = c; return r; }; r.json = d => { r.cuerpo = d; return r; }; return r; };

// ── Qué pedidos son de Liquidaciones ──

test("De la página del Externo, solo abrir una planilla es un pedido de Liquidaciones", () => {
  assert.equal(ES_DE_LA_LIQUIDACION("liq-planilla"), true);
  for (const que of ["ver", "archivo", "comentar", "subir-permiso", "subir-listo", "entrega-foto", "", undefined]) assert.equal(ES_DE_LA_LIQUIDACION(que), false, String(que));
});

// ── Desde cuándo se ve una planilla ──

test("Una planilla se le muestra desde que se envía a revisión; en borrador o anulada, no", () => {
  for (const e of ["enviada", "aprobada_residente", "revisada_oficina", "aprobada_fiscalizador", "lista_para_pago", "pagada"]) assert.equal(seVe(e), true, e);
  for (const e of ["borrador", "anulada", "", undefined, "otra"]) assert.equal(seVe(e), false, String(e));
  assert.equal(SE_VE.length, 6);
});

// ── El contrato ──

test("Del contrato salen sus totales y la lista de las planillas ya enviadas, la más nueva arriba", () => {
  const c = contratoQueVe(detalleDel5, planillasDel5);
  assert.equal(c.contrato.codigo, "CT-01");
  assert.equal(c.contratado, 10000);
  assert.equal(c.liquidado, 2000);
  assert.equal(c.por_liquidar, 8000);
  assert.deepEqual(c.anticipo, { total: 3000, fecha: "2026-11-05", amortizado: 600, por_amortizar: 2400 });
  assert.equal(c.garantia_retenida, 100);
  assert.deepEqual(c.planillas.map(p => p.numero), [3, 2, 1]);
  assert.deepEqual(c.planillas.map(p => p.total_a_pagar), [1015, 800, 800]);
  assert.equal(c.planillas[2].pagado, 800);
  assert.equal(c.planillas[2].pago_fecha, "2026-11-20");
});

test("Una planilla en borrador sale solo con su número: ni su plata ni su período", () => {
  const c = contratoQueVe(detalleDel5, planillasDel5);
  assert.deepEqual(c.en_preparacion, [4]);
  assert.ok(!c.planillas.some(p => p.id === 14 || p.numero === 4));
  const todo = JSON.stringify(c);
  assert.ok(!todo.includes("7777.77"), "la plata del borrador no viaja");
  assert.ok(!todo.includes("2026-12-16"), "el período del borrador no viaja");
});

test("Una planilla anulada no sale, ni como «en preparación»", () => {
  const c = contratoQueVe(detalleDel5, planillasDel5);
  assert.ok(!c.planillas.some(p => p.numero === 5));
  assert.ok(!c.en_preparacion.includes(5));
});

test("Del contrato no viaja la oferta, ni con qué se pagó el anticipo, ni quién lo cargó, ni sus rubros del presupuesto", () => {
  const todo = JSON.stringify(contratoQueVe(detalleDel5, planillasDel5));
  assert.ok(!todo.includes(SECRETO), todo);
  for (const campo of ["obra_id", "oferta_path", "anticipo_referencia", "anticipo_factura_id", "anticipo_tr", "creado_por", "creado_nombre", "organizacion_id", "obra_rubro_id", "rubros", "en_uso"]) {
    assert.ok(!todo.includes(`"${campo}"`), campo);
  }
});

test("Un contrato anulado no se le muestra, y uno que no existe tampoco", () => {
  assert.equal(contratoQueVe({ ...detalleDel5, contrato: { ...contrato5, estado: "anulado" } }, planillasDel5), null);
  assert.equal(contratoQueVe(null, planillasDel5), null);
  assert.equal(contratoQueVe({}, []), null);
});

test("Un contrato sin anticipo o sin fondo de garantía no muestra esos renglones", () => {
  const c = contratoQueVe({ ...detalleDel5, contrato: { ...contrato5, anticipo_pct: null, garantia_pct: null, anticipo_pagado: null }, anticipo_total: 0, amortizado: 0, garantia_retenida: 0 }, planillasDel5);
  assert.equal(c.anticipo, null);
  assert.equal(c.garantia_retenida, null);
});

// EL ANTICIPO ES LO ENTREGADO, NO UN % DEL CONTRATO (242 de ADMIN, 28/12/2026). `anticipo_total`
// es la suma de lo que se le entregó, y cada contrato elige cómo lo descuenta: un % de cada
// planilla, o «todo en la planilla que sigue», que no tiene % (`anticipo_pct` vacío).
test("Un contrato con % pero sin nada entregado ni amortizado no dice que recibió un anticipo", () => {
  const c = contratoQueVe({ ...detalleDel5, contrato: { ...contrato5, anticipo_pagado: null, anticipo_fecha: null }, anticipo_total: 0, amortizado: 0 }, planillasDel5);
  assert.equal(c.anticipo, null);
});

test("Un contrato SIN % que amortiza «todo en la planilla que sigue» muestra el anticipo que se le entregó", () => {
  const c = contratoQueVe({ ...detalleDel5, contrato: { ...contrato5, anticipo_pct: null }, anticipo_total: 3000, amortizado: 1150 }, planillasDel5);
  assert.deepEqual(c.anticipo, { total: 3000, fecha: "2026-11-05", amortizado: 1150, por_amortizar: 1850 });
  const filas = cifrasDelContrato(c);
  assert.equal(filas[3].texto, "Anticipo recibido");
  assert.equal(filas[3].valor, plata(3000));
  assert.equal(filas[3].nota, `Amortizado ${plata(1150)} · por amortizar ${plata(1850)}`);
});

test("Lo amortizado se muestra aunque lo entregado ya no figure, y lo que falta nunca es negativo", () => {
  const c = contratoQueVe({ ...detalleDel5, anticipo_total: 0, amortizado: 600 }, planillasDel5);
  assert.deepEqual(c.anticipo, { total: 0, fecha: "2026-11-05", amortizado: 600, por_amortizar: 0 });
});

// ── Una planilla abierta ──

test("De la planilla viaja lo de la hoja de liquidación, y nada más", () => {
  const todo = JSON.stringify(planillaQueVe(delaPlanilla13()));
  assert.ok(!todo.includes(SECRETO), todo);
  for (const campo of ["observada_texto", "observada_nombre", "observada_at", "pago_referencia", "pago_factura_id", "pago_tr", "pagado_por", "pagado_nombre", "creado_por", "creado_nombre",
    "tareas", "organizacion_id", "obra_id", "obra_rubro_id", "linea_id", "respaldos", "storage_path", "anexos", "historial", "falta", "oferta_path", "anticipo_referencia", "anticipo_tr",
    "residente_id", "oficina_id", "precio_aprobado_por", "contrato_rubro_id"]) {
    assert.ok(!todo.includes(`"${campo}"`), campo);
  }
});

test("El PDF del Externo es la misma hoja que baja el equipo: con lo que recibe se arma igual", () => {
  const completa = delaPlanilla13();
  assert.deepEqual(hojaDeLiquidacion(planillaQueVe(completa), { proyecto: "Casa Mora" }), hojaDeLiquidacion(completa, { proyecto: "Casa Mora" }));
  // Y con una planilla ya pagada y aprobada, que usa más casilleros de la hoja.
  const pagada = delaPlanilla13();
  Object.assign(pagada.planilla, { estado: "pagada", pagado: 1015, pago_fecha: "2026-12-20", residente_at: "2026-12-16T15:00:00Z", oficina_nombre: "Arq. Cueva", oficina_at: "2026-12-17T15:00:00Z", es_final: true, devuelve_garantia: true });
  pagada.cuentas[2] = { ...pagada.cuentas[2], estado: "pagada", pagado: 1015, es_final: true, devolucion: 150 };
  assert.deepEqual(hojaDeLiquidacion(planillaQueVe(pagada), { proyecto: "Casa Mora" }), hojaDeLiquidacion(pagada, { proyecto: "Casa Mora" }));
});

test("Sin ninguna anterior en borrador, los números de la planilla son los de la base, sin tocar", () => {
  const completa = delaPlanilla13();
  // Un acumulado que no es la suma de las columnas: si el servidor recalculara, cambiaría.
  completa.rubros[1] = { ...completa.rubros[1], acumulado: 123.45, saldo: -23.45, valor_acumulado: 1234.5, pasa: true };
  const r = planillaQueVe(completa).rubros[1];
  assert.equal(r.acumulado, 123.45);
  assert.equal(r.saldo, -23.45);
  assert.equal(r.valor_acumulado, 1234.5);
  assert.equal(r.pasa, true);
  assert.equal(r.por_planilla.length, 3);
});

test("Una planilla en borrador, anulada o de un contrato anulado no se abre", () => {
  const con = (estado, contrato = {}) => { const d = delaPlanilla13(); d.planilla.estado = estado; Object.assign(d.contrato, contrato); return planillaQueVe(d); };
  assert.equal(con("borrador"), null);
  assert.equal(con("anulada"), null);
  assert.equal(con("enviada", { estado: "anulado" }), null);
  assert.equal(planillaQueVe(null), null);
  assert.ok(con("enviada"));
});

test("Si una planilla anterior volvió a borrador, no se cuela en la que se abre: ni su columna ni su cantidad", () => {
  const d = delaPlanilla13();
  d.cuentas[1] = cuenta(12, 2, "borrador", { base: 7777.77, total_a_pagar: 7777.77 });
  // «Pintura de paredes»: 10 + 5 (borrador) + 2. Con el borrador pasaba lo contratado (15); sin él, no.
  d.rubros[1] = { ...d.rubros[1], contratado: 15, acumulado: 17, saldo: -2, valor_acumulado: 170, pasa: true };
  const ve = planillaQueVe(d);
  assert.deepEqual(ve.cuentas.map(c => c.numero), [1, 3]);
  assert.ok(!JSON.stringify(ve).includes("7777.77"));
  const r = ve.rubros[1];
  assert.deepEqual(r.por_planilla, [{ numero: 1, cantidad: 10, valor: 100 }, { numero: 3, cantidad: 2, valor: 20 }]);
  assert.equal(r.acumulado, 12);
  assert.equal(r.saldo, 3);
  assert.equal(r.valor_acumulado, 120);
  assert.equal(r.pasa, false);
  assert.equal(r.esta, 2, "lo de esta planilla no cambia");
  // La hoja sale con las columnas de la 1 y de la 3, y sus totales cierran con lo que se muestra.
  const hoja = hojaDeLiquidacion(ve, { proyecto: "Casa Mora" });
  assert.deepEqual(hoja.columnas, ["PLANILLA 1"]);
  assert.equal(hoja.filas[1].cantidadTotal, 12);
});

test("Al sacar una anterior en borrador, las cantidades con decimales no hacen que un rubro «pase» por un error de redondeo", () => {
  const d = delaPlanilla13();
  d.cuentas[1] = cuenta(12, 2, "borrador");
  d.rubros[1] = { ...d.rubros[1], contratado: 0.3, por_planilla: [{ numero: 1, cantidad: 0.1, valor: 1 }, { numero: 2, cantidad: 5, valor: 50 }, { numero: 3, cantidad: 0.2, valor: 2 }] };
  const r = planillaQueVe(d).rubros[1];
  assert.equal(r.acumulado, 0.3);
  assert.equal(r.saldo, 0);
  assert.equal(r.pasa, false);
});

// ── Qué contratos ve cada enlace ──

test("Un Externo ve solo los contratos que el equipo le mostró a su enlace", async () => {
  assert.deepEqual(await contratosDelAcceso(sur, laObra().leer), [5]);
  assert.deepEqual(await contratosDelAcceso(otro, laObra().leer), [6]);
});

test("Sin que el equipo le muestre un contrato, no ve nada de Liquidaciones, y ni se piden los contratos", async () => {
  const base = laObra();
  assert.deepEqual(await contratosDelAcceso(nadie, base.leer), []);
  assert.deepEqual(base.pedidos.filter(p => p.startsWith("liq_contratos")), []);
  assert.deepEqual(await liquidacionesDelExterno(nadie, base.leer), []);
});

test("Un contrato de otro proyecto no sale aunque haya quedado atado al enlace", async () => {
  // El 8 es de la obra 88 y el enlace es del proyecto 15 (obra 77).
  const ids = await contratosDelAcceso(sur, laObra().leer);
  assert.ok(!ids.includes(8));
});

test("Un contrato anulado no sale aunque siga atado al enlace", async () => {
  assert.ok(!(await contratosDelAcceso(sur, laObra().leer)).includes(9));
});

test("Un enlace sin proyecto, o de un proyecto sin obra, no ve ningún contrato", async () => {
  assert.deepEqual(await contratosDelAcceso({ id: 31, lead_id: null }, laObra().leer), []);
  assert.deepEqual(await contratosDelAcceso(null, laObra().leer), []);
  assert.deepEqual(await contratosDelAcceso(sur, laObra({ leads: [{ id: 15, obra_id: null, nombre: "Sin obra" }] }).leer), []);
});

test("En su página le llega su contrato, con sus planillas enviadas y el borrador solo anunciado", async () => {
  const [c, ...mas] = await liquidacionesDelExterno(sur, laObra().leer);
  assert.equal(mas.length, 0);
  assert.equal(c.contrato.codigo, "CT-01");
  assert.deepEqual(c.planillas.map(p => p.numero), [3, 2, 1]);
  assert.deepEqual(c.en_preparacion, [4]);
  assert.ok(!JSON.stringify(c).includes(SECRETO));
});

test("Si la base falla o todavía no tiene las tablas, la página del Externo sale igual, sin Liquidaciones", async () => {
  assert.deepEqual(await liquidacionesDelExterno(sur, laObra({ falla: "explota" }).leer), []);
  assert.deepEqual(await liquidacionesDelExterno(sur, laObra({ falla: "sin tablas" }).leer), []);
});

// ── Abrir una planilla ──

test("Abre una planilla de su contrato que ya se envió", async () => {
  const res = respuesta();
  await liquidacionDelExterno({ body: { planillaId: 13 } }, res, sur, laObra().leer);
  assert.equal(res.codigo, 200);
  assert.equal(res.cuerpo.planilla.planilla.numero, 3);
  assert.ok(!JSON.stringify(res.cuerpo).includes(SECRETO));
});

test("No abre la planilla de un contrato que no le mostraron, y contesta igual que si no existiera", async () => {
  const ajena = respuesta(), inexistente = respuesta();
  await liquidacionDelExterno({ body: { planillaId: 21 } }, ajena, sur, laObra().leer);
  await liquidacionDelExterno({ body: { planillaId: 999 } }, inexistente, sur, laObra().leer);
  assert.equal(ajena.codigo, 404);
  assert.deepEqual(ajena.cuerpo, inexistente.cuerpo);
  assert.equal(inexistente.codigo, 404);
});

test("No abre una planilla en borrador: le dice que está en preparación, sin ningún número", async () => {
  const res = respuesta(), base = laObra();
  await liquidacionDelExterno({ body: { planillaId: 14 } }, res, sur, base.leer);
  assert.equal(res.codigo, 409);
  assert.match(res.cuerpo.error, /en preparación/);
  assert.equal(res.cuerpo.planilla, undefined);
  assert.ok(!base.pedidos.includes("rpc/liq_planilla"), "ni se le piden las cuentas a la base");
});

test("No abre una planilla anulada", async () => {
  const res = respuesta();
  await liquidacionDelExterno({ body: { planillaId: 15 } }, res, sur, laObra().leer);
  assert.equal(res.codigo, 404);
});

test("Un número de planilla raro no llega a la base", async () => {
  for (const planillaId of ["13 or 1=1", "13;drop", null, undefined, -1, 1.5, {}, "abc"]) {
    const res = respuesta(), base = laObra();
    await liquidacionDelExterno({ body: { planillaId } }, res, sur, base.leer);
    assert.equal(res.codigo, 404, String(planillaId));
    assert.deepEqual(base.pedidos, [], String(planillaId));
  }
});

// ── Cómo se dice cada cosa en la página del Externo ──

test("Los estados se llaman igual que en FOREMAN", () => {
  for (const estado of SE_VE) assert.deepEqual(estadoDice({ estado, pagado: 800, total_a_pagar: 800 }), estadoDe({ estado, pagado: 800, total_a_pagar: 800 }), estado);
  assert.equal(estadoDice({ estado: "enviada" }).texto, "Enviada");
  assert.equal(estadoDice({ estado: "aprobada_residente" }).texto, "Aprobada por el residente");
  assert.equal(estadoDice({ estado: "revisada_oficina" }).texto, "Aprobada");
  assert.equal(estadoDice({ estado: "lista_para_pago" }).texto, "Lista para pago");
  assert.equal(estadoDice({ estado: "pagada", pagado: 500, total_a_pagar: 800 }).texto, "Pagada en parte");
});

test("Mientras no termina de aprobarse, dice qué visto falta", () => {
  assert.equal(queFaltaDice({ estado: "enviada" }), "Falta el visto del residente.");
  assert.equal(queFaltaDice({ estado: "aprobada_residente" }), "Falta el visto de la oficina.");
  for (const estado of ["revisada_oficina", "lista_para_pago", "pagada"]) assert.equal(queFaltaDice({ estado }), "", estado);
});

test("En la lista, una planilla dice cuánto es a pagar; pagada, cuándo y cuánto", () => {
  assert.deepEqual(loQueVale({ estado: "enviada", total_a_pagar: 1015 }), { texto: "A pagar", valor: plata(1015), nota: "" });
  assert.deepEqual(loQueVale({ estado: "pagada", total_a_pagar: 800, pagado: 800, pago_fecha: "2026-11-20" }), { texto: "Pagada el 20 de noviembre de 2026", valor: plata(800), nota: "" });
  assert.deepEqual(loQueVale({ estado: "pagada", total_a_pagar: 800, pagado: null, pago_fecha: null }), { texto: "Pagada", valor: plata(800), nota: "" });
  // Pagada en parte: va lo que se pagó, y una nota dice de cuánto y qué pasa con lo que falta.
  assert.deepEqual(loQueVale({ estado: "pagada", total_a_pagar: 800, pagado: 500, pago_fecha: "2026-11-20" }),
    { texto: "Pagada el 20 de noviembre de 2026", valor: plata(500), nota: `Se pagaron ${plata(500)} de ${plata(800)}: lo que falta pasa a la planilla siguiente.` });
});

test("La planilla en borrador se anuncia con su número y nada más", () => {
  assert.equal(enPreparacionDice(4), "Planilla N° 4 · en preparación: se va a ver cuando se envíe a revisión.");
});

test("«Tu contrato» dice lo contratado, lo liquidado, lo que falta, el anticipo y la garantía", () => {
  const filas = cifrasDelContrato(contratoQueVe(detalleDel5, planillasDel5));
  assert.deepEqual(filas.map(f => f.texto), ["Contratado", "Liquidado y aprobado", "Por liquidar", "Anticipo recibido", "Fondo de garantía retenido"]);
  assert.deepEqual(filas.map(f => f.valor), [plata(10000), plata(2000), plata(8000), plata(3000), plata(100)]);
  assert.equal(filas[3].nota, `Amortizado ${plata(600)} · por amortizar ${plata(2400)}`);
  assert.equal(tituloDelContrato(contrato5), "CT-01 · Pintura interior y exterior");
  assert.equal(tituloDelContrato({ codigo: "CT-07", objeto: "" }), "CT-07");
  assert.deepEqual(cifrasDelContrato(null), []);
});

test("Un anticipo que todavía no se entregó no aparece en «Tu contrato», tenga o no un % el contrato", () => {
  const sinEntregar = cifrasDelContrato(contratoQueVe({ ...detalleDel5, contrato: { ...contrato5, anticipo_pagado: null }, anticipo_total: 0, amortizado: 0 }, planillasDel5));
  assert.deepEqual(sinEntregar.map(f => f.texto), ["Contratado", "Liquidado y aprobado", "Por liquidar", "Fondo de garantía retenido"]);
  const sinNada = cifrasDelContrato(contratoQueVe({ ...detalleDel5, contrato: { ...contrato5, anticipo_pct: null, garantia_pct: null }, anticipo_total: 0, amortizado: 0 }, planillasDel5));
  assert.deepEqual(sinNada.map(f => f.texto), ["Contratado", "Liquidado y aprobado", "Por liquidar"]);
});

test("En la planilla abierta van solo los rubros que tienen cantidad en ESTA planilla, con el título de su capítulo", () => {
  const filas = rubrosDeLaPlanilla(planillaQueVe(delaPlanilla13()));
  // «Pintura de tumbados» no tiene cantidad en esta planilla; «PLANTA BAJA» queda sin rubros y no se nombra.
  assert.deepEqual(filas.map(f => f.titulo ?? f.descripcion), ["PLANTA ALTA", "Pintura de paredes"]);
  assert.deepEqual({ cantidad: filas[1].cantidad, precio: filas[1].precio, valor: filas[1].valor, contratado: filas[1].contratado, acumulado: filas[1].acumulado, saldo: filas[1].saldo },
    { cantidad: 2, precio: 10, valor: 20, contratado: 100, acumulado: 17, saldo: 83 });
  assert.deepEqual(rubrosDeLaPlanilla(null), []);
});

test("Los trabajos adicionales y los descuentos van cada uno en su lista", () => {
  const ve = planillaQueVe(delaPlanilla13());
  assert.deepEqual(adicionalesDe(ve).map(l => l.descripcion), ["Resane de una pared"]);
  assert.deepEqual(descuentosDe(ve).map(l => l.descripcion), ["Material entregado por la obra"]);
  assert.equal(adicionalesDe(ve)[0].valor_calculado, 200);
  assert.equal(adicionalesDe(ve)[0].iva, 30);
});

test("«Lo que se paga»: cada renglón con su signo, y sumados dan el total que calculó la base", () => {
  const pago = loQueSePaga(planillaQueVe(delaPlanilla13()));
  assert.deepEqual(pago.renglones, [
    { texto: "Planilla sin IVA", valor: 1000 },
    { texto: "IVA 15 %", valor: 150 },
    { texto: "Fondo de garantía 5 %", valor: -50 },
    { texto: "Amortización del anticipo", valor: -300 },
    { texto: "Trabajos adicionales, con IVA", valor: 230 },
    { texto: "Descuentos del período", valor: -40 },
    { texto: "Saldo de planillas anteriores", valor: 25 },
  ]);
  assert.equal(pago.total, 1015);
  assert.equal(pago.renglones.reduce((s, r) => s + r.valor, 0), pago.total);
  assert.equal(pago.pagado, null);
});

test("«Lo que se paga» de un contrato SIN % que amortiza «todo en la planilla que sigue» nombra la amortización, y la cuenta cierra", () => {
  // Se le entregaron 3.000 y el contrato no tiene %: la planilla 1 amortiza todo lo que puede.
  const d = delaPlanilla13();
  Object.assign(d.contrato, { anticipo_pct: null });
  const pago = loQueSePaga(planillaQueVe(d));
  assert.deepEqual(pago.renglones.find(r => r.texto === "Amortización del anticipo"), { texto: "Amortización del anticipo", valor: -300 });
  assert.equal(pago.renglones.reduce((s, r) => s + r.valor, 0), pago.total);
});

test("La amortización se nombra por lo entregado o lo amortizado, no por el % del contrato", () => {
  const con = (cambios, cuentas) => {
    const d = delaPlanilla13();
    Object.assign(d.contrato, cambios.contrato || {});
    if ("anticipo_total" in cambios) d.anticipo_total = cambios.anticipo_total;
    if (cuentas) d.cuentas = cuentas;
    return loQueSePaga(planillaQueVe(d)).renglones.map(r => r.texto).includes("Amortización del anticipo");
  };
  const enCero = { anticipo: 0, total: 1100, total_a_pagar: 1100 };
  // Con % y sin nada entregado ni amortizado, en ninguna planilla: no se nombra.
  assert.equal(con({ anticipo_total: 0 }, [cuenta(11, 1, "pagada", enCero), cuenta(12, 2, "revisada_oficina", enCero), cuenta(13, 3, "enviada", enCero)]), false);
  // Sin %, con algo entregado que esta planilla todavía no amortiza: se nombra, en cero.
  assert.equal(con({ contrato: { anticipo_pct: null }, anticipo_total: 3000 }, [cuenta(11, 1, "pagada", enCero), cuenta(12, 2, "revisada_oficina", enCero), cuenta(13, 3, "enviada", enCero)]), true);
  // Sin % y ya sin nada entregado a la vista, pero una planilla anterior amortizó: se nombra.
  assert.equal(con({ contrato: { anticipo_pct: null }, anticipo_total: 0 }, [cuenta(11, 1, "pagada"), cuenta(12, 2, "revisada_oficina", enCero), cuenta(13, 3, "enviada", enCero)]), true);
});

test("«Lo que se paga» de un contrato sin anticipo ni garantía no nombra esos renglones, y una pagada dice cuánto se pagó", () => {
  const d = delaPlanilla13();
  Object.assign(d.contrato, { anticipo_pct: null, garantia_pct: null });
  d.anticipo_total = 0;
  Object.assign(d.planilla, { estado: "pagada", pagado: 900 });
  d.cuentas = [cuenta(11, 1, "pagada", { garantia: 0, anticipo: 0, total: 1150, total_a_pagar: 1150, pagado: 1150 }), cuenta(12, 2, "revisada_oficina", { garantia: 0, anticipo: 0, total: 1150, total_a_pagar: 1150 }), d.cuentas[2]];
  d.cuentas[2] = cuenta(13, 3, "pagada", { garantia: 0, anticipo: 0, total: 1150, total_a_pagar: 1150, pagado: 900 });
  const pago = loQueSePaga(planillaQueVe(d));
  assert.deepEqual(pago.renglones.map(r => r.texto), ["Planilla sin IVA", "IVA 15 %"]);
  assert.equal(pago.total, 1150);
  assert.equal(pago.pagado, 900);
});

test("Dice quién ya aprobó y cuándo, con el día de Ecuador", () => {
  assert.equal(aprobacionesDice({ estado: "enviada" }), "Enviada a revisión. Falta el visto del residente.");
  assert.equal(aprobacionesDice({ estado: "aprobada_residente", residente_at: "2026-12-02T15:00:00Z" }), "Aprobada por el residente el 2 de diciembre de 2026. Falta el visto de la oficina.");
  assert.equal(aprobacionesDice({ estado: "revisada_oficina", residente_at: "2026-12-02T15:00:00Z", oficina_at: "2026-12-03T15:00:00Z" }),
    "Aprobada por el residente el 2 de diciembre de 2026 y por la oficina el 3 de diciembre de 2026.");
  // Las 02:30 del 4 en Londres todavía son el 3 en Ecuador.
  assert.equal(diaDe("2026-12-04T02:30:00Z"), "2026-12-03");
  assert.equal(diaDe(null), "");
  assert.equal(diaDe("no es una fecha"), "");
});

// ── El panel del equipo ──

test("Un enlace nuevo nace con 30 días", () => {
  assert.equal(venceEnTreintaDias("2026-12-26"), "2027-01-25");
  assert.equal(venceEnTreintaDias("2027-01-31"), "2027-03-02");
  assert.equal(venceEnTreintaDias("2028-02-01"), "2028-03-02"); // año bisiesto
  assert.equal(venceEnTreintaDias(""), "");
});

test("El panel dice en qué está el enlace de cada Externo: vale todo el día en que vence", () => {
  assert.deepEqual(enlaceDice({ vence_el: "2027-01-25", cortado_at: null }, "2026-12-26"), { vale: true, dice: "Ya tiene enlace en este proyecto · vale hasta el 25 de enero de 2027" });
  assert.equal(enlaceDice({ vence_el: "2026-12-26" }, "2026-12-26").vale, true);
  assert.deepEqual(enlaceDice({ vence_el: "2026-12-25" }, "2026-12-26"), { vale: false, dice: "Su enlace venció el 25 de diciembre de 2026" });
  assert.deepEqual(enlaceDice({ vence_el: "2027-01-25", cortado_at: "2026-12-20T15:00:00Z" }, "2026-12-26"), { vale: false, dice: "Su enlace está desactivado: no abre" });
  assert.equal(enlaceDice({ vence_el: null }, "2026-12-26").dice, "Ya tiene enlace en este proyecto · sin vencimiento");
});

test("El panel dice cuándo abrió el enlace por última vez, o que todavía no lo abrió", () => {
  assert.equal(ultimaAperturaDice({ ultima_apertura_at: "2026-12-04T15:00:00Z" }), "Abrió el enlace por última vez el 4 de diciembre de 2026");
  assert.equal(ultimaAperturaDice({ ultima_apertura_at: null }), "Todavía no abrió el enlace");
});

// ── Cómo está enganchado ──

test("El servidor atiende lo de Liquidaciones recién después de comprobar la llave del enlace", () => {
  const externo = sinComentarios(leer("../api/_externo.js"));
  assert.match(externo, /import liquidacionDelExterno, \{ ES_DE_LA_LIQUIDACION, liquidacionesDelExterno \} from "\.\/_liquidacionDelExterno\.js";/);
  const comprueba = externo.indexOf("porQueNoSirve(acceso");
  const atiende = externo.indexOf("if (ES_DE_LA_LIQUIDACION(que)) return liquidacionDelExterno(req, res, acceso);");
  assert.ok(comprueba > 0 && atiende > comprueba, "primero la llave, después el pedido");
  assert.match(externo, /const liquidaciones = await liquidacionesDelExterno\(acceso\);/);
  assert.match(externo, /entregas, liquidaciones \}\);/);
});

test("Lo de Liquidaciones del servidor no trae nada de la pantalla y pide las columnas por su nombre", () => {
  const servidor = sinComentarios(leer("../api/_liquidacionDelExterno.js"));
  assert.deepEqual([...servidor.matchAll(/^import .* from "(.*)";$/gm)].map(m => m[1]), ["./_supabase.js"]);
  assert.ok(!/select=\*/.test(servidor), "nunca todas las columnas");
  assert.ok(!/method: "(PATCH|DELETE|PUT)"/.test(servidor), "el Externo no cambia nada");
  // Lo único que se llama con POST son las dos funciones de la base que hacen las cuentas, que solo leen.
  assert.deepEqual([...servidor.matchAll(/llamar\(leer, "(\w+)"/g)].map(m => m[1]).sort(), ["liq_contrato", "liq_planilla"]);
});

test("La página del Externo carga las planillas recién cuando hay alguna, y no las mezcla con lo demás", () => {
  const portal = sinComentarios(leer("../src/modules/documentos/PortalExterno.jsx"));
  assert.match(portal, /const PlanillasDelExterno = lazy\(\(\) => import\("\.\/liquidacion\/PlanillasDelExterno"\)\);/);
  assert.ok(!/^import .*liquidacion/m.test(portal), "no se carga de entrada");
  assert.match(portal, /const conPlanillas = \(datos\.liquidaciones \|\| \[\]\)\.length > 0;/);
  assert.match(portal, /\{conPlanillas && \(\s*<Suspense/);
  assert.match(portal, /<PlanillasDelExterno liquidaciones=\{datos\.liquidaciones\} pedir=\{cuerpo => pedir\(token, cuerpo\)\} proyecto=\{datos\.proyecto\} onAbierta=\{setEnPlanilla\} \/>/);
  // Quien tiene solo planillas no lee «Todavía no te compartieron…».
  assert.match(portal, /\{!datos\.documentos\.length && !conListas && !conPlanillas && \(/);
});

test("La pestaña de quien entra solo por sus planillas dice «Planillas de liquidación»; con más de una cosa, solo «FOREMAN»", () => {
  const portal = sinComentarios(leer("../src/modules/documentos/PortalExterno.jsx"));
  assert.match(portal, /\(d\.liquidaciones \|\| \[\]\)\.length && "Planillas de liquidación"\]\.filter\(Boolean\);/);
  assert.match(portal, /if \(hay\.length\) document\.title = hay\.length === 1 \? `\$\{hay\[0\]\} · FOREMAN` : "FOREMAN";/);
  // Lo de antes no cambia: solo documentos, «Documentos»; solo su lista, «Lista de entrega».
  assert.match(portal, /\(d\.documentos \|\| \[\]\)\.length && "Documentos", \(d\.entregas \|\| \[\]\)\.length && "Lista de entrega"/);
});

test("En la planilla, «Enlace del Externo» sale solo para quien ve el CDE y da el visto de la oficina, y se carga al tocarlo", () => {
  const ficha = sinComentarios(leer("../src/modules/liquidaciones/FichaPlanilla.jsx"));
  assert.match(ficha, /const oficina = !!puede\?\.\("liquidaciones\.aprobar"\);/);
  assert.match(ficha, /\{oficina && puede\?\.\("cde\.ver"\) && <Boton tono="borde" onClick=\{\(\) => setEnlace\(true\)\}>Enlace del Externo<\/Boton>\}/);
  assert.match(ficha, /const EnlaceDelExterno = lazy\(\(\) => import\("\.\.\/documentos\/liquidacion\/EnlaceDelExterno"\)\);/);
  assert.ok(!/^import .*documentos/m.test(ficha), "Liquidaciones no carga nada del CDE de entrada");
  assert.match(ficha, /\{enlace && \(\s*<Suspense fallback=\{null\}>\s*<EnlaceDelExterno contrato=\{k\} currentUser=\{currentUser\} onCerrar=\{\(\) => setEnlace\(false\)\} \/>/);
});

test("El panel no escribe la tabla a mano: muestra y deja de mostrar con la función de la base", () => {
  const datos = sinComentarios(leer("../src/modules/documentos/liquidacion/datosDelEnlace.js"));
  assert.match(datos, /supabase\.rpc\("liq_enlace_del_externo", \{ p_contrato: contratoId, p_acceso: accesoId, p_ve: !!ve \}\)/);
  assert.ok(!/from\("liq_contrato_accesos"\)\.(insert|update|delete|upsert)/.test(datos));
  assert.ok(!/\.(insert|update|delete|upsert)\(/.test(datos), "lo único que crea es el enlace, con crearAcceso de Documentos");
  // El enlace se crea y se cambia con lo de Documentos (es la misma tabla), y sus columnas se piden por nombre.
  // Desde la 531 ese enlace va aparte, solo de Liquidaciones: eso se prueba en enlaceSoloDeLiquidaciones.test.mjs.
  assert.match(datos, /import \{ crearAcceso, enlaceDelExterno, activarAcceso, cambiarVencimiento \} from "\.\.\/datos";/);
  assert.match(datos, /const DEL_ENLACE = "id,nombre,empresa,email,token,vence_el,cortado_at,ultima_apertura_at,created_at";/);
  assert.match(datos, /from\("documento_accesos"\)\.select\(DEL_ENLACE\)/);
  assert.ok(!/select\(\s*\)|select\("\*"\)/.test(datos));
});

test("La pantalla del Externo no toca la base: todo lo pide al servidor con su llave", () => {
  for (const archivo of ["PlanillasDelExterno.jsx", "reglasDelEnlace.js"]) {
    const codigo = sinComentarios(leer(`../src/modules/documentos/liquidacion/${archivo}`));
    assert.ok(!/supabase/.test(codigo), archivo);
  }
  const pantalla = sinComentarios(leer("../src/modules/documentos/liquidacion/PlanillasDelExterno.jsx"));
  assert.match(pantalla, /pedir\(\{ que: "liq-planilla", planillaId: p\.id \}\)/);
  assert.match(pantalla, /await import\("\.\.\/\.\.\/liquidaciones\/pdf"\)/);
});

test("En la carpeta del enlace no hay dos archivos que se distingan solo por mayúsculas: en la Mac son el mismo y la aplicación no se arma", () => {
  const archivos = readdirSync(new URL("../src/modules/documentos/liquidacion/", import.meta.url)).map(f => f.replace(/\.(jsx?|mjs)$/, "").toLowerCase());
  assert.deepEqual(archivos.filter((f, i) => archivos.indexOf(f) !== i), []);
});

// ── La migración 527 ──

test("La 527 crea una tabla aparte, con su organización, que solo se lee, y no cambia Liquidaciones", () => {
  const sql = sinComentarios(leer("../supabase/migrations/527_liquidaciones_enlace_del_externo.sql"));
  assert.match(sql, /create table if not exists public\.liq_contrato_accesos \(/);
  assert.match(sql, /organizacion_id\s+bigint not null default public\.organizacion_actual\(\) references public\.organizaciones\(id\)/);
  assert.match(sql, /contrato_id\s+bigint not null references public\.liq_contratos\(id\) on delete cascade/);
  assert.match(sql, /acceso_id\s+bigint not null references public\.documento_accesos\(id\) on delete cascade/);
  assert.match(sql, /unique \(contrato_id, acceso_id\)/);
  assert.match(sql, /alter table public\.liq_contrato_accesos enable row level security;/);
  assert.match(sql, /create policy "liquidaciones lee" on public\.liq_contrato_accesos for select to authenticated\s+using \(\(select public\.liquidaciones_puede\(\)\)\);/);
  assert.equal([...sql.matchAll(/create policy/g)].length, 1, "una sola regla, y es de lectura");
  assert.match(sql, /revoke all on public\.liq_contrato_accesos from public, anon, authenticated;/);
  assert.match(sql, /grant select on public\.liq_contrato_accesos to authenticated;/);
  // No toca las tablas ni las funciones de la 237.
  assert.ok(!/alter table public\.(liq_contratos|liq_planillas|liq_planilla_lineas|liq_contrato_rubros|documento_accesos)\b/.test(sql));
  assert.deepEqual([...sql.matchAll(/create or replace function public\.(\w+)/g)].map(m => m[1]), ["liq_enlace_del_externo"]);
  assert.ok(!/\b(update|delete from|insert into) public\.(liq_contratos|liq_planillas|documento_accesos)\b/.test(sql));
});

test("En la 527, mostrar un contrato lo decide la base: quién puede, que sea del mismo proyecto, y quién firma", () => {
  const sql = sinComentarios(leer("../supabase/migrations/527_liquidaciones_enlace_del_externo.sql"));
  const funcion = sql.slice(sql.indexOf("create or replace function public.liq_enlace_del_externo"));
  assert.match(funcion, /language plpgsql security definer set search_path = public/);
  // Lo primero que hace es comprobar el permiso.
  const cuerpo = funcion.slice(funcion.indexOf("begin"));
  assert.match(cuerpo, /^begin\s+if not public\.liquidaciones_puede\('liquidaciones\.aprobar'\) then\s+raise exception/);
  assert.match(cuerpo, /if not exists \(select 1 from public\.leads l where l\.id = a\.lead_id and l\.obra_id = k\.obra_id\) then\s+raise exception/);
  assert.match(cuerpo, /select \* into f from public\.liq_firma\(\);/);
  assert.match(cuerpo, /values \(a\.organizacion_id, k\.id, a\.id, f\.id, f\.nombre\)/);
  assert.match(cuerpo, /if k\.estado = 'anulado' then raise exception/);
  assert.match(sql, /revoke all on function public\.liq_enlace_del_externo\(bigint, bigint, boolean\) from public, anon;/);
  assert.match(sql, /grant execute on function public\.liq_enlace_del_externo\(bigint, bigint, boolean\) to authenticated, service_role;/);
});
