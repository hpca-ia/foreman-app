// LAS PRUEBAS DE LA DEUDA CON PROVEEDORES (migración 225), EN LA BASE DE PRUEBAS.
//
//   npm run probar-deuda
//
// La cuenta vive en la base (deuda_con_proveedores), así que se prueba en una
// base. Esto NO escribe nada en ella: copia la forma de las tablas en tablas
// temporales —que solo ve esta conexión y desaparecen al terminar—, crea ahí una
// copia temporal de la función tal como está en la migración, la llena con
// datos inventados y revisa caso por caso. Al final deshace todo.
//
// Lo llama scripts/probar-deuda.sh, que se niega si la conexión no es la de
// foreman-pruebas.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const pg = createRequire(import.meta.url)("pg");
// La función como quedó en la ÚLTIMA migración que la define (225, 227, 241…):
// probar una vieja es probar una cuenta que la base ya no tiene.
const MIGRACIONES = path.join(AQUI, "../supabase/migrations");
const laUltima = readdirSync(MIGRACIONES).filter(n => /^\d+_.*\.sql$/.test(n)).sort()
  .filter(n => readFileSync(path.join(MIGRACIONES, n), "utf8").includes("function public.deuda_con_proveedores(")).pop();
const migracion = readFileSync(path.join(MIGRACIONES, laUltima), "utf8");

// Solo la función, apuntando a las tablas temporales.
const crear = migracion.slice(migracion.indexOf("create or replace function"), migracion.indexOf("$$;") + 3)
  .replace("public.deuda_con_proveedores", "pg_temp.deuda_con_proveedores")
  .replace("set search_path = public", "set search_path = pg_temp");

const TABLAS = ["obras", "compras_solicitudes", "compras_adjuntos", "obra_facturas", "obra_pagos"];
const c = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

let obra = 900000;  // cada caso, su propia obra inventada (y su lead, con el mismo número)
let id = 900000;
const nuevo = () => ++id;

async function fila(tabla, datos) {
  const cols = Object.keys(datos);
  await c.query(`insert into pg_temp.${tabla} (${cols.join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")})`, Object.values(datos));
}
/** Una obra nueva con su lead; devuelve su número. */
async function obraNueva() { obra += 1; await fila("obras", { id: obra, lead_id: obra, nombre: `Obra inventada ${obra}` }); return obra; }
async function orden(o, datos) { const s = nuevo(); await fila("compras_solicitudes", { id: s, lead_id: o, estado: "comprada", tr: s, descripcion: "Compra inventada", ...datos }); return s; }
async function papel(o, datos) { const f = nuevo(); await fila("obra_facturas", { id: f, obra_id: o, clase: "factura", ...datos }); return f; }
async function pago(f, monto, datos = {}) { await fila("obra_pagos", { id: nuevo(), factura_id: f, monto, ...datos }); }
async function enganchar(s, f) { await c.query("update pg_temp.compras_solicitudes set factura_id = $1 where id = $2", [f, s]); }
/** Una factura con sus datos: número y RUC. */
const conDatos = (total, extra = {}) => ({ total, numero_factura: "001-001-000000123", ruc: "0990000000001", razon_social: "PROVEEDOR INVENTADO S.A.", ...extra });

async function deuda(o) {
  const { rows } = await c.query("select * from pg_temp.deuda_con_proveedores(array[$1::bigint])", [o]);
  return rows.map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v) && !["ruc", "proveedor"].includes(k) ? Number(v) : v])));
}
const sola = filas => { assert.equal(filas.length, 1, `se esperaba una fila y hay ${filas.length}`); return filas[0]; };
const plata = r => ({ deuda: r.deuda, con: r.con_factura, sin: r.sin_factura, aFavor: r.a_favor });

test.before(async () => {
  await c.connect();
  await c.query("begin");
  for (const t of TABLAS) await c.query(`create temp table ${t} (like public.${t} including defaults)`);
  await c.query(crear);
});
test.after(async () => { await c.query("rollback"); await c.end(); });

test("orden comprada sin ningún pago ni papel: se debe entera, sin factura", async () => {
  const o = await obraNueva();
  await orden(o, { monto: 1000, proveedor: "Ferretería inventada" });
  const r = sola(await deuda(o));
  assert.deepEqual(plata(r), { deuda: 1000, con: 0, sin: 1000, aFavor: 0 });
  assert.equal(r.falta_facturar, 1000);
  assert.equal(r.proveedor, "Ferretería inventada");
});

