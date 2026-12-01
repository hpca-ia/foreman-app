// De qué base lee FOREMAN, y la franja que avisa cuando no es la de producción
// (30/11/2026, después de que una prueba en la vista previa escribiera en los
// datos reales).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { ponerFranjaDePruebas, TEXTO_DE_PRUEBAS } from "../src/lib/franjaDePruebas.js";

const codigoDe = r => readFileSync(new URL(r, import.meta.url), "utf8");

test("sin variables es producción; con las dos, la base que digan; con una sola, producción", () => {
  const s = codigoDe("../src/lib/supabase.js");
  assert.match(s, /export const PRODUCCION = "https:\/\/qxoincfvscvbqvoxamdi\.supabase\.co"/);
  assert.match(s, /process\.env\.REACT_APP_SUPABASE_URL/);
  assert.match(s, /process\.env\.REACT_APP_SUPABASE_KEY/);
  assert.match(s, /const usarDeAfuera = !!\(deAfuera && claveDeAfuera\)/);
  assert.match(s, /export const SUPABASE_URL = usarDeAfuera \? deAfuera : PRODUCCION/);
  assert.match(s, /export const esBaseDePruebas = SUPABASE_URL !== PRODUCCION/);
  // El servidor de Vercel ya lee la suya de SUPABASE_URL.
  assert.match(codigoDe("../api/_supabase.js"), /process\.env\.SUPABASE_URL \|\|/);
});

test("la franja se pone antes de que arranque cualquier pantalla", () => {
  const i = codigoDe("../src/index.js");
  const franja = i.indexOf("if (esBaseDePruebas) ponerFranjaDePruebas();");
  assert.ok(franja > 0 && franja < i.indexOf("root.render("), "antes del primer render");
});

test("la franja dice lo que es, no tapa los toques, cambia el título y no se pone dos veces", () => {
  const { window } = new JSDOM('<!doctype html><head><title>FOREMAN</title><meta name="apple-mobile-web-app-title" content="FOREMAN"><meta name="theme-color" content="#F7F7F5"></head><body><div id=root></div></body>');
  const f = ponerFranjaDePruebas(window.document);
  assert.equal(f.textContent, TEXTO_DE_PRUEBAS);
  assert.match(TEXTO_DE_PRUEBAS, /BASE DE PRUEBAS/);
  assert.equal(f.style.pointerEvents, "none");
  assert.equal(window.document.title, "PRUEBAS · FOREMAN");
  // El acceso directo del iPad se llama PRUEBAS, con la barra naranja.
  assert.equal(window.document.querySelector('meta[name="apple-mobile-web-app-title"]').content, "PRUEBAS");
  assert.equal(window.document.querySelector('meta[name="theme-color"]').content, "#B45309");
  assert.equal(ponerFranjaDePruebas(window.document), null);
  assert.equal(window.document.querySelectorAll("#franja-de-pruebas").length, 1);
  assert.equal(window.document.title, "PRUEBAS · FOREMAN");
});

test("refrescar la base de pruebas: en producción solo lee, escribe solo en pruebas y todo junto o nada", () => {
  const r = codigoDe("../scripts/refrescar-pruebas.sh");
  // Los seguros, antes de tocar nada.
  assert.match(r, /\[\[ "\$PROD" == \*qxoincfvscvbqvoxamdi\* \]\]/);
  assert.match(r, /\[\[ "\$TEST" == \*kmjvowggbuvukzskyopz\* \]\]/);
  assert.match(r, /\[\[ "\$TEST" != \*qxoincfvscvbqvoxamdi\* \]\]/);
  // A producción solo se le pide pg_dump y lecturas.
  assert.doesNotMatch(r, /psql" "\$PROD" (?!-Atc "set default_transaction_read_only = on)/);
  assert.match(r, /psql" "\$TEST" -v ON_ERROR_STOP=1 --single-transaction/);
  // La copia con datos reales no queda en la computadora.
  assert.match(r, /trap 'rm -rf "\$TMP"' EXIT/);
  assert.match(codigoDe("../package.json"), /"refrescar-pruebas": "bash scripts\/refrescar-pruebas\.sh"/);
});
