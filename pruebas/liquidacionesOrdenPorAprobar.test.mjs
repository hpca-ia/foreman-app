// LIQUIDACIONES: UN RENGLÓN CONTRA UNA ORDEN DE CAMBIO QUE TODAVÍA NO SE APROBÓ
//
// Hernán, 29/12/2026: «para qué se pondría a qué rubro del presupuesto se pone
// cada rubro?... se debe poder escoger de las ODC aún no aprobadas también».
// El trabajo de una orden de cambio sin aprobar no tiene rubro en el
// presupuesto: el renglón va contra su adición y, al aprobarse, pasa solo al
// rubro que sale de ella (migración 247). Datos inventados.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { destinoDelRenglon, dichoDelDestino, detalleDelDestino } from "../src/modules/liquidaciones/reglas.js";

const leer = ruta => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");

const ORDENES = [
  { id: 9, codigo: "OC-09", numero: 9, titulo: "Paneles", estado: "enviada", anulada: false, reemplazada_at: null },
  { id: 8, codigo: "OC-08", numero: 8, titulo: "Anulada", estado: "enviada", anulada: true, reemplazada_at: null },
  { id: 7, numero: 7, titulo: "En borrador", estado: "borrador", anulada: false, reemplazada_at: null },
];
const LINEAS = [
  { id: 501, orden_id: 9, tipo: "aumenta", item: "ADIC-01", descripcion: "Panelado en laca azul" },
  { id: 801, orden_id: 8, tipo: "aumenta", item: "ADIC-01", descripcion: "Algo que se anuló" },
  { id: 701, orden_id: 7, tipo: "aumenta", item: "", descripcion: "Mesa de vidrio" },
];
const con = { ordenes: ORDENES, lineas: LINEAS };

test("con rubro, se dice su número y su descripción, como siempre", () => {
  const d = destinoDelRenglon({ obra_rubro_id: 12, orden_cambio_linea_id: null }, { rubro: { id: 12, numero: "7.2", descripcion: "Muebles altos de cocina en melamina" }, ...con });
  assert.equal(d.tipo, "rubro");
  assert.equal(dichoDelDestino(d), "7.2 Muebles altos de cocina en m");
  assert.equal(dichoDelDestino(d, { corto: true }), "7.2");
  assert.equal(detalleDelDestino(d), "Muebles altos de cocina en melamina");
});

test("el rubro manda: si tiene rubro y además partida (la orden ya se aprobó), se dice el rubro", () => {
  const d = destinoDelRenglon({ obra_rubro_id: 12, orden_cambio_linea_id: 501 }, { rubro: { id: 12, numero: "OC-09-01", descripcion: "Panelado" }, ...con });
  assert.equal(d.tipo, "rubro");
  assert.equal(dichoDelDestino(d), "OC-09-01 Panelado");
});

test("sin rubro ni partida, falta elegir", () => {
  const d = destinoDelRenglon({ obra_rubro_id: null, orden_cambio_linea_id: null }, con);
  assert.equal(d.tipo, "falta");
  assert.equal(dichoDelDestino(d), "Elegir rubro");
  assert.equal(dichoDelDestino(d, { corto: true }), "Elegir");
  assert.equal(detalleDelDestino(d), "");
});

test("contra una adición de una orden enviada: dice la orden, que está por aprobar, y qué pasa al aprobarse", () => {
  const d = destinoDelRenglon({ obra_rubro_id: null, orden_cambio_linea_id: 501 }, con);
  assert.deepEqual({ tipo: d.tipo, numero: d.numero, espera: d.espera }, { tipo: "partida", numero: "OC-09", espera: true });
  assert.equal(dichoDelDestino(d), "OC-09 por aprobar · ADIC-01 Panelado e");
  assert.equal(dichoDelDestino(d, { corto: true }), "OC-09 por aprobar");
  assert.equal(detalleDelDestino(d), "ADIC-01 Panelado en laca azul · Al aprobarse la orden de cambio, pasa solo a su rubro.");
});

