// Qué es el papel de cada TR.
//
// Hernán, 15/12/2026: «NOVA en control revise y vea qué TR tienen factura y
// cuáles no. Así se cierra el ciclo también con proveedores». Eligió revisar
// todas, también las de caja chica, y que lo que no es factura lo confirme una
// persona con un toque.
//
// Datos inventados: el RUC, los números y los nombres no son de nadie.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { papelesPorRevisar, loQueEs, queHacerConElPapel, estadoDelPapel, NO_ES_FACTURA, PEDIDO_QUE_ES,
  alConfirmarSinFactura, alDeshacerSinFactura, alDecirQueEsFactura, alOlvidarElPapel } from "../src/modules/controlObra/papelDeLaTR.js";
import { resumenDeTR } from "../src/modules/controlObra/estadoDeLasTR.js";
import { esACuenta } from "../src/modules/compras/anticipos.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const codigoDe = ruta => leer(ruta).split("\n").filter(l => !l.trim().startsWith("//")).join("\n");

function conSuDigito(d48) {
  const pesos = [...d48].reverse().map((c, i) => Number(c) * (2 + (i % 6)));
  const r = 11 - (pesos.reduce((a, b) => a + b, 0) % 11);
  return d48 + String(r === 11 ? 0 : r === 10 ? 1 : r);
}
const CLAVE = conSuDigito("10122026" + "01" + "1790000000001" + "2" + "001001" + "000000123" + "12345678" + "1");
const AHORA = "2026-12-15T15:00:00.000Z";

const doc = (id, mas = {}) => ({ id, obra_id: 14, tr: 100 + id, clase: "factura", total: 1150, numero_factura: null, ruc: null,
  razon_social: "FERRETERIA INVENTADA", clave_acceso: null, sri_estado: null, archivo_url: `obra-14/${id}.pdf`, facturada_con_id: null,
  anulada_at: null, papel_revisado_at: null, sin_factura_at: null, planilla_id: 1, ...mas });
const sriAutorizada = (total, mas = {}) => ({
  estado: "ok", hallazgos: [], clave: CLAVE, revisado_at: AHORA,
  proveedor: { numeroRuc: "1790000000001", razonSocial: "FERRETERIA INVENTADA S.A." },
  comprobante: { tipo: "factura", numero: "001-001-000000123", ruc: "1790000000001", razonSocial: "FERRETERIA INVENTADA S.A.",
    fechaEmision: "10/12/2026", importeTotal: total },
  autorizacion: { estado: "AUTORIZADO" }, ...mas,
});
const leida = (mas = {}) => loQueEs({ es: "factura_electronica", clave_acceso: CLAVE, numero: "001-001-000000123", ruc: "1790000000001",
  razon_social: "Ferreteria Inventada", fecha: "2026-12-10", total: 1150, por_que: "RIDE de una factura electrónica", ...mas });

test("se revisan los papeles de lo que dice cerrar la compra, una sola vez", () => {
  const lista = [
    doc(1), doc(2, { clase: "nota_venta" }), doc(3, { clase: "recibo" }),
    doc(4, { clase: "anticipo" }), doc(5, { clase: "proforma" }), doc(6, { clase: "nota_credito" }), doc(7, { clase: "pasaje" }),
    doc(8, { archivo_url: null }), doc(9, { anulada_at: AHORA }), doc(10, { facturada_con_id: 1 }),
    doc(11, { papel_revisado_at: AHORA }), doc(12, { sri_estado: "ok", clave_acceso: CLAVE }), doc(13, { sri_estado: "grave" }),
    doc(14, { sri_estado: "sin_respuesta" }), doc(15, { sri_estado: "solo_ruc" }), doc(16, { sin_factura_at: AHORA }),
    doc(17, { clase: null }),
  ];
  assert.deepEqual(papelesPorRevisar(lista).map(d => d.id), [1, 2, 3, 14, 15, 17]);
});

