// El proveedor llena su planilla de liquidación por su enlace (CDE).
//
// Hernán, 29/12/2026: «Aceso de porveedores a la planilla para su llenado, no
// pueden topar botones unicamente los delllenado de planilla.» Al dibujo
// contestó «Si programalo....».
//
// Acá alguien de afuera, sin cuenta ni PIN, ESCRIBE en una planilla que termina
// en un pago. Si estas reglas fallan, un proveedor cambia la planilla de otro,
// sigue cambiando la suya después de entregarla, o lee lo que no es para él. Un
// error así no se ve en la pantalla del equipo: por eso no se dejan a ojo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import llenarLaPlanilla, {
  ES_DE_LLENAR, ARCHIVOS_POR_PLANILLA, NUMERO_MAS_GRANDE, idLimpio, fechaLimpia, numeroLimpio, esCarpetaDeEsteEnlace,
  rutaDelExterno, esRutaDeEsaCarpeta, porQueNoEntraElArchivo, loQueLlena, estadoDelFreno,
} from "../api/_llenarLaPlanilla.js";
import { ES_DE_LA_LIQUIDACION, loQueLlenaDelContrato, losDelAcceso, contratosDelAcceso, liquidacionesDelExterno } from "../api/_liquidacionDelExterno.js";
import {
  paraLlenarDice, tituloDeLaHoja, enQueEstaDice, renglonesParaLlenar, tituloDeLoAnterior, anterioresDicen, misArchivos, pasaDice,
  adicionalVacio, periodoMal, numeroDice, numeroParaCorregir, numeroEscrito, esDeConexion, laEntregaDice, puedeLlenarDice,
  NUMERO_MAS_GRANDE as TOPE_DE_LA_HOJA,
} from "../src/modules/documentos/liquidacion/reglasDeLlenar.js";
import { loQueSePaga, adicionalesDe } from "../src/modules/documentos/liquidacion/reglasDelEnlace.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const sinComentarios = texto => texto.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/^\s*--.*$/gm, "");
const MB = 1024 * 1024;

// ── La obra de las pruebas (todo inventado) ──
// El enlace 31 es de Carla, de Carpintería Inventada, en el proyecto 15. Le mostraron el contrato 5 y le dejaron
// llenarlo. La planilla 14 es la N° 2, en borrador.
const SECRETO = "SECRETO";
const carla = { id: 31, lead_id: 15, nombre: "Carla Ensayo", empresa: "Carpintería Inventada" };
const CARPETA = "liquidaciones/5/planilla-14/externo-31/";
const contrato5 = {
  id: 5, obra_id: 77, codigo: "CT-01", objeto: "Muebles de cocina", fecha: "2026-11-20", proveedor_nombre: "Carpintería Inventada", proveedor_ruc: "0999999999001",
  anticipo_pct: null, garantia_pct: 5, iva_pct: 15, estado: "vigente", anticipo_pagado: null, anticipo_fecha: null,
  oferta_path: `${SECRETO}/oferta.pdf`, creado_nombre: `${SECRETO} quien lo cargó`, organizacion_id: 1,
};
const planilla14 = {
  id: 14, contrato_id: 5, numero: 2, desde: "2026-12-01", hasta: "2026-12-15", es_final: false, devuelve_garantia: false, estado: "borrador",
  actividades: "Instalación de muebles bajos.", observaciones: `${SECRETO} observaciones del equipo`,
  observada_texto: `${SECRETO} con qué se observó`, creado_nombre: `${SECRETO} quién la cargó`, tareas: [9001], organizacion_id: 1,
};
// Lo que devuelve liq_externo_ver (530).
const loQueDaLaBase = (mas = {}) => ({
  d: {
    planilla: { ...planilla14 },
    contrato: { ...contrato5 },
    cuentas: [
      { planilla_id: 11, numero: 1, estado: "pagada", es_final: false, base: 690, iva: 103.5, valor: 793.5, garantia: 34.5, anticipo: 0, total: 759, adicionales: 0, adicionales_iva: 0, descuentos: 0, devolucion: 0, saldo_anterior: 0, total_a_pagar: 759, pagado: 759 },
      { planilla_id: 14, numero: 2, estado: "borrador", es_final: false, base: 360, iva: 54, valor: 414, garantia: 18, anticipo: 0, total: 396, adicionales: 80, adicionales_iva: 12, descuentos: 0, devolucion: 0, saldo_anterior: 0, total_a_pagar: 488, pagado: null },
    ],
    rubros: [
      { id: 50, orden: 1, es_titulo: true, descripcion: "COCINA", unidad: null, contratado: 0, precio_unitario: 0, obra_rubro_id: null, linea_id: null, por_planilla: [], acumulado: 0, saldo: 0, esta: 0, valor_esta: 0, valor_acumulado: 0, pasa: false, respaldos: [] },
      { id: 51, orden: 2, es_titulo: false, descripcion: "Mueble bajo de cocina", unidad: "ml", contratado: 6, precio_unitario: 180, obra_rubro_id: 4242, linea_id: 6051,
        por_planilla: [{ numero: 1, cantidad: 3, valor: 540 }, { numero: 2, cantidad: 2, valor: 360 }], acumulado: 5, saldo: 1, esta: 2, valor_esta: 360, valor_acumulado: 900, pasa: false,
        respaldos: [{ id: 1, nombre: `${SECRETO} respaldo del equipo.pdf`, storage_path: `${SECRETO}/respaldo.pdf` }] },
    ],
    otras: [
      { id: 71, planilla_id: 14, tipo: "adicional", orden: 1, descripcion: "Repisa extra", unidad: "u", cantidad: 2, precio_unitario: 40, valor: null, obra_rubro_id: 4243,
        valor_calculado: 80, iva: 12, precio_aprobado_at: null, precio_aprobado_nombre: null, precio_aprobado_por: null, respaldos: [{ id: 2, nombre: "foto.jpg", storage_path: `${SECRETO}/foto.jpg` }] },
    ],
    anexos: [{ id: 3, nombre: `${SECRETO} anexo del equipo.pdf`, storage_path: `${SECRETO}/anexo.pdf` }],
    historial: [{ id: 1, detalle: `${SECRETO} historial`, autor_nombre: `${SECRETO} autor` }],
    falta: [`${SECRETO} lo que le falta al equipo`],
    archivos: [{ id: 9, storage_path: `${SECRETO}/archivo` }],
    anticipos: [{ id: 1, monto: 100, papeles: [`${SECRETO} papel`] }],
    anticipo_total: 0, contrato_total: 2970,
  },
  llena: true,
  entrega: { estado: "llenando", entregada_at: null, devuelta_at: null, devuelta_texto: null, devuelta_nombre: null, acceso_id: 31, externo_nombre: `${SECRETO} firma`, tareas: [9001] },
  pide: ["Falta el respaldo de «Repisa extra», que es un trabajo adicional."],
  carpeta: CARPETA,
  mios: [{ id: 801, nombre: "medicion.pdf", linea_id: 6051, rubro_id: 51, ruta: `${CARPETA}1767040000001-medicion.pdf` }],
  ...mas,
});

const respuesta = () => { const r = { codigo: 0, cuerpo: null }; r.status = c => { r.codigo = c; return r; }; r.json = d => { r.cuerpo = d; return r; }; return r; };
const responde = (datos, ok = true, status = 200) => ({ ok, status, json: async () => datos });
const frenoDeLaBase = mensaje => responde({ code: "P0001", message: mensaje, details: null, hint: null }, false, 400);

// Lo de afuera, de mentira: la base contesta lo que se le diga por función, y anota todo lo que se le pidió.
function deMentira({ funciones = {}, tablas = {}, tope = 50, espacio = true, estan = null, pesa = null, correoFalla = false } = {}) {
  const llamadas = [], leidas = [], sacados = [], correos = [], firmados = [], permisos = [];
  const base = async (ruta, op = {}) => {
    if (ruta.startsWith("rpc/")) {
      const funcion = ruta.slice(4), cuerpo = JSON.parse(op.body || "{}");
      llamadas.push({ funcion, cuerpo });
      const r = funcion in funciones ? funciones[funcion] : loQueDaLaBase();
      const dato = typeof r === "function" ? r(cuerpo) : r;
      return dato && dato.ok !== undefined && typeof dato.json === "function" ? dato : responde(dato);
    }
    leidas.push(ruta);
    const tabla = ruta.split("?")[0];
    if (!(tabla in tablas)) throw new Error(`la base de mentira no conoce ${tabla}`);
    return responde(tablas[tabla]);
  };
  const con = {
    base,
    firmar: async (ruta, segundos) => { firmados.push({ ruta, segundos }); return estan && !estan.includes(ruta) ? "" : `https://deposito.invalid/${ruta}?firma`; },
    permiso: async ruta => { permisos.push(ruta); return "permiso-de-un-uso"; },
    loQueQuedo: async () => (pesa == null ? null : { bytes: pesa }),
    sacar: async ruta => { sacados.push(ruta); },
    tope: async () => tope,
    hayEspacio: async () => espacio,
    correo: async sobre => { if (correoFalla) throw new Error("no salió"); correos.push(sobre); return { ok: true }; },
    lista: async () => [{ contrato: { id: 5 } }],
  };
  return { con, llamadas, leidas, sacados, correos, firmados, permisos };
}
const pedir = async (cuerpo, mundo = deMentira(), acceso = carla) => {
  const res = respuesta();
  await llenarLaPlanilla({ body: cuerpo }, res, acceso, mundo.con);
  return res;
};

// ── Qué pedidos son de llenar ──

test("De la página del Externo, son de llenar los pedidos «liq-llenar-…» que el servidor conoce, y ninguno más", () => {
  for (const que of ["liq-llenar-lista", "liq-llenar-empezar", "liq-llenar-ver", "liq-llenar-periodo", "liq-llenar-cantidad", "liq-llenar-actividades", "liq-llenar-adicional",
    "liq-llenar-adicional-quitar", "liq-llenar-subir-permiso", "liq-llenar-subir-listo", "liq-llenar-archivo", "liq-llenar-archivo-quitar", "liq-llenar-enviar"]) assert.equal(ES_DE_LLENAR(que), true, que);
  for (const que of ["liq-planilla", "ver", "archivo", "comentar", "subir-permiso", "subir-listo", "liq-llenar-", "liq-llenar-aprobar", "liq-llenar-pagar", "liq-llenar-descuento", "", undefined, null, 7]) assert.equal(ES_DE_LLENAR(que), false, String(que));
});

test("Abrir una planilla para verla sigue siendo un pedido aparte: llenar no pasa por ahí", () => {
  assert.equal(ES_DE_LA_LIQUIDACION("liq-llenar-ver"), false);
  assert.equal(ES_DE_LLENAR("liq-planilla"), false);
});

test("Un pedido que no es de llenar no hace nada", async () => {
  const mundo = deMentira();
  const res = await pedir({ que: "liq-llenar-aprobar", planillaId: 14 }, mundo);
  assert.equal(res.codigo, 400);
  assert.deepEqual(mundo.llamadas, []);
});

// ── Lo que se recibe se limpia antes de llegar a la base ──

