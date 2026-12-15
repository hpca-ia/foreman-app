// El SRI, desde la orden de compra.
//
// Hernán, 15/12/2026: «En órdenes de compra, al subir un documento puede ser
// proforma o cotización: revisa qué es. Primero, si es factura dice FACTURA y
// puedes revisar en el SRI qué es, ya que tiene un número».
//
// Datos inventados: el RUC, los números y los nombres no son de nadie.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { claveValida, leerLaClave, elSriConfirmaFactura, preguntarAlSri, sriParaElPapel, sriDelPapel,
  sriParaElControl, queDijoElSri, datosDelSri } from "../src/modules/compras/sriDelPapel.js";
import { claveLeida, datosDelDocumento } from "../src/modules/compras/datosDelDocumento.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const codigoDe = ruta => leer(ruta).split("\n").filter(l => !l.trim().startsWith("//")).join("\n");

// El dígito verificador, calculado acá aparte (módulo 11, pesos 2 a 7 desde la derecha).
function conSuDigito(d48) {
  const pesos = [...d48].reverse().map((c, i) => Number(c) * (2 + (i % 6)));
  const r = 11 - (pesos.reduce((a, b) => a + b, 0) % 11);
  return d48 + String(r === 11 ? 0 : r === 10 ? 1 : r);
}
// 15/12/2026 · factura · RUC inventado · producción · 001-002 · 000012345 · código · normal
const CLAVE = conSuDigito("15122026" + "01" + "1790000000001" + "2" + "001002" + "000012345" + "12345678" + "1");
const MAL_LEIDA = CLAVE.slice(0, 30) + ((Number(CLAVE[30]) + 1) % 10) + CLAVE.slice(31);

const AUTORIZADA = {
  estado: "ok", hallazgos: [],
  proveedor: { numeroRuc: "1790000000001", razonSocial: "FERRETERIA INVENTADA S.A." },
  comprobante: { tipo: "factura", numero: "001-002-000012345", ruc: "1790000000001", razonSocial: "FERRETERIA INVENTADA S.A.",
    fechaEmision: "15/12/2026", importeTotal: 1150 },
  autorizacion: { estado: "AUTORIZADO", fechaAutorizacion: "2026-12-15T10:00:00-05:00" },
};

test("los 49 dígitos: el último verifica a los demás, y un dígito mal leído se nota", () => {
  assert.equal(CLAVE.length, 49);
  assert.equal(claveValida(CLAVE), true);
  assert.equal(claveValida(MAL_LEIDA), false);
  assert.equal(claveValida(CLAVE.slice(0, 48)), false);
  assert.equal(claveValida(""), false);
  // Con espacios o guiones, como a veces viene impresa.
  assert.equal(claveValida(CLAVE.replace(/(\d{10})/g, "$1 ")), true);
});

test("lo que dicen los 49 dígitos por sí solos: fecha, tipo, RUC y número", () => {
  assert.deepEqual(leerLaClave(CLAVE), { clave: CLAVE, fecha: "2026-12-15", tipo: "factura", ruc: "1790000000001", numero: "001-002-000012345" });
  const nc = conSuDigito("15122026" + "04" + "1790000000001" + "2" + "001002" + "000000077" + "12345678" + "1");
  assert.equal(leerLaClave(nc).tipo, "nota de crédito");
  assert.equal(leerLaClave("123"), null);
});

test("NOVA: los 49 dígitos se guardan solo si son 49", () => {
  assert.equal(claveLeida(CLAVE), CLAVE);
  assert.equal(claveLeida(` ${CLAVE.slice(0, 20)}-${CLAVE.slice(20)} `), CLAVE);
  assert.equal(claveLeida("1234"), "");
  assert.equal(claveLeida(null), "");
  assert.equal(datosDelDocumento({ clase: "factura", clave_acceso: CLAVE }).clave, CLAVE);
  assert.equal(datosDelDocumento({ clase: "proforma", clave_acceso: "" }).clave, "");
});

test("solo el SRI marca un papel como factura: autorizada y de tipo factura", () => {
  assert.equal(elSriConfirmaFactura(AUTORIZADA), true);
  assert.equal(elSriConfirmaFactura({ ...AUTORIZADA, autorizacion: { estado: "NO ENCONTRADO" } }), false);
  assert.equal(elSriConfirmaFactura({ ...AUTORIZADA, comprobante: { ...AUTORIZADA.comprobante, tipo: "nota de crédito" } }), false);
  assert.equal(elSriConfirmaFactura({ estado: "solo_ruc", proveedor: AUTORIZADA.proveedor }), false);
  assert.equal(elSriConfirmaFactura(null), false);
});

