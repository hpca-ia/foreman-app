// Las facturas que el SRI dice que recibió la empresa, empatadas con el control
// (Hernán, 16/12/2026). Claves, RUC y montos inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { deLaClave, plataDe, leerArchivoDelSri, numeroComparable, empatarTodos, sinCargar, alUsarLaDelSri }
  from "../src/modules/controlObra/recibidosDelSri.js";

// Una clave con su dígito verificador, como las arma el SRI.
function clave({ fecha = "10122026", tipo = "01", ruc = "1790000000001", serie = "001001", sec = "000000123" } = {}) {
  const d48 = `${fecha}${tipo}${ruc}2${serie}${sec}12345678` + "1";
  let suma = 0;
  for (let i = 47, peso = 2; i >= 0; i -= 1) { suma += Number(d48[i]) * peso; peso = peso === 7 ? 2 : peso + 1; }
  const r = 11 - (suma % 11);
  return d48 + String(r === 11 ? 0 : r === 10 ? 1 : r);
}
const C1 = clave();
const C2 = clave({ ruc: "1790000000002", sec: "000000045", fecha: "03122026" });
const C3 = clave({ tipo: "07", ruc: "1790000000003", sec: "000000009" });
const C4 = clave({ ruc: "1790000000004", sec: "000000777", fecha: "05122026" });

test("la clave ya dice la fecha, el tipo, el RUC y el número", () => {
  assert.deepEqual(deLaClave(C1), { clave: C1, fecha: "2026-12-10", tipo: "factura", ruc: "1790000000001", numero: "001-001-000000123" });
  assert.equal(deLaClave(C3).tipo, "retencion");
  assert.equal(deLaClave(C1.slice(0, 48) + ((Number(C1[48]) + 1) % 10)), null);
});

test("los montos, como vengan", () => {
  assert.equal(plataDe("1.150,00"), 1150);
  assert.equal(plataDe("1150.00"), 1150);
  assert.equal(plataDe("$ 1,150.50"), 1150.5);
  assert.equal(plataDe(""), null);
});

test("el archivo con sus títulos, separado por tabuladores", () => {
  const txt = [
    "COMPROBANTE\tSERIE_COMPROBANTE\tRUC_EMISOR\tRAZON_SOCIAL_EMISOR\tFECHA_EMISION\tFECHA_AUTORIZACION\tTIPO_EMISION\tIDENTIFICACION_RECEPTOR\tCLAVE_ACCESO\tNUMERO_AUTORIZACION\tIMPORTE_TOTAL",
    `Factura\t001-001-000000123\t1790000000001\tFERRETERIA DE PRUEBA\t10/12/2026\t10/12/2026 10:00:00\tNORMAL\t1790000000099\t${C1}\t${C1}\t1150.00`,
    `Factura\t001-001-000000045\t1790000000002\tVIDRIOS DE PRUEBA\t03/12/2026\t03/12/2026 09:00:00\tNORMAL\t1790000000099\t${C2}\t${C2}\t230.00`,
    `Comprobante de Retención\t001-001-000000009\t1790000000003\tCLIENTE DE PRUEBA\t10/12/2026\t\tNORMAL\t1790000000099\t${C3}\t${C3}\t12.00`,
    "",
  ].join("\r\n");
  const r = leerArchivoDelSri(txt);
  assert.deepEqual(r.filas.map(f => [f.numero, f.ruc, f.razonSocial, f.fecha, f.total, f.tipo]), [
    ["001-001-000000123", "1790000000001", "FERRETERIA DE PRUEBA", "2026-12-10", 1150, "factura"],
    ["001-001-000000045", "1790000000002", "VIDRIOS DE PRUEBA", "2026-12-03", 230, "factura"],
    ["001-001-000000009", "1790000000003", "CLIENTE DE PRUEBA", "2026-12-10", 12, "retencion"],
  ]);
  assert.equal(r.sinTotal, 0);
});

test("un comprobante partido en dos renglones, y el mismo dos veces", () => {
  const txt = [
    "RUC_EMISOR;RAZON_SOCIAL_EMISOR;CLAVE_ACCESO;IMPORTE_TOTAL",
    `1790000000001;FERRETERIA DE PRUEBA;${C1}`, "1.150,00",
    `1790000000001;FERRETERIA DE PRUEBA;${C1};1.150,00`,
  ].join("\n");
  const r = leerArchivoDelSri(txt);
  assert.deepEqual(r.filas.map(f => [f.clave, f.total]), [[C1, 1150]]);
});