test("Un número de planilla, de renglón o de archivo es un entero positivo; lo demás no pasa", () => {
  for (const bien of [1, 14, "14", 900000]) assert.equal(idLimpio(bien), Number(bien), String(bien));
  for (const mal of ["14 or 1=1", "14;drop", null, undefined, -1, 0, 1.5, {}, [], [14], "abc", "", " 14", "014", true, NaN, Infinity, 2 ** 60]) assert.equal(idLimpio(mal), null, String(mal));
});

test("Un número de planilla raro no llega a la base, en ningún pedido", async () => {
  for (const que of ["liq-llenar-ver", "liq-llenar-periodo", "liq-llenar-cantidad", "liq-llenar-actividades", "liq-llenar-adicional", "liq-llenar-adicional-quitar",
    "liq-llenar-subir-permiso", "liq-llenar-subir-listo", "liq-llenar-archivo", "liq-llenar-archivo-quitar", "liq-llenar-enviar"]) {
    for (const planillaId of ["14 or 1=1", null, undefined, -1, 1.5, {}, "abc"]) {
      const mundo = deMentira();
      const res = await pedir({ que, planillaId, rubroId: 51, cantidad: 1, texto: "x", lineaId: 71, archivoId: 801 }, mundo);
      assert.equal(res.codigo, 404, `${que} ${String(planillaId)}`);
      assert.deepEqual(mundo.llamadas, [], `${que} ${String(planillaId)}`);
    }
  }
});

test("Una fecha es «2026-12-15»; vacía se guarda vacía; mal escrita, o un día que no existe, no pasa", () => {
  assert.equal(fechaLimpia("2026-12-15"), "2026-12-15");
  assert.equal(fechaLimpia("2028-02-29"), "2028-02-29");
  assert.equal(fechaLimpia(""), null);
  assert.equal(fechaLimpia(null), null);
  assert.equal(fechaLimpia(undefined), null);
  for (const mal of ["15/12/2026", "2026-12-15T10:00:00", "2026-02-30", "2026-13-01", "2026-00-10", "2026-12-32", "1999-12-31", "2101-01-01", "2026-12-15'; drop", 20261215, {}, "hoy"]) assert.equal(fechaLimpia(mal), undefined, String(mal));
});

test("Una fecha mal escrita no llega a la base", async () => {
  for (const [desde, hasta] of [["15/12/2026", "2026-12-31"], ["2026-12-01", "2026-02-30"], ["2026-12-01", {}]]) {
    const mundo = deMentira();
    const res = await pedir({ que: "liq-llenar-periodo", planillaId: 14, desde, hasta }, mundo);
    assert.equal(res.codigo, 400);
    assert.deepEqual(mundo.llamadas, []);
  }
});

test("Una cantidad o un precio es un número entre 0 y 9.999.999, con hasta cuatro decimales", () => {
  assert.equal(numeroLimpio(0), 0);
  assert.equal(numeroLimpio(2.5), 2.5);
  assert.equal(numeroLimpio("12.75"), 12.75);
  assert.equal(numeroLimpio(1.23456789), 1.2346);
  assert.equal(numeroLimpio(NUMERO_MAS_GRANDE), 9999999);
  for (const mal of [-1, -0.01, NUMERO_MAS_GRANDE + 1, NaN, Infinity, "1,5", "1e9", "abc", "", "2; drop", null, undefined, {}, [], true]) assert.equal(numeroLimpio(mal), undefined, String(mal));
});

test("Una cantidad que no es un número, negativa o enorme no llega a la base", async () => {
  for (const cantidad of ["mucho", -3, 1e12, null, undefined, {}]) {
    const mundo = deMentira();
    const res = await pedir({ que: "liq-llenar-cantidad", planillaId: 14, rubroId: 51, cantidad }, mundo);
    assert.equal(res.codigo, 400, String(cantidad));
    assert.deepEqual(mundo.llamadas, [], String(cantidad));
  }
  const mundo = deMentira();
  assert.equal((await pedir({ que: "liq-llenar-adicional", planillaId: 14, lineaId: 71, descripcion: "Repisa", unidad: "u", cantidad: 1, precio: -5 }, mundo)).codigo, 400);
  assert.deepEqual(mundo.llamadas, []);
});

test("Cada cosa que escribe va a su función de la base, con el número de SU enlace y no con uno que mande la página", async () => {
  const casos = [
    [{ que: "liq-llenar-periodo", desde: "2026-12-01", hasta: "" }, "liq_externo_periodo", { p_desde: "2026-12-01", p_hasta: null }],
    [{ que: "liq-llenar-cantidad", rubroId: "51", cantidad: 2.5 }, "liq_externo_cantidad", { p_rubro: 51, p_cantidad: 2.5 }],
    [{ que: "liq-llenar-actividades", texto: "  Instalación.  " }, "liq_externo_actividades", { p_texto: "Instalación." }],
    [{ que: "liq-llenar-adicional", descripcion: "Repisa", unidad: "u", cantidad: 2, precio: 40 }, "liq_externo_adicional", { p_linea: null, p_descripcion: "Repisa", p_unidad: "u", p_cantidad: 2, p_precio: 40 }],
    [{ que: "liq-llenar-adicional", lineaId: 71, descripcion: "Repisa", unidad: "u", cantidad: 3, precio: 40 }, "liq_externo_adicional", { p_linea: 71, p_descripcion: "Repisa", p_unidad: "u", p_cantidad: 3, p_precio: 40 }],
    [{ que: "liq-llenar-adicional-quitar", lineaId: 71 }, "liq_externo_adicional_quitar", { p_linea: 71 }],
    [{ que: "liq-llenar-archivo-quitar", archivoId: 801 }, "liq_externo_archivo_quitar", { p_archivo: 801 }],
    [{ que: "liq-llenar-enviar" }, "liq_externo_entregar", {}],
  ];
  for (const [cuerpo, funcion, mas] of casos) {
    const mundo = deMentira({ tablas: { tasks: [], usuarios: [], leads: [] } });
    // La página intenta hacerse pasar por otro enlace: no se le hace caso.
    const res = await pedir({ ...cuerpo, planillaId: 14, p_acceso: 999, accesoId: 999, acceso: { id: 999 } }, mundo);
    assert.equal(res.codigo, 200, cuerpo.que);
    assert.deepEqual(mundo.llamadas, [{ funcion, cuerpo: { p_acceso: 31, p_planilla: 14, ...mas } }], cuerpo.que);
    assert.equal(res.cuerpo.planilla.planilla.numero, 2);
  }
});

test("Un adicional nuevo sin cantidad ni precio nace en cero; los textos largos se cortan", async () => {
  const mundo = deMentira();
  await pedir({ que: "liq-llenar-adicional", planillaId: 14, descripcion: "x".repeat(900), unidad: "y".repeat(90) }, mundo);
  const { cuerpo } = mundo.llamadas[0];
  assert.equal(cuerpo.p_cantidad, 0);
  assert.equal(cuerpo.p_precio, 0);
  assert.equal(cuerpo.p_descripcion.length, 300);
  assert.equal(cuerpo.p_unidad.length, 20);
  assert.equal(cuerpo.p_linea, null);
});

test("Empezar la planilla que sigue va con el número del contrato, y uno raro no llega a la base", async () => {
  const mundo = deMentira();
  const res = await pedir({ que: "liq-llenar-empezar", contratoId: 5 }, mundo);
  assert.equal(res.codigo, 200);
  assert.deepEqual(mundo.llamadas, [{ funcion: "liq_externo_empezar", cuerpo: { p_acceso: 31, p_contrato: 5 } }]);
  assert.equal(res.cuerpo.topeMb, 50);
  for (const contratoId of ["5 or 1=1", null, -2, {}]) {
    const otro = deMentira();
    assert.equal((await pedir({ que: "liq-llenar-empezar", contratoId }, otro)).codigo, 404);
    assert.deepEqual(otro.llamadas, []);
  }
});

// ── Lo que sale ──

test("De la planilla que llena viaja lo de la hoja y sus propios archivos, y nada más", () => {
  const sale = loQueLlena(loQueDaLaBase());
  assert.deepEqual(Object.keys(sale).sort(), ["anticipo_total", "contrato", "contrato_total", "cuentas", "editable", "entrega", "mios", "otras", "pide", "planilla", "rubros"]);
  assert.deepEqual(Object.keys(sale.planilla).sort(), ["actividades", "contrato_id", "desde", "es_final", "estado", "hasta", "id", "numero"]);
  assert.ok(!JSON.stringify(sale).includes(SECRETO), "ni el historial, ni la oferta, ni los archivos del equipo, ni quién cargó qué");
  // Del renglón no viaja el rubro del presupuesto ni sus respaldos.
  assert.ok(!("obra_rubro_id" in sale.rubros[1]) && !("respaldos" in sale.rubros[1]) && !("linea_id" in sale.rubros[1]));
  assert.ok(!("obra_rubro_id" in sale.otras[0]) && !("respaldos" in sale.otras[0]));
  // De los respaldos del equipo viaja solo si el renglón ya tiene alguno.
  assert.deepEqual([sale.rubros[0].con_respaldo, sale.rubros[1].con_respaldo, sale.otras[0].con_respaldo], [false, true, true]);
  // Las cuentas son las de la base, sin tocar.
  assert.equal(sale.cuentas[1].total_a_pagar, 488);
  assert.equal(sale.rubros[1].valor_esta, 360);
  assert.deepEqual(sale.pide, ["Falta el respaldo de «Repisa extra», que es un trabajo adicional."]);
});

test("La ruta de sus archivos y su carpeta son para el servidor: a la página no le llegan", () => {
  const sale = loQueLlena(loQueDaLaBase());
  assert.deepEqual(sale.mios, [{ id: 801, nombre: "medicion.pdf", linea_id: 6051, rubro_id: 51 }]);
  assert.ok(!JSON.stringify(sale).includes("liquidaciones/"));
  assert.ok(!("carpeta" in sale));
});

test("De la entrega viaja en qué está y la nota con que se la devolvieron, y no las tareas del equipo", () => {
  const sale = loQueLlena(loQueDaLaBase({ entrega: { estado: "devuelta", entregada_at: "2026-12-16T15:00:00Z", devuelta_at: "2026-12-17T15:00:00Z", devuelta_texto: "Revisá el mueble alto.", devuelta_nombre: "Arq. Vera", tareas: [9001], acceso_id: 31 } }));
  assert.deepEqual(sale.entrega, { estado: "devuelta", entregada_at: "2026-12-16T15:00:00Z", devuelta_at: "2026-12-17T15:00:00Z", devuelta_texto: "Revisá el mueble alto.", devuelta_nombre: "Arq. Vera" });
  assert.equal(loQueLlena(loQueDaLaBase({ entrega: null })).entrega, null);
});

test("La puede cambiar solo si se le deja llenar, sigue en borrador y no la envió a revisión", () => {
  const con = (mas, planilla = {}) => { const v = loQueDaLaBase(mas); Object.assign(v.d.planilla, planilla); return loQueLlena(v).editable; };
  assert.equal(con({}), true);
  assert.equal(con({ entrega: null }), true, "una que abrió el equipo y él todavía no tocó");
  assert.equal(con({ entrega: { estado: "devuelta" } }), true, "se la devolvieron: la corrige");
  assert.equal(con({ entrega: { estado: "entregada" } }), false, "ya la envió a revisión");
  assert.equal(con({ llena: false }), false, "solo mira");
  assert.equal(con({ llena: "true" }), false, "un sí que no es un sí no vale");
  assert.equal(con({}, { estado: "enviada" }), false, "ya pasó a aprobación");
});