test("lo que contesta NOVA se limpia: lo que no conoce es «otro», y la clave solo si son 49", () => {
  assert.equal(loQueEs({ es: "factura" }).es, "otro");
  assert.equal(loQueEs({ es: "transferencia" }).es, "transferencia");
  assert.equal(loQueEs({ clave_acceso: "123" }).clave, "");
  assert.equal(loQueEs({ clave_acceso: CLAVE.slice(0, 20) + " " + CLAVE.slice(20) }).clave, CLAVE);
  assert.equal(loQueEs({ total: "$1.150,00" }).total, null, "con coma decimal no se adivina");
  assert.equal(loQueEs({ total: "1150.5" }).total, 1150.5);
  assert.equal(loQueEs({ fecha: "10/12/2026" }).fecha, "");
  assert.equal(loQueEs({ ruc: "1790000000001-001" }).ruc, "1790000000001001");
  assert.ok(loQueEs({ por_que: "x".repeat(500) }).porQue.length <= 200);
  // Lo que se le pide: las siete clases, los 49 dígitos, y nada de cuentas ni cédulas.
  for (const es of ["factura_electronica", "factura_fisica", "nota_venta", "recibo", "transferencia", "proforma", "otro"]) assert.ok(PEDIDO_QUE_ES.includes(`"${es}"`), es);
  assert.match(PEDIDO_QUE_ES, /49 dígitos/);
  assert.match(PEDIDO_QUE_ES, /Nunca escribas números de cuenta, cédulas ni teléfonos/);
});

test("el SRI la tiene, por el mismo total: lo suyo queda en el documento, sin pisar lo que ya estaba", () => {
  const d = doc(1, { razon_social: "Ferreteria (escrito a mano)" });
  const q = queHacerConElPapel(d, leida(), sriAutorizada(1150), AHORA);
  assert.equal(q.papel.papel_es, "factura_electronica");
  assert.equal(q.papel.papel_revisado_at, AHORA);
  assert.deepEqual(q.alDocumento, { clave_acceso: CLAVE, sri_estado: "ok", sri_hallazgos: null, sri_revisado_at: AHORA,
    numero_factura: "001-001-000000123", ruc: "1790000000001" });
  assert.equal(q.grave, false);
  assert.equal(q.distinto, "");
  assert.equal(q.papel.papel_lectura.sri.texto, "Factura 001-001-000000123 · autorizada por el SRI · FERRETERIA INVENTADA S.A. · $1.150,00");
  // Con el número ya escrito, no se cambia.
  const conNumero = queHacerConElPapel(doc(2, { numero_factura: "001-001-123", ruc: "1790000000001" }), leida(), sriAutorizada(1150), AHORA);
  assert.equal(conNumero.alDocumento.numero_factura, undefined);
  assert.equal(conNumero.alDocumento.ruc, undefined);
  // A tres centavos ya no es el mismo; a dos, sí.
  assert.ok(queHacerConElPapel(doc(3, { total: 1149.98 }), leida(), sriAutorizada(1150), AHORA).alDocumento);
  assert.equal(queHacerConElPapel(doc(4, { total: 1149.97 }), leida(), sriAutorizada(1150), AHORA).alDocumento, null);
});

test("la factura de otro total no se escribe: se dice que el papel no coincide", () => {
  // El pago a cuenta de $500, y en su papel la factura entera de $1.150.
  const q = queHacerConElPapel(doc(1, { total: 500 }), leida(), sriAutorizada(1150), AHORA);
  assert.equal(q.alDocumento, null);
  assert.equal(q.distinto, "El papel es la factura 001-001-000000123 por $1.150,00, y el documento dice $500,00.");
  assert.equal(q.papel.papel_es, "factura_electronica");
  assert.equal(estadoDelPapel({ ...doc(1), ...q.papel }).clave, "papel_distinto");
});

test("lo grave del SRI queda en el documento y sale el aviso; si no es ese comprobante, no", () => {
  const grave = sriAutorizada(1150, { estado: "grave", hallazgos: [{ nivel: "grave", regla: "comprador", dice: "La factura está a nombre de otra empresa." }] });
  const q = queHacerConElPapel(doc(1), leida(), grave, AHORA);
  assert.equal(q.grave, true);
  assert.deepEqual(q.alDocumento.sri_hallazgos, grave.hallazgos);
  assert.equal(queHacerConElPapel(doc(2, { total: 99 }), leida(), grave, AHORA).grave, false);
});

