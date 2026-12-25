// El anticipo de una orden de compra (Hernán, 3/12/2026: «la ODC solo aprueba
// un anticipo… debe saber qué porcentaje o cantidad anticipar. Así queda atado
// también cuánto se debe al proveedor»).
//
//   node --test pruebas/
//
// Todos los números son inventados.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TODO, PCT, MONTO, anticipoEscrito, anticipoParaGuardar, anticipoDe, anticipoEnPalabras, notaDelAnticipo,
  plataDeLaCompra } from "../src/modules/compras/anticipo.js";

const codigoDe = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
// El espacio que pone el formato de números puede ser el común o el que no corta.
const liso = t => String(t).replace(/ | /g, " ");

test("sin nada escrito se paga todo: es lo de siempre", () => {
  assert.deepEqual(anticipoEscrito({}), { tipo: TODO, valor: null });
  assert.deepEqual(anticipoEscrito({ anticipo_pct: null, anticipo_monto: null }), { tipo: TODO, valor: null });
  assert.equal(anticipoDe({}, 2000), null);
  assert.equal(notaDelAnticipo(null), "");
  assert.deepEqual(anticipoParaGuardar({ tipo: TODO, valor: "50" }, 2000), { campos: { anticipo_pct: null, anticipo_monto: null } });
});

test("el caso del pedido: una cotización de 2.000 y se anticipa el 50 %", () => {
  const g = anticipoParaGuardar({ tipo: PCT, valor: "50" }, 2000);
  assert.deepEqual(g, { campos: { anticipo_pct: 50, anticipo_monto: null } });
  const a = anticipoDe(g.campos, 2000);
  assert.deepEqual(a, { tipo: PCT, pct: 50, monto: 1000, base: 2000, saldo: 1000 });
  assert.equal(liso(anticipoEnPalabras(a)), "50 % · $1.000,00 de $2.000,00");
  assert.equal(liso(notaDelAnticipo(a)), "Se aprueba un anticipo: 50 % · $1.000,00 de $2.000,00. El saldo, $1.000,00, se paga después.");
});

test("o se dice en plata: 700 de 2.000", () => {
  const g = anticipoParaGuardar({ tipo: MONTO, valor: "700" }, 2000);
  assert.deepEqual(g, { campos: { anticipo_pct: null, anticipo_monto: 700 } });
  const a = anticipoDe(g.campos, 2000);
  assert.deepEqual(a, { tipo: MONTO, pct: null, monto: 700, base: 2000, saldo: 1300 });
  // No se inventa el porcentaje que nadie escribió.
  assert.equal(liso(anticipoEnPalabras(a)), "$700,00 de $2.000,00");
});

test("el monto de un porcentaje no se guarda: sigue al monto de la compra", () => {
  const pedido = { anticipo_pct: 40, anticipo_monto: null };
  assert.equal(anticipoDe(pedido, 1000).monto, 400);
  // Se corrigió la cotización, o se aprobó una parte: el 40 % es de lo de ahora.
  assert.equal(anticipoDe(pedido, 1250).monto, 500);
  // Sin un monto cierto se dice el porcentaje y nada más.
  const sinBase = anticipoDe(pedido, null);
  assert.equal(sinBase.monto, null);
  assert.equal(anticipoEnPalabras(sinBase), "40 %");
  assert.equal(notaDelAnticipo(sinBase), "Se aprueba un anticipo: 40 %. El saldo se paga después.");
});

test("lo que no es un anticipo no se guarda como anticipo", () => {
  assert.match(anticipoParaGuardar({ tipo: PCT, valor: "" }, 2000).error, /qué porcentaje/);
  assert.match(anticipoParaGuardar({ tipo: PCT, valor: "0" }, 2000).error, /qué porcentaje/);
  assert.match(anticipoParaGuardar({ tipo: PCT, valor: "100" }, 2000).error, /100 % es pagar todo/);
  assert.match(anticipoParaGuardar({ tipo: MONTO, valor: "" }, 2000).error, /cuánto se anticipa/);
  assert.match(anticipoParaGuardar({ tipo: MONTO, valor: "-5" }, 2000).error, /cuánto se anticipa/);
  // Igual o más que la compra es pagar todo.
  assert.match(liso(anticipoParaGuardar({ tipo: MONTO, valor: "2000" }, 2000).error), /igual o mayor que la compra \(\$2\.000,00\)/);
  // Sin monto de la compra todavía, la cantidad se acepta: no hay contra qué compararla.
  assert.deepEqual(anticipoParaGuardar({ tipo: MONTO, valor: "300" }, null), { campos: { anticipo_pct: null, anticipo_monto: 300 } });
});

// ── Lo aprobado contra lo pagado ────────────────────────────────────────

const filasDe = r => Object.fromEntries(r.filas.map(f => [f.k, f.texto ?? f.valor]));