test("Una planilla anulada, de un contrato anulado, o que la base no devolvió, no sale", () => {
  const anulada = loQueDaLaBase(); anulada.d.planilla.estado = "anulada";
  const delAnulado = loQueDaLaBase(); delAnulado.d.contrato.estado = "anulado";
  assert.equal(loQueLlena(anulada), null);
  assert.equal(loQueLlena(delAnulado), null);
  assert.equal(loQueLlena({ d: null }), null);
  assert.equal(loQueLlena(null), null);
});

// ── Abrir la planilla para llenarla ──

test("Abre para llenar una planilla en borrador de un contrato que le dejaron llenar, con el tope de los archivos", async () => {
  const mundo = deMentira({ tope: 25 });
  const res = await pedir({ que: "liq-llenar-ver", planillaId: 14 }, mundo);
  assert.equal(res.codigo, 200);
  assert.equal(res.cuerpo.planilla.editable, true);
  assert.equal(res.cuerpo.topeMb, 25);
  assert.deepEqual(mundo.llamadas, [{ funcion: "liq_externo_ver", cuerpo: { p_acceso: 31, p_planilla: 14 } }]);
  assert.ok(!JSON.stringify(res.cuerpo).includes(SECRETO));
});

test("Sin permiso de llenar, un borrador no se abre: no sale ningún número", async () => {
  const res = await pedir({ que: "liq-llenar-ver", planillaId: 14 }, deMentira({ funciones: { liq_externo_ver: loQueDaLaBase({ llena: false }) } }));
  assert.equal(res.codigo, 403);
  assert.match(res.cuerpo.error, /solo para ver/);
  assert.equal(res.cuerpo.planilla, undefined);
});

test("Una planilla que ya pasó a aprobación no se abre para llenar: le dice a la página que la abra para ver", async () => {
  const enviada = loQueDaLaBase(); enviada.d.planilla.estado = "enviada";
  const res = await pedir({ que: "liq-llenar-ver", planillaId: 14 }, deMentira({ funciones: { liq_externo_ver: enviada } }));
  assert.equal(res.codigo, 409);
  assert.equal(res.cuerpo.yaPaso, true);
  assert.equal(res.cuerpo.planilla, undefined);
});

test("Una planilla ajena y una que no existe contestan lo mismo", async () => {
  const ajena = await pedir({ que: "liq-llenar-ver", planillaId: 21 }, deMentira({ funciones: { liq_externo_ver: frenoDeLaBase("Ese contrato no está entre los tuyos.") } }));
  const inexistente = await pedir({ que: "liq-llenar-ver", planillaId: 999 }, deMentira({ funciones: { liq_externo_ver: frenoDeLaBase("Esa planilla no está entre las tuyas.") } }));
  assert.equal(ajena.codigo, 404);
  assert.equal(inexistente.codigo, 404);
  assert.deepEqual(ajena.cuerpo, inexistente.cuerpo);
  // Y lo mismo al escribir en ella.
  const escribe = await pedir({ que: "liq-llenar-cantidad", planillaId: 21, rubroId: 51, cantidad: 1 }, deMentira({ funciones: { liq_externo_cantidad: frenoDeLaBase("Ese contrato no está entre los tuyos.") } }));
  assert.deepEqual([escribe.codigo, escribe.cuerpo], [404, inexistente.cuerpo]);
});

// ── Lo que frena la base ──

test("Lo que la base frena a propósito se le dice con las palabras de la base, y no se rompe nada", async () => {
  const ya = "Ya la enviaste a revisión: ya no se cambia. Si hay algo que corregir, te la devuelven con una nota.";
  const res = await pedir({ que: "liq-llenar-cantidad", planillaId: 14, rubroId: 51, cantidad: 1 }, deMentira({ funciones: { liq_externo_cantidad: frenoDeLaBase(ya) } }));
  assert.deepEqual([res.codigo, res.cuerpo.error], [409, ya]);
  assert.equal(estadoDelFreno("Este enlace ya no está activo. Pedile uno nuevo a quien te lo mandó."), 410);
  assert.equal(estadoDelFreno("Este enlace es solo para ver: no puede llenar la planilla."), 403);
  assert.equal(estadoDelFreno("Esa planilla no está entre las tuyas."), 404);
  assert.equal(estadoDelFreno("Ese contrato no está entre los tuyos."), 404);
  assert.equal(estadoDelFreno("El período termina antes de empezar: revisá las dos fechas."), 409);
});

test("En una base sin la 530, llenar contesta que todavía no se puede, sin romperse", async () => {
  const sinFuncion = responde({ code: "PGRST202", message: "Could not find the function public.liq_externo_ver" }, false, 404);
  const res = await pedir({ que: "liq-llenar-ver", planillaId: 14 }, deMentira({ funciones: { liq_externo_ver: sinFuncion } }));
  assert.equal(res.codigo, 404);
  assert.match(res.cuerpo.error, /Todavía no se puede llenar/);
});

test("Si la base falla por otra cosa, se le dice que pruebe de nuevo y no se le cuenta el error de adentro", async () => {
  const rota = responde({ code: "42703", message: `column ${SECRETO} does not exist` }, false, 400);
  const res = await pedir({ que: "liq-llenar-cantidad", planillaId: 14, rubroId: 51, cantidad: 1 }, deMentira({ funciones: { liq_externo_cantidad: rota } }));
  assert.equal(res.codigo, 502);
  assert.ok(!JSON.stringify(res.cuerpo).includes(SECRETO));
  // Y si contesta algo que no es una planilla, tampoco se da por guardado.
  const rara = await pedir({ que: "liq-llenar-cantidad", planillaId: 14, rubroId: 51, cantidad: 1 }, deMentira({ funciones: { liq_externo_cantidad: [] } }));
  assert.equal(rara.codigo, 502);
});

// ── Sus archivos ──

test("La carpeta de un enlace en una planilla es la que arma la base, con el número de ESE enlace y ESA planilla", () => {
  assert.equal(esCarpetaDeEsteEnlace(CARPETA, carla, 14), true);
  assert.equal(esCarpetaDeEsteEnlace(CARPETA, { id: 32 }, 14), false, "la de otro enlace");
  assert.equal(esCarpetaDeEsteEnlace(CARPETA, carla, 15), false, "la de otra planilla");
  assert.equal(esCarpetaDeEsteEnlace("liquidaciones/5/planilla-14/", carla, 14), false, "la del equipo");
  assert.equal(esCarpetaDeEsteEnlace("liquidaciones/5/planilla-14/externo-31/../", carla, 14), false);
  assert.equal(esCarpetaDeEsteEnlace(null, carla, 14), false);
  assert.equal(esCarpetaDeEsteEnlace(CARPETA, null, 14), false);
});

test("La ruta de subida la arma el servidor en la carpeta del enlace, y es de las que la base acepta", () => {
  // La forma que acepta la base está en la 530: se lee de ahí, para que las dos reglas no se separen.
  const sql = leer("../supabase/migrations/530_liquidaciones_el_proveedor_llena.sql");
  const [, forma] = /substr\(p_ruta, length\(v_carpeta\) \+ 1\) !~ '([^']+)'/.exec(sql);
  const laBaseAcepta = new RegExp(forma);
  const nombres = ["Medición final.pdf", "foto obra ñandú (2).JPG", "..\\..\\etc\\passwd", "../../../secreto.pdf", "a..b...c.pdf", "....", "", "x".repeat(300) + ".pdf",
    "plano/rev 2.dwg", "🙂 avance.png", ".oculto", "nombre con 'comillas' y \"dobles\".pdf", "100% listo.xlsx", "línea\nnueva.pdf"];
  for (const nombre of nombres) {
    const ruta = rutaDelExterno(CARPETA, nombre, 1767040000001);
    const resto = ruta.slice(CARPETA.length);
    assert.ok(ruta.startsWith(CARPETA), nombre);
    assert.ok(laBaseAcepta.test(resto), `${JSON.stringify(nombre)} → ${resto}`);
    assert.ok(!ruta.includes(".."), nombre);
    assert.ok(!resto.includes("/"), nombre);
    assert.equal(esRutaDeEsaCarpeta(ruta, CARPETA), true, nombre);
  }
  assert.equal(rutaDelExterno(CARPETA, "Medición final.pdf", 1767040000001), `${CARPETA}1767040000001-Medicion_final.pdf`);
  assert.equal(rutaDelExterno(CARPETA, "", 1767040000001), `${CARPETA}1767040000001-archivo`);
});

test("Una ruta de otra carpeta, con «..», con subcarpeta o sin la hora adelante no es de las suyas", () => {
  for (const ruta of [
    "liquidaciones/5/planilla-14/externo-32/1767040000001-a.pdf", "liquidaciones/5/planilla-14/1767040000001-a.pdf", "liquidaciones/6/planilla-14/externo-31/1767040000001-a.pdf",
    `${CARPETA}../externo-32/1767040000001-a.pdf`, `${CARPETA}otra/1767040000001-a.pdf`, `${CARPETA}a.pdf`, `${CARPETA}1767040000001-a..pdf`, `${CARPETA}1767040000001-a b.pdf`, CARPETA, "", null, 7,
  ]) assert.equal(esRutaDeEsaCarpeta(ruta, CARPETA), false, String(ruta));
  assert.equal(esRutaDeEsaCarpeta("1767040000001-a.pdf", ""), false, "sin carpeta no hay ruta suya");
});

test("Da el permiso para subir a una ruta de SU carpeta en ESA planilla", async () => {
  const mundo = deMentira();
  const res = await pedir({ que: "liq-llenar-subir-permiso", planillaId: 14, nombre: "Foto del avance.jpg", tamano: 2 * MB }, mundo);
  assert.equal(res.codigo, 200);
  assert.equal(res.cuerpo.token, "permiso-de-un-uso");
  assert.match(res.cuerpo.ruta, /^liquidaciones\/5\/planilla-14\/externo-31\/\d{13}-Foto_del_avance\.jpg$/);
  assert.deepEqual(mundo.permisos, [res.cuerpo.ruta]);
});

test("No da permiso para subir si la planilla ya no es suya para cambiar", async () => {
  const enviada = loQueDaLaBase(); enviada.d.planilla.estado = "enviada";
  for (const [ver, codigo, dice] of [
    [loQueDaLaBase({ entrega: { estado: "entregada" } }), 409, /Ya la enviaste a revisión/],
    [enviada, 409, /ya pasó a aprobación/],
    [loQueDaLaBase({ llena: false }), 403, /solo para ver/],
  ]) {
    const mundo = deMentira({ funciones: { liq_externo_ver: ver } });
    const res = await pedir({ que: "liq-llenar-subir-permiso", planillaId: 14, nombre: "a.pdf", tamano: MB }, mundo);
    assert.equal(res.codigo, codigo);
    assert.match(res.cuerpo.error, dice);
    assert.deepEqual(mundo.permisos, []);
    // Ni se anota uno que diga que ya subió.
    const listo = await pedir({ que: "liq-llenar-subir-listo", planillaId: 14, ruta: `${CARPETA}1767040000009-a.pdf`, nombre: "a.pdf" }, mundo);
    assert.equal(listo.codigo, codigo);
    assert.ok(!mundo.llamadas.some(l => l.funcion === "liq_externo_archivo"));
  }
});