test("una transferencia o una proforma: se propone «sin factura» y no se toca el documento", () => {
  for (const es of NO_ES_FACTURA) {
    const q = queHacerConElPapel(doc(1), loQueEs({ es, total: 1150, por_que: "Comprobante de un pago bancario" }), null, AHORA);
    assert.equal(q.papel.papel_es, es);
    assert.equal(q.alDocumento, null);
    assert.equal(q.distinto, "", "otro total en una transferencia no es «no coincide»: no es la factura");
    const e = estadoDelPapel({ ...doc(1), ...q.papel });
    assert.equal(e.clave, "no_es_factura");
    assert.equal(e.tono, "aviso");
  }
  const t = estadoDelPapel({ ...doc(1), ...queHacerConElPapel(doc(1), loQueEs({ es: "transferencia", por_que: "Transferencia bancaria al proveedor" }), null, AHORA).papel });
  assert.equal(t.texto, "NOVA: es una transferencia, no una factura (Transferencia bancaria al proveedor)");
});

test("el SRI manda sobre NOVA: si la tiene autorizada, es factura aunque NOVA dijera transferencia", () => {
  const q = queHacerConElPapel(doc(1), leida({ es: "transferencia" }), sriAutorizada(1150), AHORA);
  assert.equal(q.papel.papel_es, "factura_electronica");
  assert.equal(q.papel.papel_lectura.nova, "transferencia");
  assert.equal(estadoDelPapel({ ...doc(1), ...q.papel }).clave, "");
});

test("un recibo o una nota de venta en un documento que dice factura: no coincide", () => {
  const q = queHacerConElPapel(doc(1), loQueEs({ es: "recibo", total: 1150 }), null, AHORA);
  assert.equal(q.distinto, "El papel es un recibo, y el documento dice factura.");
  assert.equal(queHacerConElPapel(doc(2, { clase: "recibo" }), loQueEs({ es: "recibo", total: 1150 }), null, AHORA).distinto, "");
});

test("la línea del papel en el resumen", () => {
  const con = (mas, l = {}) => estadoDelPapel(doc(1, { papel_revisado_at: AHORA, papel_lectura: l, ...mas }));
  assert.equal(estadoDelPapel(doc(1)), null, "sin revisar no dice nada");
  assert.deepEqual(con({ papel_es: "factura_fisica" }), { clave: "", tono: "nada", texto: "Factura física · el SRI no revisa las impresas" });
  assert.equal(con({ papel_es: "factura_electronica" }).texto, "Factura electrónica · no se leyeron los 49 dígitos de su autorización");
  assert.deepEqual(con({ papel_es: "factura_electronica" }, { sri: { tono: "ok", texto: "Factura 001-001-000000123 · autorizada por el SRI" } }),
    { clave: "", tono: "ok", texto: "SRI · Factura 001-001-000000123 · autorizada por el SRI" });
  assert.equal(con({ papel_es: "otro" }, { por_que: "Foto de un saco de cemento" }).texto, "NOVA no supo qué es: Foto de un saco de cemento");
  assert.equal(con({ papel_es: "nota_venta" }).texto, "Nota de venta");
  assert.deepEqual(con({ papel_es: "transferencia", sin_factura_at: AHORA, sin_factura_por: "DIRECTOR DE PRUEBA" }),
    { clave: "pagada_sin_factura", tono: "aviso", texto: "Comprobante de transferencia: no tiene factura · lo confirmó DIRECTOR DE PRUEBA" });
  assert.deepEqual(con({ papel_es: "factura" }, { nova: "transferencia", confirmo: "DIRECTOR DE PRUEBA" }),
    { clave: "", tono: "ok", texto: "Factura · lo dijo DIRECTOR DE PRUEBA" });
});

test("confirmar, deshacer, decir que es factura y olvidar: lo que se escribe", () => {
  const quien = { id: 1, name: "DIRECTOR DE PRUEBA" };
  assert.deepEqual(alConfirmarSinFactura(quien, AHORA), { sin_factura_at: AHORA, sin_factura_por: "DIRECTOR DE PRUEBA" });
  assert.deepEqual(alDeshacerSinFactura(), { sin_factura_at: null, sin_factura_por: null });
  const f = doc(1, { papel_es: "transferencia", papel_lectura: { nova: "transferencia", por_que: "Pago bancario" } });
  assert.deepEqual(alDecirQueEsFactura(f, quien, AHORA), { papel_es: "factura", sin_factura_at: null, sin_factura_por: null,
    papel_lectura: { nova: "transferencia", por_que: "Pago bancario", confirmo: "DIRECTOR DE PRUEBA", confirmo_at: AHORA } });
  assert.deepEqual(alOlvidarElPapel(), { papel_es: null, papel_lectura: null, papel_revisado_at: null, sin_factura_at: null, sin_factura_por: null });
});