test("solo el anticipo: $10.000 con $4.000 anticipados y sin factura = $6.000 sin factura", async () => {
  const o = await obraNueva();
  const s = await orden(o, { monto: 10000 });
  const a = await papel(o, { clase: "anticipo", total: 4000, tr: s });
  await enganchar(s, a); await pago(a, 4000, { forma: "transferencia" });
  const r = sola(await deuda(o));
  assert.deepEqual(plata(r), { deuda: 6000, con: 0, sin: 6000, aFavor: 0 });
  assert.equal(r.pagado, 4000);
  assert.equal(r.falta_facturar, 10000);
});

test("el ejemplo de Hernán: llega una factura de $7.000 y se le aplica el anticipo = $3.000 con + $3.000 sin", async () => {
  const o = await obraNueva();
  const s = await orden(o, { monto: 10000 });
  const a = await papel(o, { clase: "anticipo", total: 4000, tr: s });
  await enganchar(s, a); await pago(a, 4000);
  await papel(o, conDatos(7000, { tr: s }));   // factura parcial, por su TR
  const r = sola(await deuda(o));
  assert.deepEqual(plata(r), { deuda: 6000, con: 3000, sin: 3000, aFavor: 0 });
  assert.equal(r.facturado, 7000);
  assert.equal(r.falta_facturar, 3000);
  assert.equal(r.documentos.length, 2);
});

test("proforma: la de una orden comprada cuenta, sin factura; la suelta sin pagar no cuenta", async () => {
  const o = await obraNueva();
  const s = await orden(o, { monto: 2000 });
  const p = await papel(o, { clase: "proforma", total: 2000, tr: s });
  await enganchar(s, p);
  await papel(o, { clase: "proforma", total: 900, razon_social: "OTRO INVENTADO" });
  const filas = await deuda(o);
  assert.equal(filas.length, 2);
  const deLaOrden = filas.find(f => f.tipo === "orden"), suelta = filas.find(f => f.tipo === "documento");
  assert.deepEqual(plata(deLaOrden), { deuda: 2000, con: 0, sin: 2000, aFavor: 0 });
  assert.deepEqual(plata(suelta), { deuda: 0, con: 0, sin: 0, aFavor: 0 });
  assert.equal(suelta.falta_facturar, 0);
});

test("factura completa: la orden queda con factura; si la factura es más barata, manda la factura", async () => {
  const o = await obraNueva();
  const s = await orden(o, { monto: 1000 });
  const f = await papel(o, conDatos(1000, { tr: s }));
  await enganchar(s, f); await pago(f, 400);
  assert.deepEqual(plata(sola(await deuda(o))), { deuda: 600, con: 600, sin: 0, aFavor: 0 });

  const o2 = await obraNueva();
  const s2 = await orden(o2, { monto: 1000 });
  const f2 = await papel(o2, conDatos(900, { tr: s2 }));
  await enganchar(s2, f2); await pago(f2, 400);
  const r = sola(await deuda(o2));
  assert.deepEqual(plata(r), { deuda: 500, con: 500, sin: 0, aFavor: 0 });
  assert.equal(r.valor, 900);
  assert.equal(r.falta_facturar, 0);
});

test("lo pagado como factura pero sin número, sin RUC y sin clave es a cuenta: sin factura", async () => {
  const o = await obraNueva();
  const s = await orden(o, { monto: 563.04 });
  const f = await papel(o, { total: 563.04, tr: s, razon_social: "INVENTADO" });
  await enganchar(s, f); await pago(f, 489.6);
  const r = sola(await deuda(o));
  assert.deepEqual(plata(r), { deuda: 73.44, con: 0, sin: 73.44, aFavor: 0 });
  assert.equal(r.falta_facturar, 563.04);
});

test("el RUC solo no hace factura (Hernán, 16/12; migración 241): sin número ni clave sigue a cuenta", async () => {
  const o = await obraNueva();
  const s = await orden(o, { monto: 1000 });
  const f = await papel(o, { total: 1000, tr: s, ruc: "0990000000001", razon_social: "PROVEEDOR INVENTADO S.A." });
  await enganchar(s, f); await pago(f, 1000);
  const r = sola(await deuda(o));
  assert.deepEqual(plata(r), { deuda: 0, con: 0, sin: 0, aFavor: 0 });
  assert.equal(r.facturado, 0);
  assert.equal(r.falta_facturar, 1000);
});