test("No da permiso si el archivo pesa más que el tope, si ya subió cuarenta o si no hay espacio", async () => {
  assert.equal(porQueNoEntraElArchivo({ nombre: "a.pdf", tamano: 51 * MB }, 50), "El archivo pesa 51,0 MB y el tope es 50 MB.");
  assert.equal(porQueNoEntraElArchivo({ nombre: "a.pdf", tamano: 0 }, 50), "Falta el archivo.");
  assert.equal(porQueNoEntraElArchivo({ nombre: " ", tamano: 10 }, 50), "Falta el archivo.");
  assert.equal(porQueNoEntraElArchivo({ nombre: "a.pdf", tamano: 50 * MB }, 50), "");
  const pesado = deMentira({ tope: 10 });
  assert.equal((await pedir({ que: "liq-llenar-subir-permiso", planillaId: 14, nombre: "a.pdf", tamano: 11 * MB }, pesado)).codigo, 400);
  const muchos = deMentira({ funciones: { liq_externo_ver: loQueDaLaBase({ mios: Array.from({ length: ARCHIVOS_POR_PLANILLA }, (_, i) => ({ id: 900 + i, nombre: `f${i}.jpg`, linea_id: null, rubro_id: null, ruta: `${CARPETA}17670400000${10 + i}-f${i}.jpg` })) }) } });
  assert.equal((await pedir({ que: "liq-llenar-subir-permiso", planillaId: 14, nombre: "a.pdf", tamano: MB }, muchos)).codigo, 429);
  const lleno = deMentira({ espacio: false });
  assert.equal((await pedir({ que: "liq-llenar-subir-permiso", planillaId: 14, nombre: "a.pdf", tamano: MB }, lleno)).codigo, 507);
  for (const mundo of [pesado, muchos, lleno]) assert.deepEqual(mundo.permisos, []);
  // El tope de la base es el mismo: si uno cambia, cambia el otro.
  assert.match(leer("../supabase/migrations/530_liquidaciones_el_proveedor_llena.sql"), new RegExp(`left\\(a\\.storage_path, length\\(v_carpeta\\)\\) = v_carpeta\\) >= ${ARCHIVOS_POR_PLANILLA} then`));
});

test("Al avisar que subió, la ruta tiene que ser de su carpeta y el archivo tiene que estar", async () => {
  const nueva = `${CARPETA}1767040000005-foto.jpg`;
  const ajena = deMentira();
  const r1 = await pedir({ que: "liq-llenar-subir-listo", planillaId: 14, ruta: "liquidaciones/5/planilla-14/externo-32/1767040000005-foto.jpg", nombre: "foto.jpg" }, ajena);
  assert.deepEqual([r1.codigo, r1.cuerpo.error], [400, "Ese archivo no es de este enlace."]);
  assert.deepEqual(ajena.firmados, [], "ni se mira si existe");
  assert.ok(!ajena.llamadas.some(l => l.funcion === "liq_externo_archivo"));

  const noSubio = deMentira({ estan: [] });
  const r2 = await pedir({ que: "liq-llenar-subir-listo", planillaId: 14, ruta: nueva, nombre: "foto.jpg" }, noSubio);
  assert.equal(r2.codigo, 400);
  assert.match(r2.cuerpo.error, /no terminó de subir/);
  assert.ok(!noSubio.llamadas.some(l => l.funcion === "liq_externo_archivo"));

  const bien = deMentira({ estan: [nueva] });
  const r3 = await pedir({ que: "liq-llenar-subir-listo", planillaId: 14, ruta: nueva, nombre: "  foto.jpg ", rubroId: 51 }, bien);
  assert.equal(r3.codigo, 200);
  assert.deepEqual(bien.llamadas.at(-1), { funcion: "liq_externo_archivo", cuerpo: { p_acceso: 31, p_planilla: 14, p_ruta: nueva, p_nombre: "foto.jpg", p_linea: null, p_rubro: 51 } });
});

test("Si lo que quedó en el depósito pesa más que el tope, se saca y no se anota", async () => {
  const nueva = `${CARPETA}1767040000006-video.mp4`;
  const mundo = deMentira({ tope: 10, pesa: 30 * MB });
  const res = await pedir({ que: "liq-llenar-subir-listo", planillaId: 14, ruta: nueva, nombre: "video.mp4" }, mundo);
  assert.equal(res.codigo, 400);
  assert.match(res.cuerpo.error, /pesa 30,0 MB y el tope es 10 MB/);
  assert.deepEqual(mundo.sacados, [nueva]);
  assert.ok(!mundo.llamadas.some(l => l.funcion === "liq_externo_archivo"));
});

test("Si avisa dos veces del mismo archivo, la segunda no vuelve a mirar el depósito ni lo saca", async () => {
  const mundo = deMentira({ pesa: 999 * MB });
  const res = await pedir({ que: "liq-llenar-subir-listo", planillaId: 14, ruta: `${CARPETA}1767040000001-medicion.pdf`, nombre: "medicion.pdf", rubroId: 51 }, mundo);
  assert.equal(res.codigo, 200);
  assert.deepEqual(mundo.firmados, []);
  assert.deepEqual(mundo.sacados, []);
});

test("Baja solo los archivos que subió él, con un enlace que dura poco", async () => {
  const mundo = deMentira();
  const suyo = await pedir({ que: "liq-llenar-archivo", planillaId: 14, archivoId: 801 }, mundo);
  assert.equal(suyo.codigo, 200);
  assert.equal(suyo.cuerpo.nombre, "medicion.pdf");
  assert.deepEqual(mundo.firmados, [{ ruta: `${CARPETA}1767040000001-medicion.pdf`, segundos: 300 }]);
  // El 1 es un respaldo del equipo en esa misma planilla; el 9 es otro archivo: no están entre los suyos.
  for (const archivoId of [1, 9, 3, "801 or 1=1", null]) {
    const otro = deMentira();
    assert.equal((await pedir({ que: "liq-llenar-archivo", planillaId: 14, archivoId }, otro)).codigo, 404, String(archivoId));
    assert.deepEqual(otro.firmados, []);
  }
  // Si la base dijera que es suyo uno de otra carpeta, tampoco se firma.
  const colado = deMentira({ funciones: { liq_externo_ver: loQueDaLaBase({ mios: [{ id: 802, nombre: "x.pdf", linea_id: null, rubro_id: null, ruta: "liquidaciones/5/planilla-14/1767040000001-del-equipo.pdf" }] }) } });
  assert.equal((await pedir({ que: "liq-llenar-archivo", planillaId: 14, archivoId: 802 }, colado)).codigo, 404);
  assert.deepEqual(colado.firmados, []);
});

test("Al quitar un archivo o un adicional, del depósito se sacan solo archivos de su carpeta", async () => {
  const suya = `${CARPETA}1767040000001-medicion.pdf`;
  const quitados = [suya, "liquidaciones/5/planilla-14/1767040000001-del-equipo.pdf", "liquidaciones/5/planilla-14/externo-32/1767040000001-de-otro.pdf", `${CARPETA}../../oferta.pdf`, null];
  for (const [que, funcion, mas] of [["liq-llenar-archivo-quitar", "liq_externo_archivo_quitar", { archivoId: 801 }], ["liq-llenar-adicional-quitar", "liq_externo_adicional_quitar", { lineaId: 71 }]]) {
    const mundo = deMentira({ funciones: { [funcion]: loQueDaLaBase({ mios: [], quitados }) } });
    const res = await pedir({ que, planillaId: 14, ...mas }, mundo);
    assert.equal(res.codigo, 200, que);
    assert.deepEqual(mundo.sacados, [suya], que);
    assert.ok(!("quitados" in res.cuerpo) && !JSON.stringify(res.cuerpo).includes("liquidaciones/"), que);
  }
  // Si sacarlo del depósito falla, quitarlo queda hecho igual.
  const mundo = deMentira({ funciones: { liq_externo_archivo_quitar: loQueDaLaBase({ mios: [], quitados: [suya] }) } });
  mundo.con.sacar = async () => { throw new Error("el depósito no contesta"); };
  assert.equal((await pedir({ que: "liq-llenar-archivo-quitar", planillaId: 14, archivoId: 801 }, mundo)).codigo, 200);
});

// ── Enviar a revisión ──

test("Al enviarla a revisión, le llega un correo a quien le quedó la tarea de revisarla", async () => {
  const entregada = loQueDaLaBase({ entrega: { estado: "entregada", entregada_at: "2026-12-16T15:00:00Z" }, tareas: [9001, 9002] });
  const mundo = deMentira({
    funciones: { liq_externo_entregar: entregada },
    tablas: { tasks: [{ assignee_id: 4 }, { assignee_id: 5 }], usuarios: [{ email: " Vera@estudio.invalid ", activo: true }, { email: "baja@estudio.invalid", activo: false }], leads: [{ nombre: "Casa Mora" }] },
  });
  const res = await pedir({ que: "liq-llenar-enviar", planillaId: 14 }, mundo);
  assert.equal(res.codigo, 200);
  assert.equal(res.cuerpo.planilla.editable, false);
  assert.equal(mundo.correos.length, 1);
  assert.deepEqual(mundo.correos[0].to, ["vera@estudio.invalid"], "solo a quien sigue activo");
  assert.equal(mundo.correos[0].subject, "Casa Mora · Carpintería Inventada llenó la planilla de liquidación N° 2");
  assert.match(mundo.correos[0].html, /Carla Ensayo · Carpintería Inventada/);
  assert.ok(!mundo.correos[0].html.includes(SECRETO));
  // De los usuarios se pide solo el correo y si está activo; nunca todas las columnas.
  assert.deepEqual(mundo.leidas, ["tasks?id=in.(9001,9002)&select=assignee_id", "usuarios?id=in.(4,5)&select=email,activo", "leads?id=eq.15&select=nombre"]);
  assert.ok(!/"tareas"/.test(JSON.stringify(res.cuerpo)), "las tareas del equipo no le llegan");
});

test("Si el correo no sale, o no hay a quién mandarlo, la planilla queda entregada igual", async () => {
  const entregada = loQueDaLaBase({ entrega: { estado: "entregada" }, tareas: [9001] });
  const falla = deMentira({ funciones: { liq_externo_entregar: entregada }, correoFalla: true, tablas: { tasks: [{ assignee_id: 4 }], usuarios: [{ email: "vera@estudio.invalid", activo: true }], leads: [] } });
  assert.equal((await pedir({ que: "liq-llenar-enviar", planillaId: 14 }, falla)).codigo, 200);
  const sinNadie = deMentira({ funciones: { liq_externo_entregar: loQueDaLaBase({ entrega: { estado: "entregada" }, tareas: [] }) } });
  assert.equal((await pedir({ que: "liq-llenar-enviar", planillaId: 14 }, sinNadie)).codigo, 200);
  assert.deepEqual(sinNadie.correos, []);
  // Y si la base se cae al buscar a quién avisar, tampoco se rompe.
  const sinTablas = deMentira({ funciones: { liq_externo_entregar: entregada } });
  assert.equal((await pedir({ que: "liq-llenar-enviar", planillaId: 14 }, sinTablas)).codigo, 200);
});

