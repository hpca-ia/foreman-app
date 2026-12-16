// La fecha dudosa de un documento.
//
// Hernán, 15/12/2026: «¿el llenado de fechas debería ser por mes, no por
// número? Pon eso en Alertas para arreglo». En Ecuador el papel pone primero
// el día: 01/12/2026 es el 1 de diciembre. Leído al revés, el gasto de
// diciembre quedaba el 12 de enero y se quedaba en la planilla de noviembre.
//
// Datos inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fechaDudosa, fechaDudosaDelDocumento, enLetras, diaDeEcuador, DIAS, FECHA_DEL_PAPEL,
  alCorregirLaFecha, alDecirQueEstaBien } from "../src/modules/controlObra/fechaDudosa.js";
import { resumenDeTR } from "../src/modules/controlObra/estadoDeLasTR.js";
import { PEDIDO_QUE_ES } from "../src/modules/controlObra/papelDeLaTR.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");

test("el mes en letras, y el día de Ecuador", () => {
  assert.equal(enLetras("2026-12-01"), "1 de diciembre de 2026");
  assert.equal(enLetras("2026-12-01", { conDia: true }), "Martes 1 de diciembre de 2026");
  assert.equal(enLetras("2026-02-30"), "");
  assert.equal(enLetras(""), "");
  // A las 9 de la noche en Quito ya es el día siguiente en UTC: cuenta el de Quito.
  assert.equal(diaDeEcuador("2026-12-02T02:00:00Z"), "2026-12-01");
  assert.equal(diaDeEcuador("2026-12-01T15:00:00+00:00"), "2026-12-01");
  assert.equal(diaDeEcuador(null), "");
});

test("el día y el mes al revés: se propone la fecha del papel", () => {
  const x = fechaDudosa("2026-01-12", "2026-12-01");
  assert.deepEqual({ seria: x.seria, porQue: x.porQue, dice: x.dice }, { seria: "2026-12-01", porQue: "al_reves", dice: "2026-01-12" });
  assert.equal(x.texto, "Dice 12 de enero de 2026 y se cargó el 1 de diciembre de 2026. ¿Es el 1 de diciembre de 2026? En Ecuador el papel pone primero el día.");
  assert.equal(fechaDudosa("2026-04-12", "2026-12-05").seria, "2026-12-04");
  assert.equal(fechaDudosa("2026-05-11", "2026-11-05").seria, "2026-11-05");
  assert.equal(fechaDudosa("2026-07-12", "2026-12-07").seria, "2026-12-07");
});

test("el año equivocado, con el mismo día y mes", () => {
  const x = fechaDudosa("2025-12-06", "2026-12-07");
  assert.equal(x.porQue, "anio");
  assert.equal(x.seria, "2026-12-06");
  assert.equal(x.texto, "Dice 6 de diciembre de 2025 y se cargó el 7 de diciembre de 2026. ¿Es el 6 de diciembre de 2026?");
});

test("de después de cuando se cargó: no puede ser, y no hay una fecha que proponer", () => {
  const x = fechaDudosa("2026-11-12", "2026-10-22");
  assert.equal(x.porQue, "despues");
  assert.equal(x.seria, null);
  assert.match(x.texto, /un papel no puede ser de después/);
});

test("lo que no se marca", () => {
  assert.equal(fechaDudosa("2026-11-20", "2026-12-07"), null, "17 días antes: normal");
  assert.equal(fechaDudosa(`2026-11-${String(30 - DIAS + 13).padStart(2, "0")}`, "2026-12-13"), null, "justo en el borde");
  assert.equal(fechaDudosa("2026-10-01", "2026-10-22"), null, "un papel de hace 21 días, al revés tampoco cae cerca");
  assert.equal(fechaDudosa("2026-03-25", "2026-12-07"), null, "un papel viejo: el 25 no puede ser un mes");
  assert.equal(fechaDudosa("2026-06-06", "2026-12-07"), null, "día y mes iguales: al revés es lo mismo");
  assert.equal(fechaDudosa("", "2026-12-07"), null);
  assert.equal(fechaDudosa("2026-01-12", ""), null);
  assert.equal(fechaDudosa("2026-12-01", "2026-12-01"), null);
});