test("el mismo papel suelto (caja chica), con RUC y sin número: falta facturar", async () => {
  const o = await obraNueva();
  const f = await papel(o, { total: 40, ruc: "0990000000001", razon_social: "PROVEEDOR INVENTADO S.A." });
  await pago(f, 40);
  const r = sola(await deuda(o));
  assert.equal(r.deuda, 0);
  assert.equal(r.falta_facturar, 40);
});

test("con número sí es factura, tenga o no RUC", async () => {
  const o = await obraNueva();
  const s = await orden(o, { monto: 1000 });
  const f = await papel(o, conDatos(1000, { tr: s }));
  await enganchar(s, f); await pago(f, 400);
  const r = sola(await deuda(o));
  assert.deepEqual(plata(r), { deuda: 600, con: 600, sin: 0, aFavor: 0 });
  assert.equal(r.falta_facturar, 0);
});

test("varios anticipos de una orden: se suman todos", async () => {
  const o = await obraNueva();
  const s = await orden(o, { monto: 3000 });
  const a = await papel(o, { clase: "anticipo", total: 1200, tr: s });
  await enganchar(s, a); await pago(a, 500); await pago(a, 700);
  const r = sola(await deuda(o));
  assert.deepEqual(plata(r), { deuda: 1800, con: 0, sin: 1800, aFavor: 0 });
  assert.equal(r.pagado, 1200);
});

test("pagado de más: queda a favor, la deuda no baja de cero y sale el aviso", async () => {
  const o = await obraNueva();
  const s = await orden(o, { monto: 82.54 });
  const f = await papel(o, conDatos(82.54, { tr: s }));
  await enganchar(s, f); await pago(f, 84.62);
  const r = sola(await deuda(o));
  assert.deepEqual(plata(r), { deuda: 0, con: 0, sin: 0, aFavor: 2.08 });
  assert.equal(r.alerta, "pagado_de_mas");
});

test("orden anulada: no cuenta", async () => {
  const o = await obraNueva();
  await orden(o, { monto: 5000, estado: "anulada" });
  assert.equal((await deuda(o)).length, 0);
});

test("factura sin orden: se cuenta como antes, papel por papel", async () => {
  const o = await obraNueva();
  const f = await papel(o, conDatos(500));
  await pago(f, 200);
  const r = sola(await deuda(o));
  assert.equal(r.tipo, "documento");
  assert.deepEqual(plata(r), { deuda: 300, con: 300, sin: 0, aFavor: 0 });
});

test("anticipo sin orden: se debe sin factura, y lo pagado sin factura queda por facturar", async () => {
  const o = await obraNueva();
  await papel(o, { clase: "anticipo", total: 3000, razon_social: "INVENTADO" });
  const pagado = await papel(o, { clase: "anticipo", total: 5000, razon_social: "INVENTADO" });
  await pago(pagado, 5000);
  const filas = await deuda(o);
  const sinPagar = filas.find(f => f.valor === 3000), yaPagado = filas.find(f => f.valor === 5000);
  assert.deepEqual(plata(sinPagar), { deuda: 3000, con: 0, sin: 3000, aFavor: 0 });
  assert.deepEqual(plata(yaPagado), { deuda: 0, con: 0, sin: 0, aFavor: 0 });
  assert.equal(yaPagado.falta_facturar, 5000);
});

test("anticipo sin orden liquidado con su factura: lo pagado con él se le aplica a la factura", async () => {
  const o = await obraNueva();
  const f = await papel(o, conDatos(7000));
  const a = await papel(o, { clase: "anticipo", total: 4000, facturada_con_id: f });
  await pago(a, 4000);
  const filas = await deuda(o);
  const laFactura = filas.find(x => x.factura_id === f), elAnticipo = filas.find(x => x.factura_id === a);
  assert.deepEqual(plata(laFactura), { deuda: 3000, con: 3000, sin: 0, aFavor: 0 });
  assert.equal(laFactura.pagado, 4000);
  assert.deepEqual(plata(elAnticipo), { deuda: 0, con: 0, sin: 0, aFavor: 0 });
  // Sumando las dos filas, nada se cuenta dos veces.
  assert.equal(filas.reduce((t, x) => t + x.deuda, 0), 3000);
});

