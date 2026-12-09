// `npm run pruebas-de`: correr solo las pruebas de lo que se tocó (Hernán,
// 3/12/2026). Acá se cuida la cuenta de cuáles son; si eligiera de menos, un
// cambio roto pasaría por bueno mientras se trabaja.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { claveDe, pruebasDe } from "../scripts/pruebas-de.mjs";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");

test("de un archivo de un módulo se buscan las pruebas de todo el módulo", () => {
  assert.equal(claveDe("src/modules/compras/anticipo.js"), "modules/compras/");
  assert.equal(claveDe("src/modules/controlObra/pagos/Lista.jsx"), "modules/controlObra/");
});

test("de un archivo suelto se buscan las pruebas que lo nombran a él", () => {
  assert.equal(claveDe("api/portal.js"), "api/portal.js");
  assert.equal(claveDe("src/lib/ambiente.js"), "src/lib/ambiente.js");
});

const textos = {
  "pruebas/a.test.mjs": `import { x } from "../src/modules/compras/anticipo.js";`,
  "pruebas/b.test.mjs": `const t = leer("../api/portal.js");`,
  "pruebas/c.test.mjs": `import { y } from "../src/modules/cronograma/cpm.js";`,
};
const pruebas = Object.keys(textos);
const elegir = (claves, cambiadas = []) => pruebasDe({ pruebas, claves, cambiadas, leer: p => textos[p] });

test("elige las que nombran lo tocado y deja las demás", () => {
  assert.deepEqual(elegir(["modules/compras/"]), ["pruebas/a.test.mjs"]);
  assert.deepEqual(elegir(["api/portal.js", "modules/cronograma/"]), ["pruebas/b.test.mjs", "pruebas/c.test.mjs"]);
});

test("una palabra sirve aunque esté escrita con otras mayúsculas, y también mira el nombre de la prueba", () => {
  assert.deepEqual(elegir(["COMPRAS"]), ["pruebas/a.test.mjs"]);
  assert.deepEqual(elegir(["c.test"]), ["pruebas/c.test.mjs"]);
});

test("una prueba cambiada se corre aunque no nombre nada de lo tocado", () => {
  assert.deepEqual(elegir(["modules/compras/"], ["pruebas/c.test.mjs"]), ["pruebas/a.test.mjs", "pruebas/c.test.mjs"]);
  assert.deepEqual(elegir([], ["pruebas/b.test.mjs"]), ["pruebas/b.test.mjs"]);
});

test("sin nada que buscar no elige ninguna: no corre todo por descuido", () => {
  assert.deepEqual(elegir([]), []);
  assert.deepEqual(elegir([""]), []);
});

test("el comando existe y la revisión completa sigue siendo la de siempre", () => {
  const paquete = JSON.parse(leer("../package.json"));
  assert.equal(paquete.scripts["pruebas-de"], "node scripts/pruebas-de.mjs");
  assert.match(paquete.scripts.revisar, /npm run pruebas$/);
});

test("la hoja dice cuándo va cada una", () => {
  const hoja = leer("../COMO-TRABAJAR.md");
  assert.match(hoja, /npm run pruebas-de/);
  assert.match(hoja, /`npm run revisar`, va una sola vez por cambio/);
});