test("confirmado sin factura, el documento es «a cuenta»: la factura que llegue lo reemplaza", () => {
  const conNumero = doc(1, { numero_factura: "001-001-000000123", ruc: "1790000000001" });
  assert.equal(esACuenta(conNumero), false);
  assert.equal(esACuenta({ ...conNumero, sin_factura_at: AHORA }), true);
  assert.equal(esACuenta({ ...conNumero, sin_factura_at: AHORA, facturada_con_id: 9 }), false, "ya liquidado con otra, no");
  assert.equal(esACuenta({ ...conNumero, clase: "recibo", sin_factura_at: AHORA }), true);
});

test("en el resumen de TR: propuesto, confirmado y no coincide, cada uno con lo suyo", () => {
  const lectura = { nova: "transferencia", por_que: "Pago bancario" };
  const facturas = [
    doc(1, { papel_es: "transferencia", papel_revisado_at: AHORA, papel_lectura: lectura, numero_factura: "1", archivo_url: "a.pdf" }),
    doc(2, { papel_es: "transferencia", papel_revisado_at: AHORA, papel_lectura: lectura, sin_factura_at: AHORA, sin_factura_por: "DIRECTOR DE PRUEBA", numero_factura: "2" }),
    doc(3, { papel_es: "factura_electronica", papel_revisado_at: AHORA, papel_lectura: { distinto: "El papel es la factura por $1.150,00, y el documento dice $500,00." }, numero_factura: "3" }),
    doc(4, { papel_es: "factura_electronica", papel_revisado_at: AHORA, papel_lectura: { sri: { tono: "ok", texto: "Factura 001 · autorizada por el SRI" } }, numero_factura: "4" }),
  ];
  const { trs, cuenta } = resumenDeTR({ leadId: 28, facturas });
  const de = id => trs.find(t => t.facturaId === id);
  assert.deepEqual(de(1).errores.map(e => e.clave), ["no_es_factura"]);
  assert.equal(de(1).errores[0].dice, "", "el texto va en la línea del papel, no repetido");
  assert.deepEqual(de(1).papeles, [{ facturaId: 1, clave: "no_es_factura", tono: "aviso", texto: "NOVA: es una transferencia, no una factura (Pago bancario)" }]);
  assert.deepEqual(de(2).errores.map(e => e.clave), ["pagada_sin_factura"]);
  // Sin número, y confirmada sin factura: no se pide el número.
  const sinNumero = resumenDeTR({ leadId: 28, facturas: [doc(5, { sin_factura_at: AHORA, papel_es: "transferencia", papel_revisado_at: AHORA })] });
  assert.deepEqual(sinNumero.trs[0].errores.map(e => e.clave), ["pagada_sin_factura"]);
  // Sin número ni autorización y sin confirmar: es un pago a cuenta, le falta la factura (26/12/2026).
  assert.deepEqual(resumenDeTR({ leadId: 28, facturas: [doc(6)] }).trs[0].errores.map(e => e.clave), ["a_cuenta"]);
  assert.deepEqual(de(3).errores.map(e => e.clave), ["papel_distinto"]);
  assert.deepEqual(de(4).errores, []);
  assert.equal(de(4).estado, "completa");
  assert.equal(de(4).papeles[0].texto, "SRI · Factura 001 · autorizada por el SRI");
  assert.equal(cuenta.porError.no_es_factura, 1);
  assert.equal(cuenta.porError.pagada_sin_factura, 1);
});

test("la 227: cinco columnas y la cuenta de la 225 con una sola condición más", () => {
  const sin = t => t.split("\n").filter(l => !l.trim().startsWith("--")).join("\n");
  const m227 = sin(leer("../supabase/migrations/227_que_es_el_papel_de_la_tr.sql"));
  const m225 = sin(leer("../supabase/migrations/225_deuda_con_proveedores.sql"));
  const funcion = t => t.slice(t.indexOf("create or replace function public.deuda_con_proveedores"), t.indexOf("$$;") + 3);
  assert.equal(funcion(m227), funcion(m225).replace("              f.clase in ('anticipo', 'proforma')\n",
    "              f.clase in ('anticipo', 'proforma')\n              or f.sin_factura_at is not null\n"));
  for (const col of ["papel_es", "papel_lectura", "papel_revisado_at", "sin_factura_at", "sin_factura_por"]) assert.match(m227, new RegExp(`add column if not exists ${col}\\b`));
  assert.doesNotMatch(m227, /\b(update|delete|insert|drop)\b/i);
  assert.match(m227, /grant execute on function public\.deuda_con_proveedores\(bigint\[\]\) to authenticated, service_role;/);
  assert.match(m227, /revoke all on function public\.deuda_con_proveedores\(bigint\[\]\) from public, anon;/);
});