test("aprobada con anticipo y sin comprar: se dice el anticipo, y todavía no se le debe nada a nadie", () => {
  const r = plataDeLaCompra({ estado: "aprobada", base: 2000, de: "cotizacion", anticipo: anticipoDe({ anticipo_pct: 50 }, 2000), pagado: 0 });
  assert.deepEqual(r.filas.map(f => f.k), ["compra", "anticipo"]);
  assert.equal(liso(filasDe(r).anticipo), "50 % · $1.000,00");
  assert.deepEqual(r.avisos, []);
});

test("comprada y pagado el anticipo: queda atado cuánto se le debe al proveedor", () => {
  const r = plataDeLaCompra({ estado: "comprada", base: 2000, de: "cotizacion", anticipo: anticipoDe({ anticipo_pct: 50 }, 2000),
    pagado: 1000, segun: "control", documento: { clase: "anticipo", total: 1000 } });
  const f = filasDe(r);
  assert.deepEqual({ ...f, anticipo: liso(f.anticipo) }, { compra: 2000, anticipo: "50 % · $1.000,00", pagado: 1000, debe: 1000 });
  assert.equal(r.filas.find(f => f.k === "pagado").nota, "según el control de obra");
  assert.deepEqual(r.avisos, []);
});

test("se pagó más que el anticipo antes de recibir: se avisa; con la compra recibida, pagar el saldo es lo esperado", () => {
  const anticipo = anticipoDe({ anticipo_monto: 1000 }, 2000);
  const antes = plataDeLaCompra({ estado: "comprada", base: 2000, anticipo, pagado: 1500, segun: "control" });
  assert.deepEqual(antes.avisos.map(liso), ["Se pagaron $500,00 más que el anticipo aprobado, y la compra todavía no se recibió."]);
  assert.equal(filasDe(antes).debe, 500);
  const despues = plataDeLaCompra({ estado: "recibida", base: 2000, anticipo, pagado: 2000, segun: "control" });
  assert.deepEqual(despues.avisos, []);
  assert.equal(filasDe(despues).debe, "Nada: está pagada entera");
});

test("se pagó menos que el anticipo: se dice cuánto falta", () => {
  const r = plataDeLaCompra({ estado: "comprada", base: 2000, anticipo: anticipoDe({ anticipo_pct: 50 }, 2000), pagado: 400, segun: "control" });
  assert.deepEqual(r.avisos.map(liso), ["Del anticipo aprobado faltan pagar $600,00."]);
  assert.equal(filasDe(r).debe, 1600);
});

test("en el control hay un anticipo cargado y ningún pago contra él: se dice", () => {
  const r = plataDeLaCompra({ estado: "comprada", base: 1200, anticipo: null, pagado: 0, segun: "control", documento: { clase: "anticipo", total: 1000 } });
  assert.deepEqual(r.avisos.map(liso), ["En el control hay un anticipo a proveedor por $1.000,00 y ningún pago registrado contra él."]);
  assert.equal(filasDe(r).debe, 1200);
});

test("sin anticipo también queda dicho lo que se debe; y pagar de más se avisa", () => {
  const parte = plataDeLaCompra({ estado: "recibida", base: 730.25, pagado: 400, segun: "control" });
  assert.deepEqual(filasDe(parte), { compra: 730.25, pagado: 400, debe: 330.25 });
  const deMas = plataDeLaCompra({ estado: "recibida", base: 82.54, pagado: 84.62, segun: "control" });
  assert.deepEqual(deMas.avisos.map(liso), ["Se pagaron $2,08 más que el monto de la compra."]);
  // Un gasto de oficina: lo pagado es lo que dice el pedido.
  const oficina = plataDeLaCompra({ estado: "comprada", base: 90, pagado: 90, segun: "pedido" });
  assert.equal(oficina.filas.find(f => f.k === "pagado").nota, "según este pedido");
});

test("un porcentaje sin monto cierto no inventa la plata: se dice que falta el monto", () => {
  const r = plataDeLaCompra({ estado: "aprobada", base: null, anticipo: anticipoDe({ anticipo_pct: 30 }, null), pagado: 0 });
  assert.deepEqual(r.filas.map(f => [f.k, f.texto]), [["anticipo", "30 %"]]);
  assert.match(r.avisos[0], /todavía no tiene un monto cierto/);
});

// ── El código, por su texto ─────────────────────────────────────────────

test("el servidor usa la misma cuenta: api/_anticipo.js es copia exacta", () => {
  assert.equal(codigoDe("../api/_anticipo.js"), codigoDe("../src/modules/compras/anticipo.js"));
});