test("aprobada que nadie compró: no es deuda, va en «sin comprar»", async () => {
  const o = await obraNueva();
  await orden(o, { monto: 460, estado: "aprobada" });
  const r = sola(await deuda(o));
  assert.deepEqual(plata(r), { deuda: 0, con: 0, sin: 0, aFavor: 0 });
  assert.equal(r.sin_comprar, 460);
  assert.equal(r.falta_facturar, 0);
});

test("aprobada marcada pagada en Compras sin ningún papel: queda por facturar y avisa", async () => {
  const o = await obraNueva();
  await orden(o, { monto: 2670.3, estado: "aprobada", pagado_at: new Date(), pagado_monto: 2670.3 });
  const r = sola(await deuda(o));
  assert.equal(r.deuda, 0);
  assert.equal(r.sin_comprar, 0);
  assert.equal(r.falta_facturar, 2670.3);
  assert.equal(r.alerta, "pagada_sin_documento");
});

test("retención: es un pago más, y se cuenta aparte", async () => {
  const o = await obraNueva();
  const s = await orden(o, { monto: 1000 });
  const f = await papel(o, conDatos(1000, { tr: s }));
  await enganchar(s, f);
  await pago(f, 900, { forma: "transferencia" }); await pago(f, 20, { forma: "Retención" });
  const r = sola(await deuda(o));
  assert.deepEqual(plata(r), { deuda: 80, con: 80, sin: 0, aFavor: 0 });
  assert.equal(r.retenido, 20);
});

test("facturado mayor que la orden: vale lo facturado y avisa", async () => {
  const o = await obraNueva();
  const s = await orden(o, { monto: 1000 });
  const f = await papel(o, conDatos(1100, { tr: s }));
  await enganchar(s, f);
  const r = sola(await deuda(o));
  assert.equal(r.valor, 1100);
  assert.deepEqual(plata(r), { deuda: 1100, con: 1100, sin: 0, aFavor: 0 });
  assert.equal(r.alerta, "facturado_mayor");
});

test("lo que pasó a Oficina ya no lo debe la obra", async () => {
  const o = await obraNueva();
  const s = await orden(o, { monto: 1000 });
  const f = await papel(o, conDatos(1000, { tr: s, a_oficina: 600 }));
  await enganchar(s, f); await pago(f, 400);
  assert.deepEqual(plata(sola(await deuda(o))), { deuda: 0, con: 0, sin: 0, aFavor: 0 });
});

test("nota de crédito: lo que le queda va a favor, no resta deuda", async () => {
  const o = await obraNueva();
  const f = await papel(o, conDatos(500));
  const nc = await papel(o, conDatos(-150, { clase: "nota_credito" }));
  await pago(f, 100, { nota_credito_id: nc, forma: "nota de crédito" });
  const filas = await deuda(o);
  assert.deepEqual(plata(filas.find(x => x.factura_id === f)), { deuda: 400, con: 400, sin: 0, aFavor: 0 });
  assert.deepEqual(plata(filas.find(x => x.factura_id === nc)), { deuda: 0, con: 0, sin: 0, aFavor: 50 });
});

test("el monto de la orden: la cotización elegida; con varias y ninguna elegida, no se inventa", async () => {
  const o = await obraNueva();
  const s = await orden(o, {});
  const c1 = nuevo(), c2 = nuevo();
  await fila("compras_adjuntos", { id: c1, solicitud_id: s, tipo: "cotizacion", monto: 1200, storage_path: "inventado/1.pdf" });
  await fila("compras_adjuntos", { id: c2, solicitud_id: s, tipo: "cotizacion", monto: 1500, storage_path: "inventado/2.pdf" });
  let r = sola(await deuda(o));
  assert.equal(r.alerta, "sin_monto");
  assert.equal(r.deuda, 0);
  await c.query("update pg_temp.compras_solicitudes set proforma_id = $1 where id = $2", [c2, s]);
  r = sola(await deuda(o));
  assert.equal(r.valor_orden, 1500);
  assert.deepEqual(plata(r), { deuda: 1500, con: 0, sin: 1500, aFavor: 0 });
});

test("un papel anulado no cuenta, ni sus pagos", async () => {
  const o = await obraNueva();
  const f = await papel(o, conDatos(800, { anulada_at: new Date() }));
  await pago(f, 100);
  assert.equal((await deuda(o)).length, 0);
});