test("al SRI se le pregunta con la clave; mal leída o sin nada, no se le pregunta", async () => {
  const pedidos = [];
  const pedir = async (url, op) => { pedidos.push({ url, cuerpo: JSON.parse(op.body) }); return { ok: true, json: async () => AUTORIZADA }; };

  const bien = await preguntarAlSri({ clave: CLAVE, ruc: "1790000000001", montos: { iva: 150 } }, { pedir });
  assert.equal(pedidos.length, 1);
  assert.equal(pedidos[0].url, "/api/nova");
  assert.deepEqual(pedidos[0].cuerpo, { sri: { clave: CLAVE, ruc: "1790000000001", montos: { iva: 150 } } });
  assert.equal(bien.clave, CLAVE);
  assert.equal(bien.estado, "ok");
  assert.ok(bien.revisado_at);

  const mal = await preguntarAlSri({ clave: MAL_LEIDA }, { pedir });
  assert.equal(pedidos.length, 1, "un número mal leído no se manda");
  assert.equal(mal.estado, "sin_clave");
  assert.match(mal.hallazgos[0].dice, /alguno se leyó mal/);

  const nada = await preguntarAlSri({ clave: "", ruc: "" }, { pedir });
  assert.equal(pedidos.length, 1);
  assert.equal(nada.estado, "sin_clave");
});

test("si el SRI no contesta, se dice, y se puede volver a preguntar", async () => {
  const caido = await preguntarAlSri({ clave: CLAVE }, { pedir: async () => ({ ok: false, json: async () => ({ error: "el SRI no contestó a tiempo" }) }) });
  assert.equal(caido.estado, "sin_respuesta");
  assert.equal(caido.clave, CLAVE, "la clave queda, para volver a preguntar");
  assert.match(queDijoElSri(caido).texto, /no contestó/);
  const sinRed = await preguntarAlSri({ clave: CLAVE }, { pedir: async () => { throw new Error("sin conexión"); } });
  assert.equal(sinRed.estado, "sin_respuesta");
});

test("lo que se guarda con el papel vuelve igual, y a la factura del control va la lista", () => {
  const r = { ...AUTORIZADA, clave: CLAVE, revisado_at: "2026-12-15T15:00:00.000Z" };
  const papel = sriParaElPapel(r);
  assert.equal(papel.clave_acceso, CLAVE);
  assert.equal(papel.sri_estado, "ok");
  assert.equal(papel.sri_hallazgos.comprobante.numero, "001-002-000012345");
  const vuelta = sriDelPapel({ id: 1, ...papel });
  assert.equal(vuelta.estado, "ok");
  assert.equal(vuelta.comprobante.importeTotal, 1150);
  assert.equal(vuelta.autorizacion.estado, "AUTORIZADO");
  assert.equal(elSriConfirmaFactura(vuelta), true);
  assert.equal(sriDelPapel({ id: 2 }), null, "un papel que no se revisó no dice nada");

  assert.deepEqual(sriParaElControl(r), { clave_acceso: CLAVE, sri_estado: "ok", sri_hallazgos: null, sri_revisado_at: r.revisado_at });
  const grave = { ...r, estado: "grave", hallazgos: [{ nivel: "grave", regla: "comprador", dice: "La factura está a nombre de otra empresa." }] };
  assert.deepEqual(sriParaElControl(grave).sri_hallazgos, grave.hallazgos);
  assert.deepEqual(sriParaElControl(null), {});
});

test("en una línea: verde la autorizada, rojo lo grave, ámbar lo que falta", () => {
  const ok = queDijoElSri(AUTORIZADA);
  assert.equal(ok.tono, "ok");
  assert.equal(ok.texto, "Factura 001-002-000012345 · autorizada por el SRI · FERRETERIA INVENTADA S.A. · $1.150,00");

  const grave = queDijoElSri({ ...AUTORIZADA, estado: "grave",
    hallazgos: [{ nivel: "grave", dice: "El SRI tiene marcado a este proveedor como fantasma." }] });
  assert.equal(grave.tono, "grave");
  assert.match(grave.texto, /^Factura 001-002-000012345: El SRI tiene marcado/);

  const aviso = queDijoElSri({ ...AUTORIZADA, estado: "aviso", hallazgos: [{ nivel: "aviso", dice: "Falta la leyenda de agente de retención." }] });
  assert.equal(aviso.tono, "aviso");
  assert.deepEqual(aviso.detalle, ["Falta la leyenda de agente de retención."]);

  const soloRuc = queDijoElSri({ estado: "solo_ruc", proveedor: AUTORIZADA.proveedor,
    hallazgos: [{ nivel: "aviso", regla: "clave", dice: "No se revisó el comprobante." }] });
  assert.equal(soloRuc.tono, "aviso");
  assert.match(soloRuc.texto, /^FERRETERIA INVENTADA S\.A\. · el SRI no revisó el comprobante/);
  assert.equal(queDijoElSri(null).tono, "nada");
});

