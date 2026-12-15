// NOVA ordena el argumento de una orden de cambio: en la ventana donde se arma
// y en la lista donde se corrige, con las mismas instrucciones (Hernán, 14/12/2026).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const leer = ruta => readFileSync(new URL(`../src/modules/controlObra/${ruta}`, import.meta.url), "utf8");

test("las dos pantallas usan el mismo pedido a NOVA", () => {
  for (const pantalla of ["ModalOrdenCambio.jsx", "PanelOrdenesCambio.jsx"]) {
    const s = leer(pantalla);
    assert.match(s, /import \{ ordenarArgumento \} from "\.\/ordenarArgumento\.js";/, pantalla);
    assert.match(s, /Que NOVA lo ordene/, pantalla);
    assert.match(s, /dejarlo como lo escribí/, pantalla);
    // Las instrucciones viven en un solo lugar.
    assert.doesNotMatch(s, /QUÉ NO HACÉS NUNCA/, pantalla);
  }
});

test("NOVA ordena, no inventa", () => {
  const s = leer("ordenarArgumento.js");
  assert.match(s, /No agregás razones, hechos, cantidades, fechas ni normas que no estén en el texto\./);
  assert.match(s, /No sacás nada de lo que dice/);
  assert.match(s, /model: JUICIO/);
  // Sin texto no se llama a NOVA.
  assert.match(s, /if \(!original\) return \{ error:/);
});

test("en la lista, solo cuando la orden se puede corregir, y lo ordenado se guarda", () => {
  const s = leer("PanelOrdenesCambio.jsx");
  assert.match(s, /\{editable && \(\(\) => \{\s*const nv = novaArgumento\[o\.id\]/);
  assert.match(s, /hacer\(\(\) => guardarOrden\(o\.id, \{ justificacion: r\.texto \}\)\)/);
  assert.match(s, /hacer\(\(\) => guardarOrden\(o\.id, \{ justificacion: previo \}\)\)/);
});