test("Si le falta algo, no se entrega: la base dice qué, y no sale ningún correo", async () => {
  const mundo = deMentira({ funciones: { liq_externo_entregar: frenoDeLaBase("Falta el período: desde qué día y hasta qué día.") } });
  const res = await pedir({ que: "liq-llenar-enviar", planillaId: 14 }, mundo);
  assert.deepEqual([res.codigo, res.cuerpo.error], [409, "Falta el período: desde qué día y hasta qué día."]);
  assert.deepEqual(mundo.correos, []);
});

// ── La lista de su contrato: qué tiene para llenar ──

const detalleDel5 = { contrato: contrato5, total: 2970, anticipo_total: 0, planillas: [], amortizado: 0, garantia_retenida: 34.5, liquidado: 690,
  rubros: [{ id: 50, es_titulo: true, descripcion: "COCINA" }, { id: 51, es_titulo: false, descripcion: "Mueble bajo de cocina" }], en_uso: true };
const pagada = { id: 11, contrato_id: 5, numero: 1, estado: "pagada", es_final: false };
const borrador = { id: 14, contrato_id: 5, numero: 2, estado: "borrador", es_final: false };

test("Con permiso de llenar, de su contrato sale qué planilla tiene para llenar y en qué está", () => {
  const r = loQueLlenaDelContrato(detalleDel5, [pagada, borrador], [{ planilla_id: 14, estado: "devuelta", entregada_at: "2026-12-16T15:00:00Z", devuelta_at: "2026-12-17T15:00:00Z", devuelta_texto: "Revisá el mueble alto.", devuelta_nombre: "Arq. Vera", tareas: [9001], acceso_id: 31 }]);
  assert.equal(r.llena, true);
  assert.deepEqual(r.para_llenar, [{ id: 14, numero: 2, entrega: { estado: "devuelta", entregada_at: "2026-12-16T15:00:00Z", devuelta_at: "2026-12-17T15:00:00Z", devuelta_texto: "Revisá el mueble alto.", devuelta_nombre: "Arq. Vera" } }]);
  assert.equal(r.puede_empezar, false, "ya tiene una abierta");
  // Una que abrió el equipo y él todavía no tocó sale igual, sin entrega.
  assert.deepEqual(loQueLlenaDelContrato(detalleDel5, [pagada, borrador], []).para_llenar, [{ id: 14, numero: 2, entrega: null }]);
});

test("Puede empezar la que sigue solo si no hay ninguna abierta ni final y el contrato tiene renglones", () => {
  const sigue = loQueLlenaDelContrato(detalleDel5, [pagada], []);
  assert.deepEqual([sigue.puede_empezar, sigue.siguiente, sigue.para_llenar], [true, 2, []]);
  assert.equal(loQueLlenaDelContrato(detalleDel5, [], []).siguiente, 1);
  assert.equal(loQueLlenaDelContrato(detalleDel5, [pagada, { id: 12, numero: 2, estado: "enviada", es_final: true }], []).puede_empezar, false, "ya tiene su planilla final");
  assert.equal(loQueLlenaDelContrato({ ...detalleDel5, rubros: [{ id: 50, es_titulo: true }] }, [pagada], []).puede_empezar, false, "sin renglones cargados");
  assert.equal(loQueLlenaDelContrato({ ...detalleDel5, rubros: [] }, [], []).puede_empezar, false);
  // El número que sigue cuenta también las anuladas, como la base.
  const conAnulada = loQueLlenaDelContrato(detalleDel5, [pagada, { id: 13, numero: 2, estado: "anulada", es_final: true }], []);
  assert.deepEqual([conAnulada.siguiente, conAnulada.puede_empezar], [3, true]);
});

test("Un contrato terminado no se llena aunque el enlace tenga el permiso", () => {
  const r = loQueLlenaDelContrato({ ...detalleDel5, contrato: { ...contrato5, estado: "terminado" } }, [pagada, borrador], []);
  assert.deepEqual(r, { llena: false, para_llenar: [], puede_empezar: false, siguiente: null });
});

// Una base de mentira para la lista: respeta los filtros y devuelve SOLO las columnas pedidas.
function baseDeLaLista({ atados, entregas = [], sin530 = false, planillas = [pagada, borrador] }) {
  const pedidos = [];
  const tablas = { liq_contrato_accesos: atados, liq_contratos: [contrato5], liq_planillas: planillas, leads: [{ id: 15, obra_id: 77 }], liq_planilla_entregas: entregas };
  const leerDeMentira = async (ruta, op = {}) => {
    pedidos.push(ruta);
    if (ruta.startsWith("rpc/")) {
      if (ruta === "rpc/liq_contrato") return responde(JSON.parse(op.body).p_contrato === 5 ? detalleDel5 : null);
      throw new Error(`la lista no llama a ${ruta}`);
    }
    const [tabla, consulta = ""] = ruta.split("?");
    if (!tablas[tabla]) throw new Error(`la base de mentira no conoce la tabla ${tabla}`);
    if (sin530 && (tabla === "liq_planilla_entregas" || /select=[^&]*\bllena\b/.test(consulta))) return responde({ code: "42703", message: "column liq_contrato_accesos.llena does not exist" }, false, 400);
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
    return responde(columnas ? filas.map(f => Object.fromEntries(columnas.map(col => [col, f[col]]))) : filas);
  };
  return { leer: leerDeMentira, pedidos };
}

test("En su página, el contrato que puede llenar trae su borrador para llenar y ya no lo anuncia «en preparación»", async () => {
  const base = baseDeLaLista({ atados: [{ contrato_id: 5, acceso_id: 31, llena: true }], entregas: [{ planilla_id: 14, estado: "llenando", entregada_at: null, devuelta_at: null, devuelta_texto: null, devuelta_nombre: null, tareas: [`${SECRETO}`] }] });
  const [c] = await liquidacionesDelExterno(carla, base.leer);
  assert.equal(c.llena, true);
  assert.deepEqual(c.para_llenar, [{ id: 14, numero: 2, entrega: { estado: "llenando", entregada_at: null, devuelta_at: null, devuelta_texto: null, devuelta_nombre: null } }]);
  assert.deepEqual(c.en_preparacion, []);
  assert.deepEqual(c.planillas.map(p => p.numero), [1]);
  assert.ok(!JSON.stringify(c).includes(SECRETO));
  assert.deepEqual(await losDelAcceso(carla, base.leer), [{ id: 5, llena: true }]);
});

test("Sin permiso de llenar, su página es la de antes: el borrador solo se anuncia, y ni se miran las entregas", async () => {
  const base = baseDeLaLista({ atados: [{ contrato_id: 5, acceso_id: 31, llena: false }] });
  const [c] = await liquidacionesDelExterno(carla, base.leer);
  assert.deepEqual(c.en_preparacion, [2]);
  assert.ok(!("llena" in c) && !("para_llenar" in c) && !("puede_empezar" in c));
  assert.ok(!base.pedidos.some(p => p.startsWith("liq_planilla_entregas")));
});

test("En una base sin la 530 el enlace sigue viendo su contrato, sin llenar", async () => {
  const base = baseDeLaLista({ atados: [{ contrato_id: 5, acceso_id: 31 }], sin530: true });
  assert.deepEqual(await contratosDelAcceso(carla, base.leer), [5]);
  const [c] = await liquidacionesDelExterno(carla, base.leer);
  assert.equal(c.contrato.codigo, "CT-01");
  assert.deepEqual(c.en_preparacion, [2]);
  assert.ok(!("llena" in c));
});

test("La lista se vuelve a pedir sola, sin abrir de nuevo toda la página", async () => {
  const mundo = deMentira();
  const res = await pedir({ que: "liq-llenar-lista" }, mundo);
  assert.equal(res.codigo, 200);
  assert.deepEqual(res.cuerpo, { liquidaciones: [{ contrato: { id: 5 } }] });
  assert.deepEqual(mundo.llamadas, []);
});

// ── Cómo está enganchado el servidor ──