test("lo que dice el SRI, con los nombres de la orden; la fecha pasa a AAAA-MM-DD", () => {
  assert.deepEqual(datosDelSri(AUTORIZADA), { proveedor: "FERRETERIA INVENTADA S.A.", ruc: "1790000000001",
    numero: "001-002-000012345", fecha: "2026-12-15", total: 1150 });
  assert.equal(datosDelSri({ ...AUTORIZADA, autorizacion: { estado: "NO AUTORIZADO" } }), null);
});

test("NOVA lee los 49 dígitos en la orden, con la misma regla que en el control", () => {
  const lector = codigoDe("../src/modules/compras/leerProforma.js");
  assert.equal((lector.match(/"clave_acceso":""/g) || []).length, 2, "en la cotización y en el documento de la compra");
  assert.equal((lector.match(/"clave_acceso" son los 49 dígitos seguidos/g) || []).length, 2);
  assert.match(lector, /clave: claveLeida\(p\.clave_acceso\),/);
});

test("la orden le pregunta al SRI en las tres puertas, y la factura entra al control ya revisada", () => {
  const m = codigoDe("../src/modules/compras/ModalSolicitud.jsx");
  // Al subir el papel, con el botón que sea: si el SRI la confirma, queda marcada como factura.
  assert.match(m, /const delSri = r\.adjunto && !leido\.error && leido\.clave\s+\? await preguntarPorElPapel\(r\.adjunto, leido, \{ marcar: true \}\) : null;/);
  assert.match(m, /if \(marcar && !adjunto\.es_factura\) await marcarComoFactura\(adjunto\.id, true\);/);
  assert.match(m, /await guardarSriDelPapel\(adjunto\.id, r\);/);
  // «Llegó la factura» y «Pagar y cargar al control».
  assert.match(m, /const sri = !leido\.error && leido\.clave \? await preguntarPorElPapel\(adjunto, leido\) : null;/);
  assert.match(m, /facturaAlControl\(viva, \{ \.\.\.d, total, proveedor, origen: "nova", repartos, sri: llego\.sri \|\| null,/);
  assert.match(m, /if \(leido\.clave\) \{\s+const sri = papel \? await preguntarPorElPapel\(papel, leido\)/);
  // En la fila de cada papel.
  assert.equal((m.match(/<LoQueDijoElSri respuesta=\{sriDelPapel\(a\)\}/g) || []).length, 2);

  const c = codigoDe("../src/modules/compras/compras.js");
  const facturar = c.slice(c.indexOf("export async function facturarCompra("), c.indexOf("async function papelDelPedido("));
  assert.match(facturar, /\.\.\.sriParaElControl\(datos\.sri\),/);
  assert.match(facturar, /avisarSiElSriNoLaAcepta\(factura\.id, datos\.sri\);/);
  const alControl = c.slice(c.indexOf("export async function facturaAlControl("), c.indexOf("export async function pagadoDeLaCompra("));
  assert.match(alControl, /\.\.\.sriParaElControl\(datos\.sri\),/);
  assert.match(alControl, /avisarSiElSriNoLaAcepta\(doc\.id, datos\.sri\);/);
  // El aviso es el mismo del control, y solo para las graves.
  assert.match(c, /if \(sri\?\.estado !== "grave" \|\| !facturaId \|\| typeof fetch !== "function"\) return;\s+fetch\("\/api\/aviso\?de=sri"/);

  const p = codigoDe("../src/modules/compras/datosDePendientes.js");
  assert.match(p, /const sri = leido\.clave \? await preguntarAlSri\(/);
});

test("la 226 solo agrega cuatro columnas a los papeles de la orden, sin tocar ninguna fila", () => {
  const sql = leer("../supabase/migrations/226_sri_en_los_papeles_de_la_orden.sql")
    .split("\n").filter(l => !l.trim().startsWith("--")).join("\n");
  assert.equal((sql.match(/add column if not exists/g) || []).length, 4);
  for (const col of ["clave_acceso", "sri_estado", "sri_hallazgos", "sri_revisado_at"]) assert.match(sql, new RegExp(`add column if not exists ${col}\\b`));
  assert.doesNotMatch(sql, /\b(update|delete|insert|drop|create table)\b/i);
});