test("una orden en borrador también espera, y sin código se arma con su número", () => {
  const d = destinoDelRenglon({ orden_cambio_linea_id: 701 }, con);
  assert.equal(d.espera, true);
  assert.equal(dichoDelDestino(d, { corto: true }), "OC-07 por aprobar");
});

test("si la orden se anuló, ya no espera: lo dice y pide el rubro", () => {
  const d = destinoDelRenglon({ orden_cambio_linea_id: 801 }, con);
  assert.equal(d.espera, false);
  assert.equal(dichoDelDestino(d), "OC-08 ya no espera: elegir rubro");
  assert.equal(dichoDelDestino(d, { corto: true }), "OC-08: elegir");
  assert.equal(detalleDelDestino(d), "La OC-08 se anuló. Hay que elegirle un rubro.");
});

test("quien no ve las órdenes de cambio no lee nada inventado: ni que espera ni que no", () => {
  const d = destinoDelRenglon({ orden_cambio_linea_id: 501 }, { ordenes: [], lineas: [] });
  assert.deepEqual({ tipo: d.tipo, espera: d.espera, texto: d.texto }, { tipo: "partida", espera: null, texto: "" });
  assert.equal(dichoDelDestino(d), "Orden de cambio");
  assert.equal(detalleDelDestino(d), "");
});

// ── La migración ──

const sql = leer("supabase/migrations/247_liquidaciones_contra_orden_por_aprobar.sql");
const funcion = (texto, nombre) => {
  const i = texto.indexOf(`create or replace function public.${nombre}(`);
  assert.ok(i >= 0, `no está ${nombre}`);
  return texto.slice(i, texto.indexOf("end $$;", i) + "end $$;".length);
};

test("«qué le falta» es la de la 243 con solo las dos preguntas por el rubro cambiadas", () => {
  const vieja = funcion(leer("supabase/migrations/243_liq_que_falta_no_se_corta.sql"), "liq_que_falta");
  const esperada = vieja
    .replace("select cr.orden, cr.descripcion, cr.obra_rubro_id, cr.cantidad as contratado",
      "select cr.orden, cr.descripcion, cr.obra_rubro_id, cr.orden_cambio_linea_id, cr.cantidad as contratado")
    .replace(`    if r.obra_rubro_id is null then
      falta := falta || format('Falta el rubro del presupuesto de «%s», en el contrato.', r.descripcion);
    end if;`,
    `    if r.obra_rubro_id is null and r.orden_cambio_linea_id is null then
      falta := falta || format('Falta el rubro del presupuesto de «%s», en el contrato.', r.descripcion);
    elsif r.obra_rubro_id is null and not public.liq_partida_espera(r.orden_cambio_linea_id) then
      falta := falta || format('La orden de cambio de «%s» ya no espera aprobación: falta elegir su rubro, en el contrato.', r.descripcion);
    end if;`)
    .replace("    if r.obra_rubro_id is null then falta := falta || format('Falta el rubro del presupuesto de «%s».', r.descripcion); end if;",
      `    if r.obra_rubro_id is null and r.orden_cambio_linea_id is null then
      falta := falta || format('Falta el rubro del presupuesto de «%s».', r.descripcion);
    elsif r.obra_rubro_id is null and not public.liq_partida_espera(r.orden_cambio_linea_id) then
      falta := falta || format('La orden de cambio de «%s» ya no espera aprobación: falta elegir su rubro.', r.descripcion);
    end if;`);
  assert.notEqual(esperada, vieja);
  assert.equal(funcion(sql, "liq_que_falta"), esperada);
});

test("«qué le falta» la definen la 237, la 243 y la 247, y ninguna otra", () => {
  // Si aparece otra entre la 243 y la 247, la 247 habría partido de una versión vieja.
  const carpeta = new URL("../supabase/migrations/", import.meta.url);
  const las = readdirSync(carpeta).filter(f => /^\d+_.*\.sql$/.test(f))
    .filter(f => readFileSync(new URL(f, carpeta), "utf8").includes("create or replace function public.liq_que_falta("))
    .map(f => parseInt(f, 10)).sort((x, y) => x - y);
  assert.deepEqual(las, [237, 243, 247]);
});