test("en el documento: contra el día en que se cargó, y nunca más después de revisarla", () => {
  const doc = { id: 1, fecha: "2026-01-12", created_at: "2026-12-01T20:15:00+00:00" };
  assert.equal(fechaDudosaDelDocumento(doc).seria, "2026-12-01");
  assert.equal(fechaDudosaDelDocumento({ ...doc, fecha_revisada_at: "2026-12-15T10:00:00Z" }), null);
  assert.equal(fechaDudosaDelDocumento({ ...doc, created_at: null }), null);
  const quien = { id: 3, name: "DIRECTOR DE PRUEBA" };
  assert.deepEqual(alCorregirLaFecha("2026-12-01", quien, "2026-12-15T10:00:00Z"),
    { fecha: "2026-12-01", fecha_revisada_at: "2026-12-15T10:00:00Z", fecha_revisada_por: "DIRECTOR DE PRUEBA" });
  assert.deepEqual(alDecirQueEstaBien(quien, "2026-12-15T10:00:00Z"),
    { fecha_revisada_at: "2026-12-15T10:00:00Z", fecha_revisada_por: "DIRECTOR DE PRUEBA" });
});

test("en el resumen de TR: «Fecha dudosa», con su línea", () => {
  const base = { obra_id: 14, planilla_id: 1, clase: "factura", numero_factura: "001-001-1", archivo_url: "a.pdf", total: 20, created_at: "2026-12-01T15:00:00Z" };
  const facturas = [
    { ...base, id: 1, tr: 1, fecha: "2026-01-12" },
    { ...base, id: 2, tr: 2, fecha: "2026-01-12", fecha_revisada_at: "2026-12-15T10:00:00Z" },
    { ...base, id: 3, tr: 3, fecha: "2026-11-28" },
  ];
  const { trs, cuenta } = resumenDeTR({ leadId: 28, facturas });
  const de = tr => trs.find(t => t.tr === tr);
  assert.deepEqual(de(1).errores.map(e => e.clave), ["fecha_dudosa"]);
  assert.equal(de(1).fechas.length, 1);
  assert.equal(de(1).fechas[0].facturaId, 1);
  assert.equal(de(1).fechas[0].seria, "2026-12-01");
  assert.deepEqual(de(2).errores, []);
  assert.deepEqual(de(2).fechas, []);
  assert.deepEqual(de(3).errores, []);
  assert.equal(cuenta.porError.fecha_dudosa, 1);
});

test("NOVA sabe que el papel pone primero el día, en cada lectura", () => {
  assert.match(FECHA_DEL_PAPEL, /01\/12\/2026 es el 1 de diciembre de 2026, "2026-12-01", nunca "2026-01-12"/);
  assert.ok(PEDIDO_QUE_ES.includes(FECHA_DEL_PAPEL));
  for (const ruta of ["../src/modules/ModuloCajaChica.jsx", "../src/modules/controlObra/ModalFactura.jsx",
    "../src/modules/compras/leerProforma.js", "../src/modules/controlObra/leerProforma.js"]) {
    assert.match(leer(ruta), /FECHA_DEL_PAPEL/, ruta);
  }
  assert.match(leer("../src/modules/ModuloCajaChica.jsx"), /"monto" es el TOTAL a pagar\. "fecha" es la de emisión\. ' \+ FECHA_DEL_PAPEL \+ ' /);
});

test("la 228: dos columnas, sin tocar filas", () => {
  const m = leer("../supabase/migrations/228_la_fecha_revisada.sql").split("\n").filter(l => !l.trim().startsWith("--")).join("\n");
  assert.match(m, /add column if not exists fecha_revisada_at timestamptz/);
  assert.match(m, /add column if not exists fecha_revisada_por text/);
  assert.doesNotMatch(m, /\b(update|delete|insert|drop)\b/i);
});

test("al corregir, el gasto de caja chica se corrige igual, solo si tiene la fecha vieja", () => {
  const c = leer("../src/modules/controlObra/fechasEnLaBase.js");
  assert.match(c, /from\("cajas_gastos"\)\.update\(\{ fecha: seria \}\)\s+\.eq\("obra_factura_id", doc\.id\)\.eq\("fecha", viejo\)/);
  assert.match(c, /que: "Fecha corregida"/);
});