test("sin títulos: igual se lee por la clave, y el total es el último monto del renglón", () => {
  const r = leerArchivoDelSri(`basura arriba\nFactura ${C2} VIDRIOS 230,00\nnada\n${"9".repeat(49)} 1,00`);
  assert.deepEqual(r.filas.map(f => [f.numero, f.total]), [["001-001-000000045", 230]]);
  assert.equal(r.malas, 1);
});

test("los números se comparan sin ceros a la izquierda", () => {
  assert.equal(numeroComparable("001-001-000000123"), "1-1-123");
  assert.equal(numeroComparable("1-1-123"), "1-1-123");
  assert.equal(numeroComparable("001001000000123"), "1-1-123");
  assert.equal(numeroComparable(""), "");
});

const recibidos = leerArchivoDelSri([
  "RUC_EMISOR\tRAZON_SOCIAL_EMISOR\tCLAVE_ACCESO\tIMPORTE_TOTAL",
  `1790000000001\tFERRETERIA DE PRUEBA\t${C1}\t1150.00`,
  `1790000000002\tVIDRIOS DE PRUEBA\t${C2}\t230.00`,
  `1790000000003\tCLIENTE DE PRUEBA\t${C3}\t12.00`,
  `1790000000004\tPINTURAS DE PRUEBA\t${C4}\t99.00`,
].join("\n")).filas;

test("cada documento del control con lo que dice el SRI", () => {
  const docs = [
    { id: 1, clave_acceso: C1, total: 1150 },                                         // por la clave
    { id: 2, ruc: "1790000000002", numero_factura: "1-1-45", total: 200 },             // por RUC y número, otro total
    { id: 3, ruc: "1790000000004", numero_factura: null, total: 99, fecha: "2026-12-04" }, // proforma pagada: posible
    { id: 4, ruc: "1790000000004", numero_factura: null, total: 99, fecha: "2026-06-01" }, // muy lejos
    { id: 5, ruc: "1790000000009", numero_factura: "001-001-000000001", total: 10 },    // no está
    { id: 6, clave_acceso: C1, total: 1150, anulada_at: "2026-12-11" },                // anulada
  ];
  const e = empatarTodos(docs, recibidos);
  assert.deepEqual(Object.fromEntries(Object.entries(e).map(([k, v]) => [k, [v.estado, v.recibido.numero]])), {
    1: ["en_sri", "001-001-000000123"], 2: ["otro_total", "001-001-000000045"], 3: ["posible", "001-001-000000777"],
  });
});

test("lo que está en el SRI y en ningún control, sin retenciones", () => {
  const todos = [{ clave_acceso: C1 }, { ruc: "1790000000002", numero_factura: "001-001-000000045" }];
  assert.deepEqual(sinCargar(recibidos, todos).map(r => r.numero), ["001-001-000000777"]);
});

test("«es esta»: el documento toma el número y la clave, y deja de estar sin factura", () => {
  const r = recibidos.find(x => x.clave === C4);
  const doc = { id: 3, ruc: "1790000000004", razon_social: "", sin_factura_at: "2026-12-15", papel_es: "transferencia", papel_lectura: { nova: "transferencia" } };
  const c = alUsarLaDelSri(doc, r, { name: "DIRECTOR DE PRUEBA" }, "2026-12-16T12:00:00Z");
  assert.deepEqual(c, {
    numero_factura: "001-001-000000777", clave_acceso: C4, razon_social: "PINTURAS DE PRUEBA",
    sin_factura_at: null, sin_factura_por: null, papel_es: "factura_electronica", papel_revisado_at: "2026-12-16T12:00:00Z",
    papel_lectura: { nova: "transferencia", en_el_sri: { numero: "001-001-000000777", clave: C4, total: 99, por: "DIRECTOR DE PRUEBA", at: "2026-12-16T12:00:00Z" } },
  });
});

test("la migración 235 solo crea la tabla, cerrada al equipo", () => {
  const sql = readFileSync(new URL("../supabase/migrations/235_facturas_recibidas_del_sri.sql", import.meta.url), "utf8");
  assert.match(sql, /create table if not exists public\.sri_recibidos/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /to authenticated using \(true\)/);
  assert.doesNotMatch(sql.replace(/--.*$/gm, ""), /\b(update|delete|insert|truncate)\b/i);
});