test("El servidor atiende lo de llenar recién después de comprobar la llave del enlace", () => {
  const externo = sinComentarios(leer("../api/_externo.js"));
  assert.match(externo, /import llenarLaPlanilla, \{ ES_DE_LLENAR \} from "\.\/_llenarLaPlanilla\.js";/);
  const comprueba = externo.indexOf("porQueNoSirve(acceso");
  const atiende = externo.indexOf("if (ES_DE_LLENAR(que)) return llenarLaPlanilla(req, res, acceso);");
  assert.ok(comprueba > 0 && atiende > comprueba, "primero la llave, después el pedido");
  // Lo de afuera (la base, el depósito, el correo) se cambia solo en las pruebas: el enlace no le pasa nada.
  assert.ok(!/llenarLaPlanilla\(req, res, acceso,/.test(externo));
});

test("Lo de llenar llama solo a las funciones del Externo de la 530, y no escribe ninguna tabla a mano", () => {
  const servidor = sinComentarios(leer("../api/_llenarLaPlanilla.js"));
  const sql = sinComentarios(leer("../supabase/migrations/530_liquidaciones_el_proveedor_llena.sql"));
  const soloDelServidor = [...sql.matchAll(/'(liq_externo_\w+)\(/g)].map(m => m[1]);
  const llamadas = [...new Set([...servidor.matchAll(/"(liq_\w+)"/g)].map(m => m[1]))].sort();
  assert.deepEqual(llamadas, ["liq_externo_actividades", "liq_externo_adicional", "liq_externo_adicional_quitar", "liq_externo_archivo", "liq_externo_archivo_quitar",
    "liq_externo_cantidad", "liq_externo_empezar", "liq_externo_entregar", "liq_externo_periodo", "liq_externo_ver"]);
  for (const funcion of llamadas) assert.ok(soloDelServidor.includes(funcion), `${funcion} es de las que solo llama el servidor`);
  // Ni aprobar, ni observar, ni pagar, ni devolver, ni decidir quién llena.
  assert.ok(!/liq_(aprobar|observar|pagar|enviar|avisar|anular|enlace_llena|externo_devolver|enlace_del_externo)\b/.test(servidor));
  assert.ok(!/method: "(PATCH|PUT)"/.test(servidor), "ninguna tabla se corrige a mano");
  // Lo único que se borra es un archivo del depósito; de la base, nada.
  assert.deepEqual([...servidor.matchAll(/method: "DELETE"/g)].length, 1);
  assert.match(servidor, /const sacarDelDeposito = ruta => deposito\(`object\/\$\{DEPOSITO\}\/\$\{porPartes\(ruta\)\}`, \{ method: "DELETE" \}\);/);
  assert.ok(!/select=\*/.test(servidor), "nunca todas las columnas");
  assert.deepEqual([...servidor.matchAll(/usuarios\?.*?select=([\w,]+)/g)].map(m => m[1]), ["email,activo"]);
  assert.deepEqual([...servidor.matchAll(/^import .* from "(.*)";$/gm)].map(m => m[1]), ["./_supabase.js", "./_correo.js", "./_liquidacionDelExterno.js"]);
});

// ── La migración 530 ──

test("En la 530, las funciones del Externo son solo del servidor: nadie con sesión, y nadie sin ella", () => {
  const sql = sinComentarios(leer("../supabase/migrations/530_liquidaciones_el_proveedor_llena.sql"));
  const creadas = [...sql.matchAll(/create or replace function public\.(\w+)\(/g)].map(m => m[1]);
  const delServidor = [...sql.matchAll(/'(liq_externo_\w+)\(/g)].map(m => m[1]);
  const delEquipo = ["liq_enlace_llena", "liq_externo_devolver"];
  assert.deepEqual(creadas.filter(f => !delEquipo.includes(f)).sort(), [...delServidor].sort(), "cada función del Externo está en la lista de las que solo llama el servidor");
  assert.equal(new Set(delServidor).size, delServidor.length);
  assert.match(sql, /execute format\('revoke all on function public\.%s from public, anon, authenticated', fn\);/);
  assert.match(sql, /execute format\('grant execute on function public\.%s to service_role', fn\);/);
  // Las dos del equipo van con sesión, y cada una comprueba adentro quién puede antes de hacer nada.
  for (const [funcion, permiso] of [["liq_enlace_llena", /^begin\s+if not public\.liquidaciones_puede\('liquidaciones\.aprobar'\) then\s+raise exception/], ["liq_externo_devolver", /^begin\s+if not public\.liquidaciones_puede\(\) then\s+raise exception/]]) {
    const cuerpo = sql.slice(sql.indexOf(`create or replace function public.${funcion}(`));
    assert.match(cuerpo.slice(cuerpo.indexOf("begin")), permiso, funcion);
    assert.match(sql, new RegExp(`revoke all on function public\\.${funcion}\\([a-z, ]+\\) from public, anon;`));
    assert.match(sql, new RegExp(`grant execute on function public\\.${funcion}\\([a-z, ]+\\) to authenticated, service_role;`));
  }
});

test("En la 530, cada cosa que escribe el proveedor pasa primero por el candado de la base", () => {
  const sql = sinComentarios(leer("../supabase/migrations/530_liquidaciones_el_proveedor_llena.sql"));
  const cuerpoDe = funcion => { const desde = sql.indexOf(`create or replace function public.${funcion}(`); const c = sql.slice(desde, sql.indexOf("$$;", desde)); return c.slice(c.indexOf("begin")); };
  for (const funcion of ["liq_externo_periodo", "liq_externo_actividades", "liq_externo_cantidad", "liq_externo_adicional", "liq_externo_adicional_quitar", "liq_externo_archivo", "liq_externo_archivo_quitar", "liq_externo_entregar"]) {
    assert.match(cuerpoDe(funcion), /^begin\s+p := public\.liq_externo_tomar\(p_acceso, p_planilla\);/, funcion);
  }
  assert.match(cuerpoDe("liq_externo_empezar"), /^begin\s+perform public\.liq_externo_contrato\(p_acceso, p_contrato, true\);/);
  // El candado: el enlace activo, el contrato mostrado y con permiso de llenar, la planilla en borrador y sin entregar.
  const tomar = cuerpoDe("liq_externo_tomar");
  assert.match(tomar, /for update;[\s\S]*perform public\.liq_externo_contrato\(p_acceso, p\.contrato_id, true\);[\s\S]*if p\.estado <> 'borrador' then raise exception[\s\S]*if found and e\.estado = 'entregada' then\s+raise exception/);
  const contrato = cuerpoDe("liq_externo_contrato");
  assert.match(contrato, /a\.cortado_at is not null\s+or \(a\.vence_el is not null and a\.vence_el < \(now\(\) at time zone 'America\/Guayaquil'\)::date\)/);
  assert.match(contrato, /not exists \(select 1 from public\.leads l where l\.id = a\.lead_id and l\.obra_id = k\.obra_id\)/);
  assert.match(contrato, /if not v_llena then raise exception/);
});

test("La 530 no cambia las tablas ni las funciones de Liquidaciones: agrega las suyas", () => {
  const sql = sinComentarios(leer("../supabase/migrations/530_liquidaciones_el_proveedor_llena.sql"));
  for (const funcion of [...sql.matchAll(/create or replace function public\.(\w+)\(/g)].map(m => m[1])) assert.match(funcion, /^liq_(externo_\w+|enlace_llena)$/, funcion);
  assert.deepEqual([...new Set([...sql.matchAll(/alter table public\.(\w+)/g)].map(m => m[1]))].sort(), ["liq_contrato_accesos", "liq_planilla_entregas"]);
  assert.deepEqual([...sql.matchAll(/create table if not exists public\.(\w+)/g)].map(m => m[1]), ["liq_planilla_entregas"]);
  assert.ok(!/drop (table|function|column)/.test(sql));
  // El enlace que ya veía un contrato no empieza a llenar solo.
  assert.match(sql, /add column if not exists llena boolean not null default false;/);
  // «Enviar a revisión» del proveedor no es el envío a aprobación del equipo, ni aprueba ni paga nada.
  assert.ok(!/public\.liq_(enviar|aprobar|aprobar_precio|pagar|observar)\(/.test(sql));
});

test("La tabla de las entregas nace con su organización, y con sesión solo se lee", () => {
  const sql = sinComentarios(leer("../supabase/migrations/530_liquidaciones_el_proveedor_llena.sql"));
  assert.match(sql, /planilla_id\s+bigint primary key references public\.liq_planillas\(id\) on delete cascade/);
  assert.match(sql, /organizacion_id\s+bigint not null default public\.organizacion_actual\(\) references public\.organizaciones\(id\)/);
  assert.match(sql, /alter table public\.liq_planilla_entregas enable row level security;/);
  assert.match(sql, /create policy "liquidaciones lee" on public\.liq_planilla_entregas for select to authenticated\s+using \(\(select public\.liquidaciones_puede\(\)\)\);/);
  assert.equal([...sql.matchAll(/create policy/g)].length, 1, "una sola regla, y es de lectura");
  assert.match(sql, /revoke all on public\.liq_planilla_entregas from public, anon, authenticated;/);
  assert.match(sql, /grant select on public\.liq_planilla_entregas to authenticated;/);
});

// ── La hoja del proveedor: cómo se dice cada cosa (reglasDeLlenar.js) ──

const SQL_530 = "../supabase/migrations/530_liquidaciones_el_proveedor_llena.sql";
const CARPETA_DE_LA_HOJA = "../src/modules/documentos/liquidacion/";
/** La planilla como le llega a la hoja: lo que la base contesta, pasado por la lista del servidor. */
const laHoja = (mas = {}) => loQueLlena(loQueDaLaBase(mas));
const devueltaPorVera = { estado: "devuelta", devuelta_at: "2026-12-17T15:00:00Z", devuelta_texto: "Revisá el mueble alto.", devuelta_nombre: "Arq. Vera" };

test("En su lista, la planilla que tiene para llenar dice en qué está: para llenar, en revisión o devuelta con su nota", () => {
  assert.deepEqual(paraLlenarDice({ numero: 2, entrega: null }), { sello: { texto: "Para llenar", tono: "ambar" }, dice: "Tocá para llenarla.", nota: "" });
  assert.equal(paraLlenarDice({ numero: 2, entrega: { estado: "llenando" } }).dice, "Tocá para seguir llenándola.");
  const enviada = paraLlenarDice({ numero: 2, entrega: { estado: "entregada", entregada_at: "2026-12-16T15:00:00Z" } });
  assert.deepEqual(enviada.sello, { texto: "En revisión", tono: "gris" });
  assert.equal(enviada.dice, "La enviaste a revisión el 16 de diciembre de 2026. Tocá para verla.");
  const devuelta = paraLlenarDice({ numero: 2, entrega: devueltaPorVera });
  assert.deepEqual(devuelta.sello, { texto: "Te la devolvieron", tono: "mal" });
  assert.equal(devuelta.nota, "Arq. Vera, el 17 de diciembre de 2026: «Revisá el mueble alto.»");
});

test("El día que se dice es el de Ecuador: lo enviado a las 22:00 del 16 no sale como del 17", () => {
  assert.match(paraLlenarDice({ entrega: { estado: "entregada", entregada_at: "2026-12-17T03:00:00Z" } }).dice, /el 16 de diciembre de 2026/);
});

test("El título de la hoja dice para qué es: para llenar, para corregir o en revisión", () => {
  assert.equal(tituloDeLaHoja(laHoja()), "Planilla de liquidación N° 2 · para llenar");
  assert.equal(tituloDeLaHoja(laHoja({ entrega: devueltaPorVera })), "Planilla de liquidación N° 2 · para corregir");
  assert.equal(tituloDeLaHoja(laHoja({ entrega: { estado: "entregada" } })), "Planilla de liquidación N° 2 · en revisión");
});

test("Mientras la llena no hay aviso arriba; devuelta muestra la nota, y enviada dice que ya no se cambia", () => {
  assert.equal(enQueEstaDice(laHoja()), null);
  const devuelta = enQueEstaDice(laHoja({ entrega: devueltaPorVera }));
  assert.equal(devuelta.tono, "mal");
  assert.equal(devuelta.texto, "Arq. Vera, el 17 de diciembre de 2026: «Revisá el mueble alto.»");
  const enviada = enQueEstaDice(laHoja({ entrega: { estado: "entregada", entregada_at: "2026-12-16T15:00:00Z" } }));
  assert.equal(enviada.titulo, "La enviaste a revisión el 16 de diciembre de 2026");
  assert.match(enviada.pie, /^Ya no se puede cambiar\./);
});

test("Los renglones salen todos, con su número, lo de las planillas anteriores junto y lo que calculó la base", () => {
  const renglones = renglonesParaLlenar(laHoja());
  assert.deepEqual(renglones[0], { id: 50, titulo: "COCINA" });
  assert.deepEqual(renglones[1], { id: 51, n: 1, descripcion: "Mueble bajo de cocina", unidad: "ml", contratado: 6, precio: 180, antes: 3, esta: 2, acumulado: 5, saldo: 1, valor: 360, pasa: false, conRespaldo: true });
});

test("La hoja no hace la cuenta de un renglón: muestra lo que mandó la base, aunque no sea cantidad por precio", () => {
  const dato = loQueDaLaBase();
  Object.assign(dato.d.rubros[1], { valor_esta: 999.99, acumulado: 77, saldo: -71 });
  const [, r] = renglonesParaLlenar(loQueLlena(dato));
  assert.deepEqual([r.valor, r.acumulado, r.saldo], [999.99, 77, -71]);
});

test("La columna de lo anterior se llama por sus planillas, y en la primera planilla no sale", () => {
  assert.equal(tituloDeLoAnterior(laHoja()), "PLANILLA 1");
  assert.equal(tituloDeLoAnterior({ planilla: { numero: 4 }, cuentas: [{ numero: 1 }, { numero: 2 }, { numero: 3 }, { numero: 4 }] }), "PLANILLAS 1 A 3");
  assert.equal(tituloDeLoAnterior({ planilla: { numero: 1 }, cuentas: [{ numero: 1 }] }), "");
});

test("De cada planilla anterior dice en qué está y cuánto", () => {
  assert.deepEqual(anterioresDicen(laHoja()), ["Planilla 1 · Pagada · $759,00"]);
});

test("«Lo que se paga» sale con los números de la base, y el total es el que ella calculó", () => {
  const pago = loQueSePaga(laHoja());
  assert.deepEqual(pago.renglones, [
    { texto: "Planilla sin IVA", valor: 360 }, { texto: "IVA 15 %", valor: 54 }, { texto: "Fondo de garantía 5 %", valor: -18 },
    { texto: "Trabajos adicionales, con IVA", valor: 92 },
  ]);
  assert.equal(pago.total, 488);
  assert.equal(adicionalesDe(laHoja())[0].valor_calculado, 80);
});

test("Sus archivos se reparten: los que respaldan un renglón del contrato, los de un adicional y los anexos", () => {
  const sale = laHoja({ mios: [
    { id: 801, nombre: "medicion.pdf", linea_id: 6051, rubro_id: 51, ruta: `${CARPETA}1767040000001-medicion.pdf` },
    { id: 802, nombre: "foto.jpg", linea_id: 71, rubro_id: null, ruta: `${CARPETA}1767040000002-foto.jpg` },
    { id: 803, nombre: "acta.pdf", linea_id: null, rubro_id: null, ruta: `${CARPETA}1767040000003-acta.pdf` },
  ] });
  const suyos = misArchivos(sale);
  assert.deepEqual(suyos.deRubro.get(51).map(a => a.id), [801]);
  assert.deepEqual(suyos.deLinea.get(71).map(a => a.id), [802]);
  assert.deepEqual(suyos.anexos.map(a => a.id), [803]);
  assert.ok(!JSON.stringify(sale.mios).includes("liquidaciones/"), "a la hoja no le llega la ruta del depósito");
});

test("Un número se muestra con coma y hasta cuatro decimales; el cero queda vacío, que es lo que falta escribir", () => {
  assert.equal(numeroDice(0), "");
  assert.equal(numeroDice(null), "");
  assert.equal(numeroDice(1234.5), "1.234,50");
  assert.equal(numeroDice(12.3456), "12,3456");
  // Para corregirlo va sin el punto de los miles, que al escribir se confunde con los decimales.
  assert.equal(numeroParaCorregir(1234.5), "1234,5");
  assert.equal(numeroParaCorregir(0), "");
});

test("Lo escrito en una casilla se lee como número: vacío es cero, y lo que no se puede guardar se dice ahí mismo", () => {
  assert.deepEqual(numeroEscrito(""), { v: 0 });
  assert.deepEqual(numeroEscrito("1.234,5"), { v: 1234.5 });
  assert.deepEqual(numeroEscrito("1234.5"), { v: 1234.5 });
  assert.deepEqual(numeroEscrito("12,34567"), { v: 12.3457 });
  for (const mal of ["doce", "-1", "10000000"]) assert.ok(numeroEscrito(mal).error, mal);
  // Lo que la hoja acepta, el servidor también: el mismo tope y los mismos decimales.
  assert.equal(TOPE_DE_LA_HOJA, NUMERO_MAS_GRANDE);
  for (const t of ["0,0001", "9999999", "1.234,5", "12,34567"]) assert.equal(numeroLimpio(numeroEscrito(t).v), numeroEscrito(t).v, t);
  // Y lo que se muestra para corregir se vuelve a leer igual.
  for (const v of [1234.5, 0.0001, 9999999, 12.3457]) assert.equal(numeroEscrito(numeroParaCorregir(v)).v, v);
});

test("Con un error de conexión se sigue en la hoja; los frenos de la base no son de conexión: con uno, la hoja se vuelve a leer", () => {
  const portal = leer("../src/modules/documentos/PortalExterno.jsx");
  // Lo que dice la página cuando no llega al servidor.
  const dePagina = [...portal.matchAll(/error: (?:d\.error \|\| )?"((?:No hay conexión|No se pudo abrir)[^"]*)"/g)].map(x => x[1]);
  assert.equal(dePagina.length, 2);
  for (const m of [...dePagina, "No se pudo guardar. Probá de nuevo."]) assert.ok(esDeConexion(m), m);
  const frenos = [...leer(SQL_530).matchAll(/raise exception '([^'%]+)'/g)].map(x => x[1]);
  assert.ok(frenos.length > 15, "se leyeron los frenos de la 530");
  const delServidor = ["Este enlace es solo para ver: no puede llenar la planilla.", "Esa planilla ya pasó a aprobación: ya no se llena.", "Esa planilla no está entre las tuyas."];
  const servidor = leer("../api/_llenarLaPlanilla.js");
  for (const m of delServidor) assert.ok(servidor.includes(m), m);
  for (const m of [...frenos, ...delServidor]) assert.ok(!esDeConexion(m), m);
});

test("El período no se manda si termina antes de empezar; con una fecha sola o sin ninguna, sí", () => {
  const frase = periodoMal("2026-12-10", "2026-12-01");
  assert.equal(frase, "El período termina antes de empezar: revisá las dos fechas.");
  assert.equal(periodoMal("2026-12-01", "2026-12-10"), "");
  assert.equal(periodoMal("2026-12-01", null), "");
  assert.equal(periodoMal(null, null), "");
  assert.ok(leer(SQL_530).includes(`raise exception '${frase}'`), "es la misma frase con que frena la base");
});

test("Un trabajo adicional sin nada escrito se quita sin preguntar; con algo, se pregunta", () => {
  assert.equal(adicionalVacio({ descripcion: "", cantidad: 0, precio_unitario: 0 }, []), true);
  assert.equal(adicionalVacio({ descripcion: "Repisa", cantidad: 0, precio_unitario: 0 }, []), false);
  assert.equal(adicionalVacio({ descripcion: "", cantidad: 1, precio_unitario: 0 }, []), false);
  assert.equal(adicionalVacio({ descripcion: "", cantidad: 0, precio_unitario: 0 }, [{ id: 1 }]), false);
});

test("Al renglón que pasa lo contratado se le dice por cuánto y que necesita respaldo", () => {
  const escribir = v => v.toFixed(2).replace(".", ",");
  assert.equal(pasaDice({ acumulado: 7.5, contratado: 6, unidad: "ml" }, escribir), "pasa lo contratado: +1,50 ml · necesita respaldo");
  assert.equal(pasaDice({ acumulado: 7.5, contratado: 6, unidad: "ml" }, escribir, true), "pasa lo contratado: +1,50 ml · con respaldo");
});

test("Si a un renglón le falta el respaldo se decide como en la base: tiene alguno, de quien sea, o no tiene", () => {
  // La base deja enviar cuando el renglón tiene algún archivo, lo haya subido el proveedor o el equipo (migración 530).
  const sql = leer(SQL_530);
  assert.ok(sql.includes("r.acumulado > r.contratado and not exists (select 1 from public.liq_archivos a where a.linea_id = r.linea)"));
  assert.ok(sql.includes("if not exists (select 1 from public.liq_archivos a where a.linea_id = r.id) then"));
  // El servidor dice lo mismo con lo que la base le da de cada renglón, y la hoja lo lee.
  const sin = loQueDaLaBase();
  sin.d.rubros[1].respaldos = []; sin.d.otras[0].respaldos = [];
  const sale = loQueLlena(sin);
  assert.deepEqual([sale.rubros[1].con_respaldo, sale.otras[0].con_respaldo], [false, false]);
  assert.equal(renglonesParaLlenar(sale)[1].conRespaldo, false);
  assert.equal(renglonesParaLlenar(laHoja())[1].conRespaldo, true);
  const hoja = pantalla("LlenarLaPlanilla.jsx");
  assert.match(hoja, /haceFalta: r\.pasa && !r\.conRespaldo, texto, ancho \}\);/);
  assert.match(hoja, /\{pasaDice\(r, cantidad, r\.conRespaldo\)\}/);
  assert.match(hoja, /haceFalta: !l\.con_respaldo, texto: "Subir el respaldo"/);
});

test("La franja del equipo dice en qué está la planilla que tocó un proveedor, y solo deja devolver la que él envió", () => {
  assert.equal(laEntregaDice(null), null);
  const firma = "Carla Ensayo · Carpintería Inventada (por su enlace)";
  assert.ok(leer(SQL_530).includes("|| ' (por su enlace)'"), "así firma la base");
  const llenando = laEntregaDice({ estado: "llenando", externo_nombre: firma });
  assert.equal(llenando.titulo, "Carla Ensayo · Carpintería Inventada la está llenando por su enlace");
  assert.equal(llenando.devolver, false);
  const enviada = laEntregaDice({ estado: "entregada", externo_nombre: firma, entregada_at: "2026-12-16T15:00:00Z" });
  assert.equal(enviada.titulo, "Carla Ensayo · Carpintería Inventada la llenó por su enlace y la envió a revisión el 16 de diciembre de 2026");
  assert.equal(enviada.devolver, true);
  const devuelta = laEntregaDice({ ...devueltaPorVera, externo_nombre: firma });
  assert.equal(devuelta.devolver, false);
  assert.equal(devuelta.texto, "Arq. Vera, el 17 de diciembre de 2026: «Revisá el mueble alto.»");
  assert.equal(puedeLlenarDice({ llena: true, llenaPor: "Arq. Vera" }), "Llena las planillas por su enlace · se lo permitió Arq. Vera");
  assert.equal(puedeLlenarDice({ llena: false }), "");
});

// ── La hoja del proveedor y la lista: el cableado ──

const pantalla = archivo => sinComentarios(leer(`${CARPETA_DE_LA_HOJA}${archivo}`));

test("La hoja para llenar se carga recién cuando el proveedor abre una: quien solo mira no la baja", () => {
  const lista = pantalla("PlanillasDelExterno.jsx");
  assert.match(lista, /const LlenarLaPlanilla = lazy\(\(\) => import\("\.\/LlenarLaPlanilla"\)\);/);
  assert.ok(!/^import .*LlenarLaPlanilla/m.test(lista), "no se carga de entrada");
  assert.match(lista, /\{\(c\.para_llenar \|\| \[\]\)\.map\(p => \{/);
  assert.match(lista, /\{c\.puede_empezar && \(/);
  assert.match(lista, /abrirLaHoja\(`p\$\{p\.id\}`, \{ que: "liq-llenar-ver", planillaId: p\.id \}/);
  assert.match(lista, /abrirLaHoja\(`k\$\{c\.contrato\.id\}`, \{ que: "liq-llenar-empezar", contratoId: c\.contrato\.id \}/);
  // Al volver de la hoja la lista se pide de nuevo: la planilla pudo quedar enviada.
  assert.match(lista, /const volverDeLlenar = async motivo => \{\s*setLlenando\(null\); setAviso\(motivo \|\| ""\);\s*if \(typeof window !== "undefined"\) window\.scrollTo\?\.\(0, 0\);\s*await alDia\(\);/);
  // Y al empezar una: si después se vuelve sin conexión, la lista ya muestra la planilla abierta.
  assert.match(lista, /if \(pedido\.que === "liq-llenar-empezar"\) alDia\(\);/);
  assert.match(lista, /pedir\(\{ que: "liq-llenar-lista" \}\)/);
});

test("Todo lo que piden la hoja y la lista es algo que el servidor atiende, y no queda ningún pedido del servidor sin usar", () => {
  const pedidos = new Set([...`${pantalla("LlenarLaPlanilla.jsx")}${pantalla("PlanillasDelExterno.jsx")}`.matchAll(/que: "(liq-llenar-[a-z-]+)"/g)].map(m => m[1]));
  for (const que of pedidos) assert.ok(ES_DE_LLENAR(que), que);
  const delServidor = [...sinComentarios(leer("../api/_llenarLaPlanilla.js")).matchAll(/"(liq-llenar-[a-z-]+)"/g)].map(m => m[1]).filter(ES_DE_LLENAR);
  assert.deepEqual([...new Set(delServidor)].sort(), [...pedidos].sort());
});

test("La hoja no toca la base: todo lo pide al servidor con su llave, y directo al depósito va solo el archivo, con el permiso de un uso", () => {
  const hoja = pantalla("LlenarLaPlanilla.jsx");
  assert.deepEqual([...hoja.matchAll(/supabase\.[\w.]+/g)].map(m => m[0]), ["supabase.storage.from"]);
  assert.match(hoja, /await supabase\.storage\.from\("task-files"\)\.uploadToSignedUrl\(permiso\.ruta, permiso\.token, listo\);/);
  assert.ok(!/\.rpc\(|\.from\("liq|fetch\(/.test(hoja));
  // La ruta la arma el servidor: la hoja manda el nombre y el tamaño, y sube adonde le dicen.
  assert.match(hoja, /\{ que: "liq-llenar-subir-permiso", planillaId: id, nombre: listo\.name, tamano: listo\.size \}/);
  assert.match(hoja, /\{ que: "liq-llenar-subir-listo", ruta: permiso\.ruta, nombre: listo\.name, \.\.\.destino \}/);
  for (const archivo of ["PlanillasDelExterno.jsx", "reglasDeLlenar.js"]) assert.ok(!/supabase/.test(pantalla(archivo)), archivo);
});

test("La hoja no hace cuentas de plata: no suma ni multiplica, muestra lo que contestó la base", () => {
  const hoja = pantalla("LlenarLaPlanilla.jsx");
  assert.ok(!/\.reduce\(/.test(hoja), "no suma");
  assert.ok(!/[\w)\]]\s\*\s[\w(]/.test(hoja), "no multiplica");
  // Cada respuesta del servidor reemplaza la planilla entera: lo que se ve es lo de la base.
  assert.match(hoja, /if \(r\?\.planilla\) \{ dAhora\.current = r\.planilla; sinGuardar\.current = ""; setD\(r\.planilla\);/);
});

test("Lo que se guarda va en fila, de a uno, y un adicional se arma con lo que hay en la base cuando le toca", () => {
  const hoja = pantalla("LlenarLaPlanilla.jsx");
  assert.match(hoja, /const paso = cola\.current\.then\(async \(\) => \{\s*const ahora = dAhora\.current;\s*const cuerpo = armar\(ahora\);/);
  assert.match(hoja, /cola\.current = paso;/);
  // Si se armara al escribir, dos casillas del mismo adicional guardadas seguidas se pisarían.
  assert.match(hoja, /const guardarAdicional = \(lineaId, campo, v\) => encolar\(ahora => \{\s*const l = adicionalesDe\(ahora\)\.find\(/);
});

test("Lo que se estaba escribiendo se guarda antes de enviar, de volver y de subir un archivo", () => {
  const hoja = pantalla("LlenarLaPlanilla.jsx");
  assert.match(hoja, /const volver = async \(\) => \{\s*apuro\.current\?\.\(\);\s*await cola\.current;/);
  assert.match(hoja, /const enviar = async \(\) => \{\s*if \(enviando\) return;\s*setEnviando\(true\);\s*apuro\.current\?\.\(\);\s*await cola\.current;/);
  assert.match(hoja, /apuro\.current\?\.\(\);\s*await cola\.current;\s*const listo = await comprimirImagen\(archivo\);/);
  // Y al pasar a otra aplicación o cerrar la pestaña.
  assert.match(hoja, /document\.addEventListener\("visibilitychange", apurar\);/);
  assert.match(hoja, /window\.addEventListener\("pagehide", alIrse\);/);
  // Si lo último no se guardó, no se envía.
  assert.match(hoja, /if \(sinGuardar\.current\) \{ setEnviando\(false\); setConfirmando\(false\); return; \}/);
});

test("En la hoja, las fechas del período van adentro de una caja que corta, y las casillas tienen letra de 16", () => {
  const hoja = pantalla("LlenarLaPlanilla.jsx");
  // En el iPad el casillero de fecha del sistema se sale de su lugar.
  assert.equal([...hoja.matchAll(/type="date"/g)].length, 1);
  assert.match(hoja, /<span style=\{\{ display: "block", overflow: "hidden", maxWidth: 190 \}\}>\s*<input type="date"/);
  // Con letra de menos de 16 el iPhone agranda la página al tocar una casilla.
  assert.match(hoja, /const casilla = \{.*fontSize: 16,/);
});

test("«Enviar a revisión» pide confirmar, y con algo pendiente no envía: muestra qué falta", () => {
  const hoja = pantalla("LlenarLaPlanilla.jsx");
  assert.match(hoja, /if \(pide\.length\) \{ setFaltaAlgo\(true\);/);
  assert.match(hoja, /\{confirmando && !pide\.length \? \(/);
  assert.match(hoja, /if \(\(dAhora\.current\.pide \|\| \[\]\)\.length\) \{ setEnviando\(false\); setConfirmando\(false\); setFaltaAlgo\(true\); return; \}/);
  assert.match(hoja, /encolar\(\(\) => \(\{ que: "liq-llenar-enviar" \}\)\)/);
});

// ── El lado del equipo: el permiso de llenar y la franja de la planilla ──

test("El permiso de llenar no se escribe a mano: lo cambia la función de la base, y sin la 530 el panel sale como antes", () => {
  const datos = pantalla("datosDelEnlace.js");
  assert.match(datos, /supabase\.rpc\("liq_enlace_llena", \{ p_contrato: contratoId, p_acceso: accesoId, p_llena: !!llena \}\)/);
  assert.ok(!/\.(insert|update|delete|upsert)\(/.test(datos));
  // Primero con las columnas de la 530; si no están, como antes, y el panel no ofrece dejar llenar.
  assert.match(datos, /select\("acceso_id,creado_nombre,created_at,llena,llena_nombre"\)\.eq\("contrato_id", contrato\.id\);\s*if \(!con\.error\) return \{ \.\.\.con, con530: true \};/);
  assert.match(datos, /select\("acceso_id,creado_nombre,created_at"\)\.eq\("contrato_id", contrato\.id\)\), con530: false \};/);
  const panel = pantalla("EnlaceDelExterno.jsx");
  assert.match(panel, /\{a\.ve && datos\.con530 && \(/);
  assert.match(panel, /onClick=\{\(\) => llenar\(a, !a\.llena\)\}/);
});

test("En la 530, dejar llenar es solo del Director o de quien da el visto de la oficina, y a quien ya ve el contrato", () => {
  const sql = sinComentarios(leer(SQL_530));
  const funcion = sql.slice(sql.indexOf("function public.liq_enlace_llena("), sql.indexOf("function public.liq_enlace_llena(") + 1400);
  assert.match(funcion, /begin\s*if not public\.liquidaciones_puede\('liquidaciones\.aprobar'\) then/);
  assert.match(funcion, /Primero hay que mostrarle el contrato a ese Externo\./);
  assert.match(sql, /llena\s+boolean not null default false/);
});

test("La franja del equipo se carga aparte, sale solo en un borrador y no dibuja nada si ningún proveedor tocó la planilla", () => {
  const ficha = sinComentarios(leer("../src/modules/liquidaciones/FichaPlanilla.jsx"));
  assert.match(ficha, /const EntregaDelProveedor = lazy\(\(\) => import\("\.\.\/documentos\/liquidacion\/EntregaDelProveedor"\)\);/);
  assert.ok(!/^import .*documentos/m.test(ficha), "Liquidaciones no carga nada del CDE de entrada");
  assert.match(ficha, /\{p\.estado === "borrador" && \(\s*<Suspense fallback=\{null\}>\s*<EntregaDelProveedor planillaId=\{p\.id\} onCambio=\{\(\) => hecho\(\{\}\)\} \/>/);
  const franja = pantalla("EntregaDelProveedor.jsx");
  assert.match(franja, /const dice = laEntregaDice\(entrega\);\s*if \(!dice\) return null;/);
  // Lee su tabla, y nada más: no trae Documentos ni Liquidaciones enteros a la planilla.
  assert.deepEqual([...franja.matchAll(/^import .* from "([^"]+)";$/gm)].map(m => m[1]), ["react", "../../../theme/colors", "./datosDeLaEntrega", "./reglasDeLlenar"]);
});

test("La franja lee las entregas con sus columnas por nombre y devuelve con la función de la base, que pide la nota", () => {
  const datos = pantalla("datosDeLaEntrega.js");
  assert.match(datos, /from\("liq_planilla_entregas"\)\s*\.select\("planilla_id,estado,externo_nombre,empezada_por_el,entregada_at,devuelta_at,devuelta_texto,devuelta_nombre"\)\s*\.eq\("planilla_id", planillaId\)\.maybeSingle\(\);/);
  assert.match(datos, /supabase\.rpc\("liq_externo_devolver", \{ p_planilla: planillaId, p_texto: texto \}\)/);
  assert.ok(!/\.(insert|update|delete|upsert)\(|select\(\s*\)|select\("\*"\)/.test(datos));
  // En una base sin la 530 la tabla no está: la franja no sale y la planilla se ve como siempre.
  assert.match(datos, /return error \? null : data \|\| null;/);
  const franja = pantalla("EntregaDelProveedor.jsx");
  const frase = "Para devolverla hay que escribir qué tiene que corregir.";
  assert.ok(franja.includes(`setAviso("${frase}"); return;`));
  assert.ok(leer(SQL_530).includes(`raise exception '${frase}'`), "la base pide lo mismo");
});

test("En la 530, devolverla es de quien ve Liquidaciones, solo si el proveedor la envió y sigue en borrador, y cierra la tarea de revisarla", () => {
  const sql = sinComentarios(leer(SQL_530));
  const desde = sql.indexOf("function public.liq_externo_devolver(");
  const funcion = sql.slice(desde, desde + 1900);
  assert.match(funcion, /begin\s*if not public\.liquidaciones_puede\(\) then/);
  assert.match(funcion, /if p\.estado <> 'borrador' then raise exception/);
  assert.match(funcion, /if not found or e\.estado <> 'entregada' then/);
  assert.match(funcion, /update public\.tasks t set status = 'listo' where t\.id = any\(e\.tareas\)/);
  assert.match(funcion, /perform public\.liq_anota\(p\.contrato_id, p\.id, 'devuelta'/);
});