test("lo que NOVA dijo del papel se olvida cuando llega la factura o cambia el papel", () => {
  const c = codigoDe("../src/modules/compras/compras.js");
  const alControl = c.slice(c.indexOf("export async function facturaAlControl("), c.indexOf("export async function pagadoDeLaCompra("));
  assert.match(alControl, /if \(doc\.papel_revisado_at \|\| doc\.sin_factura_at\) await olvidarLaRevisionDelPapel\(doc\.id\);/);
  const m = codigoDe("../src/modules/controlObra/ModalFactura.jsx");
  assert.match(m, /&& \(archivo \|\| cambios\.some\(c => \["numero_factura", "clave_acceso", "archivo_url"\]\.includes\(c\.campo\)\)\)\) \{\s+await olvidarLaRevisionDelPapel\(factura\.id\);/);
  // Y los que deciden «a cuenta» traen el documento entero, con la marca.
  assert.match(c, /const \{ data: f, error \} = await supabase\.from\("obra_facturas"\)\s+\.select\("\*"\)\.eq\("id", solicitud\.factura_id\)/);
  const aCuenta = c.slice(c.indexOf("async function ordenesConPagoACuenta("));
  assert.match(aCuenta, /from\("obra_facturas"\)\s+\.select\("\*"\)/);
});

test("el rol de pagos no lleva factura: NOVA no lo revisa, y lo que dijo antes no pide nada (16/12/2026)", async () => {
  const { esDelRol, DEL_ROL } = await import("../src/modules/controlObra/papelDeLaTR.js");
  const rol = { id: 1, origen: "rol", clase: "recibo", archivo_url: "obra-1/rol.pdf" };
  assert.equal(esDelRol(rol), true);
  assert.deepEqual(papelesPorRevisar([rol, { ...rol, id: 2, origen: "manual" }]).map(f => f.id), [2]);
  assert.equal(estadoDelPapel(rol), null);
  assert.deepEqual(estadoDelPapel({ ...rol, papel_es: "transferencia", papel_revisado_at: "2026-12-15T10:00:00Z", papel_lectura: { nova: "transferencia" } }),
    { clave: "", tono: "ok", texto: DEL_ROL });
});

test("«Descartar»: NOVA se equivocó, lo leído queda y la TR ya no pide nada (16/12/2026)", async () => {
  const { alDescartar, SE_DESCARTA } = await import("../src/modules/controlObra/papelDeLaTR.js");
  const f = { id: 3, clase: "factura", total: 500, papel_es: "factura_electronica", papel_revisado_at: "2026-12-16T10:00:00Z",
    papel_lectura: { nova: "factura_electronica", distinto: "El papel es la factura por $1.150,00, y el documento dice $500,00." } };
  assert.equal(estadoDelPapel(f).clave, "papel_distinto");
  assert.deepEqual(SE_DESCARTA, ["no_es_factura", "papel_distinto"]);
  const cambio = alDescartar(f, { name: "DIRECTOR DE PRUEBA" }, "2026-12-16T12:00:00Z");
  assert.deepEqual(cambio, { sin_factura_at: null, sin_factura_por: null,
    papel_lectura: { ...f.papel_lectura, descartado_por: "DIRECTOR DE PRUEBA", descartado_at: "2026-12-16T12:00:00Z" } });
  const despues = estadoDelPapel({ ...f, ...cambio });
  assert.equal(despues.clave, "");
  assert.equal(despues.texto, "NOVA se equivocó: lo descartó DIRECTOR DE PRUEBA, queda como estaba");
  // Y ya no se vuelve a revisar: sigue marcado como revisado.
  assert.deepEqual(papelesPorRevisar([{ ...f, ...cambio, archivo_url: "obra-1/a.pdf" }]), []);
});