test("la 247 no toca lo que devuelven el contrato ni la planilla, que también lee el enlace del proveedor", () => {
  assert.ok(!sql.includes("function public.liq_contrato("));
  assert.ok(!sql.includes("function public.liq_planilla("));
});

test("al aprobar y al deshacer, y al borrar la partida, la base avisa que es una función: una planilla enviada no se traba", () => {
  for (const f of ["liq_sigue_a_su_partida", "liq_suelta_su_partida"]) {
    const cuerpo = funcion(sql, f);
    assert.match(cuerpo, /security definer set search_path = public/);
    assert.match(cuerpo, /set_config\('liq\.funcion', 'si', true\)/);
    assert.match(cuerpo, /set_config\('liq\.funcion', v_antes, true\)/);
    assert.match(cuerpo, /liq_contrato_rubros/);
    assert.match(cuerpo, /liq_planilla_lineas/);
  }
  assert.match(sql, /after insert on public\.obra_rubros\s+for each row when \(new\.orden_cambio_linea_id is not null\)/);
  assert.match(sql, /before delete on public\.obra_rubros\s+for each row when \(old\.orden_cambio_linea_id is not null\)/);
  assert.match(sql, /before delete on public\.orden_cambio_lineas/);
});

test("la partida tiene que ser una adición de una orden de la misma obra, y elegir un rubro la saca", () => {
  const cuerpo = funcion(sql, "liq_anota_su_partida");
  assert.match(cuerpo, /l\.tipo <> 'quita'/);
  assert.match(cuerpo, /v_obra_de_la_orden is distinct from v_obra/);
  assert.match(cuerpo, /select r\.orden_cambio_linea_id into new\.orden_cambio_linea_id\s+from public\.obra_rubros r where r\.id = new\.obra_rubro_id/);
});

test("la migración no cambia datos que ya había", () => {
  const sinComentarios = sql.split("\n").filter(l => !l.trim().startsWith("--")).join("\n");
  const fuera = sinComentarios.replace(/create or replace function[\s\S]*?\$\$;/g, "");
  assert.ok(!/^\s*(update|delete|insert)\b/im.test(fuera));
});

// ── Las pantallas ──

test("guardar la partida escribe las dos cosas juntas: sin rubro y con su partida", () => {
  const datos = leer("src/modules/liquidaciones/datos.js");
  const i = datos.indexOf("export async function guardarPartida(");
  const cuerpo = datos.slice(i, datos.indexOf("\n}\n", i));
  assert.match(cuerpo, /update\(\{ obra_rubro_id: null, orden_cambio_linea_id: Number\(lineaId\) \}\)/);
  assert.match(cuerpo, /SIN_247/);
});

test("el contrato y la planilla ofrecen las órdenes por aprobar de a una adición, nunca la orden entera", () => {
  for (const [archivo, tabla] of [["FichaContrato.jsx", "liq_contrato_rubros"], ["FichaPlanilla.jsx", "liq_planilla_lineas"]]) {
    const fuente = leer(`src/modules/liquidaciones/${archivo}`);
    assert.match(fuente, /porAprobar=\{porAprobar\} ordenEntera=\{false\}/, archivo);
    assert.ok(fuente.includes(`datos.guardarPartida("${tabla}"`), archivo);
    assert.match(fuente, /ordenesParaGastar\(ocs\.ordenes, ocs\.lineas/, archivo);
  }
});

test("el contrato lee la partida de cada renglón aparte, y si no puede, abre igual", () => {
  const datos = leer("src/modules/liquidaciones/datos.js");
  const i = datos.indexOf("async function conSusPartidas(");
  const cuerpo = datos.slice(i, datos.indexOf("\n}\n", i));
  assert.match(cuerpo, /if \(error \|\| !data\?\.length\) return rubros \|\| \[\];/);
  assert.match(cuerpo, /select\("id,orden_cambio_linea_id"\)/);
});