test("la migración 209 guarda lo escrito —porcentaje o cantidad, uno solo— y no cambia datos", () => {
  const sql = codigoDe("../supabase/migrations/209_anticipo_de_la_compra.sql");
  assert.match(sql, /add column if not exists anticipo_pct\s+numeric\(5,2\)/);
  assert.match(sql, /add column if not exists anticipo_monto numeric\(14,2\)/);
  assert.match(sql, /check \(anticipo_pct is null or anticipo_monto is null\)/);
  assert.doesNotMatch(sql, /\b(update|delete|drop|truncate)\b/i);
});

test("sin la 209 la pantalla no muestra el anticipo ni lo manda a guardar", () => {
  const c = codigoDe("../src/modules/compras/compras.js");
  assert.match(c, /export async function hayAnticipoEnLaBase\(\)/);
  // Sin nombrar las columnas: pedirlas por nombre en una base sin la 209 es un
  // error de la base, y en producción cada uno manda un aviso.
  const sonda = c.slice(c.indexOf("export async function hayAnticipoEnLaBase()"), c.indexOf("/** Dejar escrito el anticipo del pedido."));
  assert.match(sonda, /from\("compras_solicitudes"\)\.select\("\*"\)\.limit\(1\)/);
  assert.match(sonda, /_hayAnticipo = "anticipo_pct" in data\[0\] && "anticipo_monto" in data\[0\];/);
  assert.doesNotMatch(sonda, /select\("anticipo_/);
  const p = codigoDe("../src/modules/compras/ModalSolicitud.jsx");
  assert.match(p, /const puedeEditarAnticipo = conAnticipo && !congelada/);
  assert.match(p, /const anticipoListo = base => \(puedeEditarAnticipo \? anticipoParaGuardar\(anticipoForm, base\) : null\);/);
  assert.match(p, /const campoDelAnticipo = conAnticipo && /);
  assert.match(p, /const anticipoGuardado = conAnticipo && viva \? /);
});

test("el anticipo queda escrito con el visto, y solo lo cambia quien aprueba una vez aprobado", () => {
  const p = codigoDe("../src/modules/compras/ModalSolicitud.jsx");
  // Aprobar por renglones y aprobar entera llevan el anticipo en el mismo movimiento.
  assert.match(p, /monto: cuenta\.total, \.\.\.\(ant\?\.campos \|\| \{\}\) \}/);
  assert.match(p, /const extra = \{ \.\.\.\(reponer \|\| \{\}\), \.\.\.\(ant\?\.campos \|\| \{\}\) \};/);
  // Quien pide lo propone hasta que hay visto (o el admin con la orden reabierta: editarAprobada.js).
  assert.match(p, /\(apruebo \|\| \(comoSuya && ANTES_DEL_VISTO\.includes\(estado\)\)\)/);
  assert.match(codigoDe("../src/modules/compras/editarAprobada.js"), /export const ANTES_DEL_VISTO = \["borrador", "requiere_info", "pendiente_aprobacion"\];/);
  // Cambiarlo después queda dicho en el historial y les llega a los de la compra.
  assert.match(p, /Cambió lo que se paga al comprar\./);
});

test("quien compra lo ve al pagar, y lo pagado se mira contra el control", () => {
  const p = codigoDe("../src/modules/compras/ModalSolicitud.jsx");
  // Cuánto se paga, en % o en plata, vive en su propio archivo (CuantoSePaga.jsx).
  assert.match(p, /<CuantoSePaga total=\{compra\.monto\} valor=\{compra\.pagaAhora\}[\s\S]{0,120}? anticipo=\{anticipoGuardado\}/);
  const cuanto = codigoDe("../src/modules/compras/CuantoSePaga.jsx");
  assert.match(cuanto, /className="anticipo-para-compras"/);
  assert.match(cuanto, /className="usar-el-anticipo"/);
  assert.match(p, /className="plata-de-la-compra"/);
  const c = codigoDe("../src/modules/compras/compras.js");
  assert.match(c, /\.in\("factura_id", \[f\.id, f\.facturada_con_id\]\.filter\(Boolean\)\)/);
});

test("desde el correo el anticipo se ve antes de aprobar y queda dicho al aprobar", () => {
  assert.match(codigoDe("../src/portal/AprobarCompra.jsx"), /className="anticipo-del-visto"/);
  const s = codigoDe("../api/portal.js");
  assert.match(s, /const delAnticipo = aprueba \? notaDelAnticipo\(anticipoDe\(compra, compra\.monto\)\) : "";/);
  assert.match(codigoDe("../api/_aviso-aprobar.js"), /fila\("Al comprar se paga"/);
  assert.match(codigoDe("../src/modules/compras/pdfSolicitud.js"), /Al comprar se paga un anticipo: /);
});

test("en la lista, el monto estimado dice «estimado» y no una «e» sola", () => {
  const p = codigoDe("../src/modules/compras/ModuloCompras.jsx");
  assert.match(p, /<span className="monto-estimado"[^>]*>estimado<\/span>/);
  assert.doesNotMatch(p, /marginLeft: 2 \}\}>e<\/span>/);
});
