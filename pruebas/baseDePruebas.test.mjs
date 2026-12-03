// De qué base lee FOREMAN, y la franja que avisa cuando no es la de producción
// (30/11/2026, después de que una prueba en la vista previa escribiera en los
// datos reales).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { CARAS, ponerFranjaDePruebas } from "../src/lib/franjaDePruebas.js";
import { PRODUCCION } from "../src/lib/ambiente.js";

const codigoDe = r => readFileSync(new URL(r, import.meta.url), "utf8");

test("sin variables es producción; con las dos, la base que digan; con una sola, producción", () => {
  const s = codigoDe("../src/lib/supabase.js");
  assert.equal(PRODUCCION, "https://qxoincfvscvbqvoxamdi.supabase.co");
  assert.match(s, /process\.env\.REACT_APP_SUPABASE_URL/);
  assert.match(s, /process\.env\.REACT_APP_SUPABASE_KEY/);
  assert.match(s, /const usarDeAfuera = !!\(deAfuera && claveDeAfuera\)/);
  // Las vistas previas eligen por rama: pruebas/dosBases.test.mjs.
  assert.match(s, /export const SUPABASE_URL = deVistaPrevia \? deVistaPrevia\.url : usarDeAfuera \? deAfuera : PRODUCCION/);
  assert.match(s, /export const esBaseDePruebas = SUPABASE_URL !== PRODUCCION/);
  // El servidor de Vercel ya lee la suya de SUPABASE_URL.
  assert.match(codigoDe("../api/_supabase.js"), /process\.env\.SUPABASE_URL \|\| PRODUCCION/);
});

test("la franja se pone antes de que arranque cualquier pantalla", () => {
  const i = codigoDe("../src/index.js");
  const franja = i.indexOf("if (esBaseDePruebas) ponerFranjaDePruebas(baseActual);");
  assert.ok(franja > 0 && franja < i.indexOf("root.render("), "antes del primer render");
});

test("la franja dice lo que es, no tapa los toques, cambia el título y no se pone dos veces", () => {
  const { window } = new JSDOM('<!doctype html><head><title>FOREMAN</title><meta name="apple-mobile-web-app-title" content="FOREMAN"><meta name="theme-color" content="#F7F7F5"><link rel="icon" sizes="32x32" href="/iconos/foreman-32.png"><link rel="apple-touch-icon" href="/iconos/foreman-180.png"><link rel="manifest" href="/manifest.json"></head><body><div id=root></div></body>');
  const f = ponerFranjaDePruebas("admin", window.document);
  assert.equal(f.textContent, CARAS.admin.texto);
  assert.match(f.textContent, /BASE DE PRUEBAS · ADMIN/);
  assert.equal(f.style.pointerEvents, "none");
  assert.equal(window.document.title, "PRUEBAS ADMIN · FOREMAN");
  // El acceso directo del iPad se llama PRUEBAS, con la barra naranja.
  assert.equal(window.document.querySelector('meta[name="apple-mobile-web-app-title"]').content, "PRUEBAS");
  assert.equal(window.document.querySelector('meta[name="theme-color"]').content, "#B45309");
  // Y el ícono naranja, en la pestaña, el iPad y la app del Dock.
  assert.equal(window.document.querySelector('link[rel="icon"]').getAttribute("href"), "/iconos/pruebas-32.png");
  assert.equal(window.document.querySelector('link[rel="apple-touch-icon"]').getAttribute("href"), "/iconos/pruebas-180.png");
  assert.equal(window.document.querySelector('link[rel="manifest"]').getAttribute("href"), "/manifest-pruebas.json");
  assert.equal(ponerFranjaDePruebas("admin", window.document), null);
  assert.equal(window.document.querySelectorAll("#franja-de-pruebas").length, 1);
  assert.equal(window.document.title, "PRUEBAS ADMIN · FOREMAN");
});

test("refrescar la base de pruebas: en producción solo lee, escribe solo en pruebas y todo junto o nada", () => {
  const r = codigoDe("../scripts/refrescar-base.sh");
  // Los seguros, antes de tocar nada.
  assert.ok(r.includes('[[ "$PROD" == *"postgres.$REF_PRODUCCION:"* ]]'));
  assert.ok(r.includes('[[ "$TEST" == *"postgres.$REF:"* ]]'));
  assert.ok(r.includes('[[ "$TEST" != *"$REF_PRODUCCION"* ]]'));
  // A producción solo se le pide pg_dump y lecturas.
  assert.doesNotMatch(r, /psql" "\$PROD" (?!-Atc "set default_transaction_read_only = on)/);
  assert.match(r, /psql" "\$TEST" -v ON_ERROR_STOP=1 --single-transaction/);
  // La copia con datos reales no queda en la computadora.
  assert.match(r, /trap 'rm -rf "\$TMP"' EXIT/);
  assert.match(codigoDe("../package.json"), /"refrescar-pruebas": "bash scripts\/refrescar-base\.sh admin"/);
});

test("cada versión tiene su ícono, y los archivos que nombra existen", async () => {
  const { existsSync } = await import("node:fs");
  const html = codigoDe("../public/index.html");
  for (const [, ruta] of html.matchAll(/href="(\/(?:iconos\/[^"]+|manifest\.json))"/g)) {
    assert.ok(existsSync(new URL(`../public${ruta}`, import.meta.url)), ruta);
  }
  for (const archivo of ["../public/manifest.json", "../public/manifest-pruebas.json"]) {
    const m = JSON.parse(codigoDe(archivo));
    for (const i of m.icons) assert.ok(existsSync(new URL(`../public${i.src}`, import.meta.url)), i.src);
    // Cada ícono pedido por foreman- tiene su par pruebas-.
    for (const i of m.icons) assert.ok(existsSync(new URL(`../public${i.src.replace("foreman-", "pruebas-")}`, import.meta.url)), i.src);
  }
  assert.equal(JSON.parse(codigoDe("../public/manifest-pruebas.json")).short_name, "PRUEBAS");
});
